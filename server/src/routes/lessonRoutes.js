const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const bookingService = require('../services/bookingService');

// Check available instructors & vehicles for a time slot
router.get('/availability', authenticate, asyncHandler(async (req, res) => {
  const { startTime, vehicleType, durationMin, prefersWoman } = req.query;
  if (!startTime) throw new ApiError(400, 'startTime query parameter is required.');
  const data = await bookingService.checkAvailability({
    startTime,
    vehicleType: vehicleType || 'CAR',
    durationMin: Number(durationMin || (vehicleType === 'SCOOTER' ? 30 : 45)),
    prefersWoman: prefersWoman === 'true',
  });
  res.json({ success: true, data });
}));

// List lessons (scoped by role)
router.get('/', authenticate, asyncHandler(async (req, res) => {
  let where = {};
  if (req.user.subRole === 'LEARNER') {
    where = { learnerId: req.user.learnerProfile?.id || '__none__' };
  } else if (req.user.subRole === 'PARENT') {
    const ids = req.user.linkedLearners?.map((l) => l.id) || [];
    where = { learnerId: { in: ids } };
  } else if (req.user.subRole === 'INSTRUCTOR') {
    where = { instructorId: req.user.instructorProfile?.id || '__none__' };
  }

  if (req.query.status) where.status = req.query.status;

  const lessons = await prisma.lesson.findMany({
    where,
    include: {
      learner: { include: { user: { select: { name: true, phone: true } } } },
      instructor: { include: { user: { select: { name: true } } } },
      vehicle: true,
      enrollment: { include: { course: true } },
    },
    orderBy: { startTime: 'desc' },
  });
  res.json({ success: true, data: lessons });
}));

// Create conflict-safe lesson booking (Staff / Admin / Learner self-booking)
router.post('/', authenticate, asyncHandler(async (req, res) => {
  const schema = z.object({
    learnerId: z.string(),
    enrollmentId: z.string().optional().nullable(),
    instructorId: z.string(),
    vehicleId: z.string(),
    startTime: z.string(),
    type: z.enum(['REGULAR', 'TRIAL', 'EXTRA', 'REFRESHER', 'TEST_DAY']).optional(),
    pickupRequested: z.boolean().optional(),
    routeId: z.string().optional().nullable(),
    instructions: z.string().optional().nullable(),
  });
  const body = schema.parse(req.body);

  // Learners can only book for themselves
  if (req.user.subRole === 'LEARNER' && body.learnerId !== req.user.learnerProfile?.id) {
    throw new ApiError(403, 'Learners can only book lessons for their own account.');
  }

  const lesson = await bookingService.createLessonBooking(body);
  res.status(201).json({ success: true, data: lesson });
}));

// Complete lesson (idempotent balance deduction + optional skill feedback)
router.post('/:id/complete', authenticate, requireSubRoles('INSTRUCTOR', 'STAFF'), asyncHandler(async (req, res) => {
  const result = await bookingService.completeLesson(req.params.id, req.body || {});
  res.json({ success: true, data: result });
}));

// Cancel lesson (enforces ownership + applies <3h late cancellation consumption rule idempotently)
router.post('/:id/cancel', authenticate, asyncHandler(async (req, res) => {
  const existing = await prisma.lesson.findUnique({
    where: { id: req.params.id },
    select: { learnerId: true, instructorId: true },
  });
  if (!existing) throw new ApiError(404, 'Lesson not found.');

  const isStaff = req.user.role === 'ADMIN' || req.user.subRole === 'STAFF' || req.user.subRole === 'HR';
  const isOwnerLearner = req.user.subRole === 'LEARNER' && req.user.learnerProfile?.id === existing.learnerId;
  const isOwnerInstructor = req.user.subRole === 'INSTRUCTOR' && req.user.instructorProfile?.id === existing.instructorId;
  if (!isStaff && !isOwnerLearner && !isOwnerInstructor) {
    throw new ApiError(403, 'Access denied. You cannot cancel another user’s lesson.');
  }

  const { reason, nowOverride } = req.body || {};
  const result = await bookingService.cancelLesson(req.params.id, reason, nowOverride);
  res.json({ success: true, data: result });
}));

// Send day-before reminders for upcoming SCHEDULED lessons (idempotent via reminderSent flag)
router.post('/send-reminders', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (_req, res) => {
  const now = new Date();
  const next48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const upcoming = await prisma.lesson.findMany({
    where: {
      status: 'SCHEDULED',
      reminderSent: false,
      startTime: { gte: now, lte: next48h },
    },
    include: {
      learner: { include: { user: { select: { id: true, name: true } } } },
      instructor: { include: { user: { select: { name: true } } } },
      vehicle: { select: { vehicleCode: true, name: true } },
    },
  });

  if (upcoming.length === 0) {
    return res.json({ success: true, data: { sentCount: 0, message: 'No pending reminders for the next 48 hours.' } });
  }

  await prisma.$transaction([
    ...upcoming.map((ls) =>
      prisma.notification.create({
        data: {
          userId: ls.learner.user.id,
          channel: 'WHATSAPP_SIMULATED',
          title: `Reminder: ${ls.lessonCode}`,
          message: `Hi ${ls.learner.user.name}, reminder for your ${ls.durationMin}-min lesson on ${new Date(ls.startTime).toLocaleString('en-IN')} with ${ls.instructor.user.name} (${ls.vehicle.vehicleCode}).`,
        },
      })
    ),
    prisma.lesson.updateMany({
      where: { id: { in: upcoming.map((ls) => ls.id) } },
      data: { reminderSent: true },
    }),
  ]);

  res.json({
    success: true,
    data: { sentCount: upcoming.length, lessonCodes: upcoming.map((ls) => ls.lessonCode) },
  });
}));

// Reschedule lesson (preserves original record)
router.post('/:id/reschedule', authenticate, requireSubRoles('STAFF', 'HR', 'INSTRUCTOR'), asyncHandler(async (req, res) => {
  const schema = z.object({
    startTime: z.string().optional(),
    instructorId: z.string().optional(),
    vehicleId: z.string().optional(),
  });
  const body = schema.parse(req.body);
  const result = await bookingService.rescheduleLesson(req.params.id, body);
  res.json({ success: true, data: result });
}));

module.exports = router;
