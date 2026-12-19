const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles, requireSubRoles } = require('../middleware/auth');
const { createInvoice } = require('../services/paymentService');

const createEnquirySchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(8),
  email: z.string().email().optional().or(z.literal('')),
  source: z.enum(['CALL', 'WALK_IN', 'WHATSAPP']),
  vehicleType: z.enum(['CAR', 'SCOOTER']),
  courseId: z.string().optional(),
  hasLearnerLicence: z.boolean().optional(),
  pickupAddress: z.string().optional(),
  preferredSlot: z.string().optional(),
  prefersWomanInstructor: z.boolean().optional(),
  wantsTrialLesson: z.boolean().optional(),
  trialScheduledAt: z.string().optional(),
  notes: z.string().optional(),
});

// List enquiries (Staff / Admin / HR)
router.get('/', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const enquiries = await prisma.enquiry.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { referenceNo: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: { course: true, convertedLearner: { select: { id: true, learnerCode: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: enquiries });
}));

// Create new enquiry (Call / Walk-in / WhatsApp)
router.post('/', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const body = createEnquirySchema.parse(req.body);
  const count = await prisma.enquiry.count();
  const referenceNo = `ENQ/${new Date().getFullYear()}/${String(count + 1).padStart(4, '0')}`;

  const enquiry = await prisma.enquiry.create({
    data: {
      referenceNo,
      name: body.name,
      phone: body.phone,
      email: body.email || null,
      source: body.source,
      vehicleType: body.vehicleType,
      courseId: body.courseId || null,
      hasLearnerLicence: Boolean(body.hasLearnerLicence),
      pickupAddress: body.pickupAddress || null,
      preferredSlot: body.preferredSlot || null,
      prefersWomanInstructor: Boolean(body.prefersWomanInstructor),
      wantsTrialLesson: Boolean(body.wantsTrialLesson),
      trialScheduledAt: body.trialScheduledAt ? new Date(body.trialScheduledAt) : null,
      status: body.wantsTrialLesson && body.trialScheduledAt ? 'TRIAL_SCHEDULED' : 'NEW',
      notes: body.notes || null,
    },
    include: { course: true },
  });
  res.status(201).json({ success: true, data: enquiry });
}));

// Convert enquiry to enrolled learner WITHOUT re-entering details
router.post('/:id/convert', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const { courseId, idProofRef, addressProofRef, photoRef, enrollmentSigned, email } = req.body;

  const enquiry = await prisma.enquiry.findUnique({ where: { id: req.params.id } });
  if (!enquiry) throw new ApiError(404, 'Enquiry not found.');
  if (enquiry.status === 'CONVERTED') {
    throw new ApiError(409, 'Enquiry has already been converted to a learner.');
  }

  const chosenCourseId = courseId || enquiry.courseId;
  if (!chosenCourseId) throw new ApiError(400, 'Please select a course to enroll the learner.');

  const course = await prisma.course.findUnique({ where: { id: chosenCourseId } });
  if (!course) throw new ApiError(404, 'Selected course not found.');

  const learnerEmail = (email || enquiry.email || `${enquiry.phone.replace(/\D/g, '')}@learner.firstgear.in`).toLowerCase();
  const passwordHash = await bcrypt.hash('Learner@123', 10);

  const result = await prisma.$transaction(async (tx) => {
    const lCount = await tx.learnerProfile.count();
    const eCount = await tx.enrollment.count();
    const learnerCode = `LRN/${new Date().getFullYear()}/${String(lCount + 1).padStart(4, '0')}`;
    const enrollmentCode = `ENR/${new Date().getFullYear()}/${String(eCount + 1).padStart(4, '0')}`;

    const user = await tx.user.create({
      data: {
        name: enquiry.name,
        email: learnerEmail,
        phone: enquiry.phone,
        passwordHash,
        role: 'USER',
        subRole: 'LEARNER',
        learnerProfile: {
          create: {
            learnerCode,
            pickupAddress: enquiry.pickupAddress,
            prefersWomanInstructor: enquiry.prefersWomanInstructor,
            hasExistingLicence: enquiry.hasLearnerLicence,
            idProofRef: idProofRef || 'ID-CAPTURED',
            addressProofRef: addressProofRef || 'ADDR-CAPTURED',
            photoRef: photoRef || 'PHOTO-CAPTURED',
            documentsVerified: Boolean(idProofRef && addressProofRef),
            enrollmentSigned: Boolean(enrollmentSigned),
            signedAt: enrollmentSigned ? new Date() : null,
          },
        },
      },
      include: { learnerProfile: true },
    });

    const enrollment = await tx.enrollment.create({
      data: {
        enrollmentCode,
        learnerId: user.learnerProfile.id,
        courseId: course.id,
        totalLessons: course.totalLessons,
        remainingLessons: course.totalLessons,
        schoolFee: course.baseFee,
        govtFee: course.govtFee,
        status: 'ACTIVE',
      },
      include: { course: true },
    });

    // Automatically initialize LicenceRecord for learners needing licence tracking
    const licenceRecord = await tx.licenceRecord.create({
      data: {
        learnerId: user.learnerProfile.id,
        enrollmentId: enrollment.id,
        stage: enquiry.hasLearnerLicence ? 'LL_ISSUED' : 'DOCUMENTS_PENDING',
        llIssuedAt: enquiry.hasLearnerLicence ? new Date() : null,
      },
    });

    const updatedEnquiry = await tx.enquiry.update({
      where: { id: enquiry.id },
      data: {
        status: 'CONVERTED',
        convertedLearnerId: user.learnerProfile.id,
        courseId: course.id,
      },
    });

    return { user, enrollment, licenceRecord, enquiry: updatedEnquiry };
  });

  // Create initial GST invoice (govt fee strictly separated)
  const invoice = await createInvoice({
    learnerId: result.user.learnerProfile.id,
    enrollmentId: result.enrollment.id,
    description: `${course.name} Enrollment (${result.enrollment.enrollmentCode})`,
    schoolFee: course.baseFee,
    govtFee: course.govtFee,
  });

  res.status(201).json({
    success: true,
    data: { ...result, invoice },
    note: 'Default learner login password: Learner@123 (change after first sign-in)',
  });
}));

module.exports = router;
