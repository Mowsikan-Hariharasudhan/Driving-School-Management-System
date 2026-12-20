const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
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

const updateEnquirySchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().min(8).optional(),
  email: z.string().email().optional().or(z.literal('')),
  vehicleType: z.enum(['CAR', 'SCOOTER']).optional(),
  courseId: z.string().optional().or(z.literal('')),
  hasLearnerLicence: z.boolean().optional(),
  pickupAddress: z.string().optional(),
  preferredSlot: z.string().optional(),
  prefersWomanInstructor: z.boolean().optional(),
  wantsTrialLesson: z.boolean().optional(),
  trialScheduledAt: z.string().optional().or(z.literal('')),
  notes: z.string().optional(),
});

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function cleanCallerName(raw) {
  const name = String(raw || '').trim();
  if (!name) return 'Incoming Caller';
  // Ignore unexpanded MacroDroid/telephony template tokens like "{call_name}"
  if (/^\{.*\}$/.test(name) || /^%.*%$/.test(name)) return 'Incoming Caller';
  if (/^(unknown|unknown number|private|no caller id|null|undefined)$/i.test(name)) {
    return 'Incoming Caller';
  }
  return name.slice(0, 80);
}

function verifyWebhookSecret(provided) {
  const expected = process.env.CALL_WEBHOOK_SECRET || '';
  if (!expected) return { ok: false, status: 503, message: 'Call webhook is not configured on the server.' };
  const a = Buffer.from(String(provided || ''), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, message: 'Invalid webhook secret.' };
  }
  return { ok: true };
}

async function generateEnquiryRef() {
  const year = new Date().getFullYear();
  const prefix = `ENQ/${year}/`;
  const existing = await prisma.enquiry.findMany({
    where: { referenceNo: { startsWith: prefix } },
    select: { referenceNo: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    const num = Number.parseInt(row.referenceNo.slice(prefix.length), 10);
    if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

async function notifyStaffAboutCall(title, message) {
  const staff = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [
        { role: 'ADMIN' },
        { role: 'EMPLOYEE', subRole: 'STAFF' },
      ],
    },
    select: { id: true },
  });
  if (staff.length === 0) return;
  await prisma.notification.createMany({
    data: staff.map((u) => ({
      userId: u.id,
      channel: 'IN_APP',
      title,
      message,
    })),
  });
}

function signEnquiryToken(enquiryId) {
  const secret = process.env.JWT_SECRET || process.env.CALL_WEBHOOK_SECRET || 'firstgear-form-fallback';
  const sig = crypto.createHmac('sha256', secret).update(`enq-form:${enquiryId}`).digest('hex').slice(0, 16);
  return `${enquiryId}.${sig}`;
}

function verifyEnquiryToken(token) {
  const raw = String(token || '');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = signEnquiryToken(id).slice(dot + 1);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return id;
}

const callerFormSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.'),
  email: z.string().trim().email('Please enter a valid email.').optional().or(z.literal('')),
  vehicleType: z.enum(['CAR', 'SCOOTER']),
  courseId: z.string().min(1, 'Please select a course.'),
  pickupAddress: z.string().trim().optional().or(z.literal('')),
  hasLearnerLicence: z.boolean().optional(),
  prefersWomanInstructor: z.boolean().optional(),
  wantsTrialLesson: z.boolean().optional(),
  trialScheduledAt: z.string().optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

// Check whether incoming-call webhook secret is configured (never exposes secret)
router.get('/webhook-status', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: Boolean(process.env.CALL_WEBHOOK_SECRET),
      endpoint: '/api/enquiries/webhooks/incoming-call',
    },
  });
});

// Incoming Call Webhook — works with Android MacroDroid/Tasker AND Twilio/Exotel/Knowlarity
router.post('/webhooks/incoming-call', asyncHandler(async (req, res) => {
  console.log('[CALL WEBHOOK] Hit:', {
    contentType: req.get('content-type'),
    bodyKeys: Object.keys(req.body || {}),
    hasSecretHeader: Boolean(req.get('x-webhook-secret') || req.get('x-call-secret') || req.query.secret),
    rawPhonePreview: req.body?.phone ?? req.body?.From ?? req.body?.CallFrom ?? req.body?.caller ?? req.body?.number ?? req.query?.phone ?? null,
    rawNamePreview: req.body?.name ?? req.body?.callerName ?? req.body?.CallerName ?? req.query?.name ?? null,
  });

  const providedSecret =
    req.get('x-webhook-secret') ||
    req.get('x-call-secret') ||
    req.query.secret ||
    req.body?.secret;

  const check = verifyWebhookSecret(providedSecret);
  if (!check.ok) throw new ApiError(check.status, check.message);

  const rawPhone =
    req.body?.phone ??
    req.body?.From ??
    req.body?.CallFrom ??
    req.body?.caller ??
    req.body?.number ??
    req.query?.phone;

  const phone = normalizePhone(rawPhone);
  if (!phone || phone.length < 8) {
    throw new ApiError(400, 'Valid caller phone number is required.');
  }

  const callerName = cleanCallerName(
    req.body?.name ?? req.body?.callerName ?? req.body?.CallerName ?? req.query?.name
  );
  const digits = String(req.body?.Digits ?? '').trim();
  const vehicleType = digits === '2' ? 'SCOOTER' : 'CAR';
  const matchTail = phone.length >= 10 ? phone.slice(-10) : phone;
  const stamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Deduplicate if this caller already has an open enquiry (prevents repeat-call spam)
  const existing = await prisma.enquiry.findFirst({
    where: {
      status: { in: ['NEW', 'TRIAL_SCHEDULED'] },
      phone: { endsWith: matchTail },
    },
    include: { course: true },
    orderBy: { createdAt: 'desc' },
  });

  if (existing) {
    const nextNotes = [existing.notes, `Repeat incoming call at ${stamp}`].filter(Boolean).join('\n');
    const updated = await prisma.enquiry.update({
      where: { id: existing.id },
      data: {
        name: existing.name === 'Incoming Caller' && callerName !== 'Incoming Caller' ? callerName : existing.name,
        notes: nextNotes,
      },
      include: { course: true, convertedLearner: { select: { id: true, learnerCode: true } } },
    });

    await notifyStaffAboutCall(
      'Repeat Enquiry Call',
      `${updated.name} (${updated.phone}) called again · Ref ${updated.referenceNo}`
    );

    return res.status(200).json({
      success: true,
      deduplicated: true,
      data: updated,
    });
  }

  // Create brand-new enquiry automatically from incoming call
  const referenceNo = await generateEnquiryRef();
  const enquiry = await prisma.enquiry.create({
    data: {
      referenceNo,
      name: callerName,
      phone,
      source: 'CALL',
      vehicleType,
      status: 'NEW',
      notes: `Auto-logged from incoming call at ${stamp}`,
    },
    include: { course: true, convertedLearner: { select: { id: true, learnerCode: true } } },
  });

  await notifyStaffAboutCall(
    'New Incoming Enquiry Call',
    `${callerName} (${phone}) · Auto-logged as ${referenceNo}`
  );

  res.status(201).json({
    success: true,
    deduplicated: false,
    data: enquiry,
  });
}));

// Generate signed self-service form link for an enquiry (Admin / Staff / HR)
router.get('/:id/form-link', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const enquiry = await prisma.enquiry.findUnique({ where: { id: req.params.id } });
  if (!enquiry) throw new ApiError(404, 'Enquiry not found.');
  const token = signEnquiryToken(enquiry.id);
  const phoneDigits = normalizePhone(enquiry.phone);
  res.json({
    success: true,
    data: {
      token,
      path: `/enquiry/fill/${token}`,
      phone: phoneDigits,
      referenceNo: enquiry.referenceNo,
      name: enquiry.name,
    },
  });
}));

// Public GET: load caller form details + available courses (verified by HMAC token)
router.get('/public/:token', asyncHandler(async (req, res) => {
  const id = verifyEnquiryToken(req.params.token);
  if (!id) throw new ApiError(403, 'This enquiry link is invalid or expired.');

  const [enquiry, courses] = await Promise.all([
    prisma.enquiry.findUnique({
      where: { id },
      select: {
        id: true,
        referenceNo: true,
        name: true,
        phone: true,
        email: true,
        vehicleType: true,
        courseId: true,
        pickupAddress: true,
        hasLearnerLicence: true,
        prefersWomanInstructor: true,
        wantsTrialLesson: true,
        status: true,
        notes: true,
      },
    }),
    prisma.course.findMany({ orderBy: { baseFee: 'asc' } }),
  ]);
  if (!enquiry) throw new ApiError(404, 'Enquiry not found.');

  res.json({
    success: true,
    data: {
      enquiry: {
        ...enquiry,
        isIncomingPlaceholder: enquiry.name === 'Incoming Caller',
        alreadySubmitted: String(enquiry.notes || '').includes('Completed via self-service form'),
      },
      courses,
    },
  });
}));

// Public POST: caller submits name, vehicle, course & preferences (verified by HMAC token)
router.post('/public/:token', asyncHandler(async (req, res) => {
  const id = verifyEnquiryToken(req.params.token);
  if (!id) throw new ApiError(403, 'This enquiry link is invalid or expired.');

  const existing = await prisma.enquiry.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Enquiry not found.');
  if (existing.status === 'CONVERTED') {
    throw new ApiError(409, 'This enquiry is already enrolled.');
  }

  const body = callerFormSchema.parse(req.body);
  const course = await prisma.course.findUnique({ where: { id: body.courseId } });
  if (!course) throw new ApiError(404, 'Selected course not found.');

  const stamp = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const baseNotes = [
    existing.notes,
    body.notes ? `Caller note: ${body.notes}` : '',
    `Completed via self-service form at ${stamp}`,
  ].filter(Boolean).join('\n');

  const updated = await prisma.enquiry.update({
    where: { id },
    data: {
      name: body.name,
      email: body.email || existing.email || null,
      vehicleType: body.vehicleType,
      courseId: course.id,
      pickupAddress: body.pickupAddress || null,
      hasLearnerLicence: Boolean(body.hasLearnerLicence),
      prefersWomanInstructor: Boolean(body.prefersWomanInstructor),
      wantsTrialLesson: Boolean(body.wantsTrialLesson),
      trialScheduledAt: body.wantsTrialLesson && body.trialScheduledAt ? new Date(body.trialScheduledAt) : null,
      status: body.wantsTrialLesson && body.trialScheduledAt ? 'TRIAL_SCHEDULED' : 'NEW',
      notes: baseNotes,
    },
    include: { course: true },
  });

  await notifyStaffAboutCall(
    'Caller Completed Enquiry Form',
    `${updated.name} (${updated.phone}) selected ${updated.vehicleType} · ${course.name} (${updated.referenceNo})`
  );

  res.json({
    success: true,
    data: {
      referenceNo: updated.referenceNo,
      name: updated.name,
      vehicleType: updated.vehicleType,
      courseName: course.name,
    },
  });
}));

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
  const referenceNo = await generateEnquiryRef();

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

// Update enquiry details (e.g. staff completes caller name/course after auto-logged call)
router.patch('/:id', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const existing = await prisma.enquiry.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Enquiry not found.');
  if (existing.status === 'CONVERTED') {
    throw new ApiError(409, 'Converted enquiries cannot be edited.');
  }

  const body = updateEnquirySchema.parse(req.body);
  const nextWantsTrial = body.wantsTrialLesson !== undefined ? body.wantsTrialLesson : existing.wantsTrialLesson;
  const nextTrialAt =
    body.trialScheduledAt !== undefined
      ? (body.trialScheduledAt ? new Date(body.trialScheduledAt) : null)
      : existing.trialScheduledAt;

  const updated = await prisma.enquiry.update({
    where: { id: req.params.id },
    data: {
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      ...(body.phone !== undefined ? { phone: normalizePhone(body.phone) } : {}),
      ...(body.email !== undefined ? { email: body.email || null } : {}),
      ...(body.vehicleType !== undefined ? { vehicleType: body.vehicleType } : {}),
      ...(body.courseId !== undefined ? { courseId: body.courseId || null } : {}),
      ...(body.hasLearnerLicence !== undefined ? { hasLearnerLicence: body.hasLearnerLicence } : {}),
      ...(body.pickupAddress !== undefined ? { pickupAddress: body.pickupAddress || null } : {}),
      ...(body.preferredSlot !== undefined ? { preferredSlot: body.preferredSlot || null } : {}),
      ...(body.prefersWomanInstructor !== undefined ? { prefersWomanInstructor: body.prefersWomanInstructor } : {}),
      ...(body.wantsTrialLesson !== undefined ? { wantsTrialLesson: body.wantsTrialLesson } : {}),
      ...(body.trialScheduledAt !== undefined ? { trialScheduledAt: nextTrialAt } : {}),
      ...(body.notes !== undefined ? { notes: body.notes || null } : {}),
      status: nextWantsTrial && nextTrialAt ? 'TRIAL_SCHEDULED' : 'NEW',
    },
    include: { course: true, convertedLearner: { select: { id: true, learnerCode: true } } },
  });

  res.json({ success: true, data: updated });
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

router.delete('/:id', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  await prisma.enquiry.delete({ where: { id: req.params.id } });
  res.json({ success: true, message: 'Enquiry deleted' });
}));

module.exports = router;
