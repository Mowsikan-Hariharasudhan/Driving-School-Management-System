const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles, requireSubRoles, canAccessLearner } = require('../middleware/auth');
const { getDashboardAnalytics } = require('../services/analyticsService');
const { getConfig } = require('../services/bookingService');

// Dashboard analytics (Admin / Employee)
router.get('/analytics/dashboard', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const data = await getDashboardAnalytics(req.query.period);
  res.json({ success: true, data });
}));

// Courses (readable by all authenticated users, editable by Admin)
router.get('/courses', authenticate, asyncHandler(async (req, res) => {
  const courses = await prisma.course.findMany({ orderBy: { baseFee: 'asc' } });
  res.json({ success: true, data: courses });
}));

router.put('/courses/:id', authenticate, requireRoles('ADMIN'), asyncHandler(async (req, res) => {
  const schema = z.object({
    name: z.string().min(2).optional(),
    baseFee: z.coerce.number().positive().optional(),
    govtFee: z.coerce.number().min(0).optional(),
    totalLessons: z.coerce.number().int().positive().optional(),
    lessonDurationMin: z.coerce.number().int().positive().optional(),
    isActive: z.boolean().optional(),
  });
  const data = schema.parse(req.body);
  // Only an ADMIN can create another ADMIN account
  if (data.role === 'ADMIN' && req.user.role !== 'ADMIN') {
    throw new ApiError(403, 'Only an Admin can create another Admin account.');
  }
  const updated = await prisma.course.update({ where: { id: req.params.id }, data });
  res.json({ success: true, data: updated });
}));

// System configuration (Admin updates commercial rules like GST%, govt fee, extra lesson fee)
router.get('/config', authenticate, requireRoles('ADMIN'), asyncHandler(async (req, res) => {
  const config = await getConfig();
  res.json({ success: true, data: config });
}));

router.put('/config', authenticate, requireRoles('ADMIN'), asyncHandler(async (req, res) => {
  const schema = z.object({
    gstRatePercent: z.coerce.number().min(0).max(28).optional(),
    defaultGovtLicenceFee: z.coerce.number().min(0).optional(),
    extraLessonFee: z.coerce.number().min(0).optional(),
    trialLessonFee: z.coerce.number().min(0).optional(),
    defaultHourlyPayRate: z.coerce.number().min(0).optional(),
    lateCancelHours: z.coerce.number().int().min(0).max(48).optional(),
    operatingStartHour: z.coerce.number().int().min(0).max(12).optional(),
    operatingEndHour: z.coerce.number().int().min(13).max(23).optional(),
    llWaitDays: z.coerce.number().int().min(1).optional(),
    llValidityMonths: z.coerce.number().int().min(1).optional(),
  });
  const data = schema.parse(req.body);
  // Only an ADMIN can create another ADMIN account
  if (data.role === 'ADMIN' && req.user.role !== 'ADMIN') {
    throw new ApiError(403, 'Only an Admin can create another Admin account.');
  }
  const config = await prisma.systemConfig.upsert({
    where: { id: 'default' },
    update: data,
    create: { id: 'default', ...data },
  });
  res.json({ success: true, data: config });
}));

// Learners directory (scoped strictly for LEARNER and PARENT roles!)
router.get('/learners', authenticate, asyncHandler(async (req, res) => {
  const { search } = req.query;
  let where = {};

  if (req.user.subRole === 'LEARNER') {
    where = { id: req.user.learnerProfile?.id || '__none__' };
  } else if (req.user.subRole === 'PARENT') {
    where = { parentUserId: req.user.id };
  } else if (search) {
    where = {
      OR: [
        { learnerCode: { contains: search, mode: 'insensitive' } },
        { user: { name: { contains: search, mode: 'insensitive' } } },
        { user: { phone: { contains: search, mode: 'insensitive' } } },
      ],
    };
  }

  const learners = await prisma.learnerProfile.findMany({
    where,
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      parentUser: { select: { id: true, name: true, phone: true } },
      enrollments: { include: { course: true } },
      licenceRecords: true,
      skillProgress: true,
      practiceTests: { orderBy: { takenAt: 'desc' }, take: 3 },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: learners });
}));

// Learner detailed history (strictly protected by canAccessLearner!)
router.get('/learners/:id', authenticate, asyncHandler(async (req, res) => {
  if (!canAccessLearner(req.user, req.params.id)) {
    throw new ApiError(403, 'Access denied. You are not authorized to view this learner’s records.');
  }

  const learner = await prisma.learnerProfile.findUnique({
    where: { id: req.params.id },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      parentUser: { select: { id: true, name: true, email: true, phone: true } },
      enrollments: { include: { course: true } },
      lessons: {
        include: {
          instructor: { include: { user: { select: { name: true } } } },
          vehicle: true,
        },
        orderBy: { startTime: 'desc' },
      },
      skillProgress: {
        include: { instructor: { include: { user: { select: { name: true } } } } },
        orderBy: { updatedAt: 'desc' },
      },
      practiceTests: { orderBy: { takenAt: 'desc' } },
      licenceRecords: { include: { rtoVehicle: true } },
      invoices: { include: { payments: true } },
    },
  });
  if (!learner) throw new ApiError(404, 'Learner not found.');
  res.json({ success: true, data: learner });
}));

// Update skill progress directly (Instructor / Staff / Admin)
router.post('/learners/:id/skills', authenticate, requireSubRoles('INSTRUCTOR', 'STAFF'), asyncHandler(async (req, res) => {
  const schema = z.object({
    skillName: z.string().min(2),
    rating: z.coerce.number().int().min(1).max(5),
    note: z.string().optional(),
    instructorId: z.string().optional(),
  });
  const body = schema.parse(req.body);
  const instructorId = body.instructorId || req.user.instructorProfile?.id;
  if (!instructorId) {
    const first = await prisma.instructorProfile.findFirst();
    if (!first) throw new ApiError(400, 'No instructor profile available.');
    body.instructorId = first.id;
  }

  const skill = await prisma.skillProgress.upsert({
    where: { learnerId_skillName: { learnerId: req.params.id, skillName: body.skillName } },
    update: { rating: body.rating, note: body.note || null, instructorId: instructorId || body.instructorId },
    create: { learnerId: req.params.id, skillName: body.skillName, rating: body.rating, note: body.note || null, instructorId: instructorId || body.instructorId },
  });
  res.json({ success: true, data: skill });
}));

// Record online road-signs & traffic rules practice test attempt (LEARNER only)
router.post('/learners/:id/practice-tests', authenticate, asyncHandler(async (req, res) => {
  if (req.user.subRole !== 'LEARNER' || req.user.learnerProfile?.id !== req.params.id) {
    throw new ApiError(403, 'Only the learner themselves can submit a practice test attempt.');
  }
  const { score, totalQuestions } = z.object({
    score: z.coerce.number().int().min(0),
    totalQuestions: z.coerce.number().int().positive(),
  }).parse(req.body);

  const percent = Math.round((score / totalQuestions) * 100);
  const passed = percent >= 60;

  const [attempt] = await prisma.$transaction([
    prisma.practiceTestAttempt.create({
      data: { learnerId: req.params.id, score, totalQuestions, passed },
    }),
    prisma.learnerProfile.update({
      where: { id: req.params.id },
      data: { testReadinessScore: percent },
    }),
  ]);
  res.status(201).json({ success: true, data: { attempt, percent, passed } });
}));

// Instructors list
router.get('/instructors', authenticate, asyncHandler(async (req, res) => {
  const instructors = await prisma.instructorProfile.findMany({
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      assignedVehicle: true,
      _count: { select: { lessons: true, leaveRequests: true } },
    },
    orderBy: { employeeCode: 'asc' },
  });
  res.json({ success: true, data: instructors });
}));

// Notifications for current user (simulated SMS / WhatsApp / in-app log)
router.get('/notifications', authenticate, asyncHandler(async (req, res) => {
  const where = req.user.role === 'ADMIN' ? {} : { userId: req.user.id };
  const notifications = await prisma.notification.findMany({
    where,
    take: 25,
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: notifications });
}));

function computeAge(dob) {
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age;
}

// List all users (ADMIN, STAFF, HR only)
router.get('/users', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const { role } = req.query;
  const where = role && ['ADMIN', 'EMPLOYEE', 'USER'].includes(String(role))
    ? { role: String(role) }
    : {};

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      subRole: true,
      isActive: true,
      createdAt: true,
      instructorProfile: true,
      learnerProfile: {
        select: {
          id: true,
          learnerCode: true,
          classOfVehicles: true,
          district: true,
          state: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: users });
}));

// Create ADMIN (OWNER only) or EMPLOYEE (HR | STAFF | INSTRUCTOR) or USER (PARENT) account
router.post('/users', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const optionalText = z.string().trim().optional().nullable().transform((v) => (v ? v : null));
  const schema = z.object({
    name: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email is required'),
    phone: z.string().trim().min(8, 'Valid phone number is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    role: z.enum(['ADMIN', 'EMPLOYEE', 'USER']),
    subRole: z.enum(['OWNER', 'HR', 'STAFF', 'OFFICE', 'INSTRUCTOR', 'LEARNER', 'PARENT']).optional().nullable(),
    isActive: z.boolean().optional().default(true),
    employeeCode: optionalText,
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional().default('MALE'),
    shift: z.enum(['MORNING', 'EVENING', 'FULL_DAY']).optional().default('FULL_DAY'),
    shiftStartHour: z.coerce.number().int().min(0).max(23).optional().default(6),
    shiftEndHour: z.coerce.number().int().min(1).max(23).optional().default(20),
    hourlyRate: z.coerce.number().min(0).optional().default(250),
    canTeachCar: z.boolean().optional().default(true),
    canTeachScooter: z.boolean().optional().default(false),
  });

  const data = schema.parse(req.body);
  // Only an ADMIN can create another ADMIN account
  if (data.role === 'ADMIN' && req.user.role !== 'ADMIN') {
    throw new ApiError(403, 'Only an Admin can create another Admin account.');
  }
  // Map legacy 'OFFICE' label cleanly to our schema's 'STAFF' subRole
  let effectiveSubRole = data.subRole === 'OFFICE' ? 'STAFF' : data.subRole;
  if (data.role === 'ADMIN') effectiveSubRole = 'OWNER';
  if (data.role === 'EMPLOYEE' && !effectiveSubRole) {
    throw new ApiError(400, 'Employee sub-category (HR, STAFF, or INSTRUCTOR) is required.');
  }
  if (data.role === 'USER' && !effectiveSubRole) effectiveSubRole = 'PARENT';

  const passwordHash = await bcrypt.hash(data.password, 10);
  let employeeCode = data.employeeCode;
  if (effectiveSubRole === 'INSTRUCTOR' && !employeeCode) {
    const year = new Date().getFullYear();
    let seq = (await prisma.instructorProfile.count()) + 1;
    employeeCode = `INS/${year}/${String(seq).padStart(4, '0')}`;
    while (await prisma.instructorProfile.findUnique({ where: { employeeCode }, select: { id: true } })) {
      seq += 1;
      employeeCode = `INS/${year}/${String(seq).padStart(4, '0')}`;
    }
  }

  const created = await prisma.$transaction(async (tx) => tx.user.create({
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      phone: data.phone,
      passwordHash,
      role: data.role,
      subRole: effectiveSubRole,
      isActive: data.isActive,
      ...(effectiveSubRole === 'INSTRUCTOR'
        ? {
            instructorProfile: {
              create: {
                employeeCode,
                gender: data.gender,
                shift: data.shift,
                shiftStartHour: data.shiftStartHour,
                shiftEndHour: data.shiftEndHour,
                hourlyRate: data.hourlyRate,
                canTeachCar: data.canTeachCar,
                canTeachScooter: data.canTeachScooter,
              },
            },
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      subRole: true,
      isActive: true,
      createdAt: true,
      instructorProfile: true,
    },
  }));

  res.status(201).json({ success: true, data: created });
}));

const pinCache = new Map();

// Real-time Indian PIN Code lookup via India Post API (cached)
router.get('/address/pincode/:pin', authenticate, asyncHandler(async (req, res) => {
  const pin = String(req.params.pin || '').trim();
  if (!/^\d{6}$/.test(pin)) {
    throw new ApiError(400, 'PIN code must be exactly 6 digits.');
  }
  if (pinCache.has(pin)) {
    return res.json({ success: true, data: pinCache.get(pin), cached: true });
  }

  const resp = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
  if (!resp.ok) throw new ApiError(502, 'Unable to reach PIN code lookup service.');
  const json = await resp.json();
  const entry = Array.isArray(json) ? json[0] : null;
  if (!entry || entry.Status !== 'Success' || !Array.isArray(entry.PostOffice) || entry.PostOffice.length === 0) {
    throw new ApiError(404, `No address found for PIN code ${pin}.`);
  }

  const first = entry.PostOffice[0];
  const pickBlock = (po) => (po.Block && po.Block !== 'NA' ? po.Block : po.Division || '');
  const data = {
    pinCode: pin,
    district: first.District || '',
    state: first.State || '',
    subDistTalukMandal: pickBlock(first),
    blocks: [...new Set(entry.PostOffice.map(pickBlock).filter(Boolean))],
    villages: [...new Set(entry.PostOffice.map((po) => po.Name).filter(Boolean))],
    postOffices: entry.PostOffice.map((po) => ({
      name: po.Name,
      block: pickBlock(po),
      district: po.District,
      state: po.State,
    })),
  };

  pinCache.set(pin, data);
  res.json({ success: true, data });
}));

// Create Learner with full RTO profile details (ADMIN, STAFF, HR only)
router.post('/learners', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const optionalText = z.string().trim().optional().nullable().transform((v) => (v ? v : null));
  const schema = z.object({
    firstName: z.string().trim().min(1, 'First name is required'),
    middleName: optionalText,
    lastName: z.string().trim().min(1, 'Last name is required'),
    dob: z.string().min(1, 'Date of birth is required'),
    age: z.coerce.number().int().min(1).max(120).optional(),
    guardianName: z.string().trim().min(1, 'Son / Wife / Daughter of is required'),
    mobileNumber: z.string().trim().regex(/^\d{10}$/, 'Mobile number must be 10 digits'),
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    classOfVehicles: z.array(z.string().trim().min(1)).min(1, 'Select at least one Class of Vehicle (COV)'),
    aadharNumber: z.string().trim().regex(/^\d{12}$/, 'Aadhar Card number must be 12 digits'),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
    educationalQualification: z.string().trim().min(1, 'Educational qualification is required'),
    bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
    houseDoorFlatNo: z.string().trim().min(1, 'House/Door/Flat No is required'),
    streetLocalityPoliceStation: z.string().trim().min(1, 'Street/Locality/Police Station is required'),
    locationLandmark: optionalText,
    villageTown: z.string().trim().min(1, 'Village/Town is required'),
    subDistTalukMandal: z.string().trim().min(1, 'SubDist/Taluk/Mandal is required'),
    district: z.string().trim().min(1, 'District is required'),
    state: z.string().trim().min(1, 'State is required'),
    pinCode: z.string().trim().regex(/^\d{6}$/, 'Pin code must be 6 digits'),
    isActive: z.boolean().optional().default(true),
  });

  const data = schema.parse(req.body);
  // Only an ADMIN can create another ADMIN account
  if (data.role === 'ADMIN' && req.user.role !== 'ADMIN') {
    throw new ApiError(403, 'Only an Admin can create another Admin account.');
  }
  const dobDate = new Date(data.dob);
  if (Number.isNaN(dobDate.getTime()) || dobDate > new Date()) {
    throw new ApiError(400, 'Please enter a valid Date of Birth.');
  }
  const age = data.age ?? computeAge(dobDate);
  const fullName = [data.firstName, data.middleName, data.lastName].filter(Boolean).join(' ');
  const passwordHash = await bcrypt.hash(data.password, 10);
  const pickupAddress = [data.houseDoorFlatNo, data.streetLocalityPoliceStation, data.villageTown, data.district].filter(Boolean).join(', ');

  const year = new Date().getFullYear();
  let seq = (await prisma.learnerProfile.count()) + 1;
  let learnerCode = `LRN/${year}/${String(seq).padStart(4, '0')}`;
  while (await prisma.learnerProfile.findUnique({ where: { learnerCode }, select: { id: true } })) {
    seq += 1;
    learnerCode = `LRN/${year}/${String(seq).padStart(4, '0')}`;
  }

  const created = await prisma.$transaction(async (tx) => tx.user.create({
    data: {
      name: fullName,
      email: data.email.toLowerCase(),
      phone: data.mobileNumber,
      passwordHash,
      role: 'USER',
      subRole: 'LEARNER',
      isActive: data.isActive,
      learnerProfile: {
        create: {
          learnerCode,
          pickupAddress,
          firstName: data.firstName,
          middleName: data.middleName,
          lastName: data.lastName,
          dob: dobDate,
          age,
          guardianName: data.guardianName,
          mobileNumber: data.mobileNumber,
          classOfVehicles: data.classOfVehicles,
          aadharNumber: data.aadharNumber,
          gender: data.gender,
          educationalQualification: data.educationalQualification,
          bloodGroup: data.bloodGroup,
          houseDoorFlatNo: data.houseDoorFlatNo,
          streetLocalityPoliceStation: data.streetLocalityPoliceStation,
          locationLandmark: data.locationLandmark,
          villageTown: data.villageTown,
          subDistTalukMandal: data.subDistTalukMandal,
          district: data.district,
          state: data.state,
          pinCode: data.pinCode,
          idProofRef: `AADHAAR-${data.aadharNumber.slice(-4)}`,
        },
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      subRole: true,
      isActive: true,
      createdAt: true,
      learnerProfile: true,
    },
  }));

  res.status(201).json({ success: true, data: created });
}));

module.exports = router;
