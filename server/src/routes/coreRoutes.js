const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles, requireSubRoles, canAccessLearner } = require('../middleware/auth');
const { getDashboardAnalytics } = require('../services/analyticsService');
const { getConfig } = require('../services/bookingService');

// Dashboard analytics (Admin / Employee)
router.get('/analytics/dashboard', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const data = await getDashboardAnalytics();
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
  const updated = await prisma.course.update({ where: { id: req.params.id }, data });
  res.json({ success: true, data: updated });
}));

// System configuration (Admin updates commercial rules like GST%, govt fee, extra lesson fee)
router.get('/config', authenticate, asyncHandler(async (req, res) => {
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

// Record online road-signs & traffic rules practice test attempt
router.post('/learners/:id/practice-tests', authenticate, asyncHandler(async (req, res) => {
  if (!canAccessLearner(req.user, req.params.id)) {
    throw new ApiError(403, 'Access denied.');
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

module.exports = router;
