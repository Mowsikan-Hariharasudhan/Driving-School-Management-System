const router = require('express').Router();
const crypto = require('node:crypto');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const bookingService = require('../services/bookingService');

function signLessonQrToken(lessonId) {
  const secret = process.env.JWT_SECRET || process.env.CALL_WEBHOOK_SECRET || 'firstgear-qr-fallback';
  const sig = crypto.createHmac('sha256', secret).update(`lesson-qr:${lessonId}`).digest('hex').slice(0, 16);
  return `${lessonId}.${sig}`;
}

function verifyLessonQrToken(token) {
  const raw = String(token || '');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return null;
  const id = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = signLessonQrToken(id).slice(dot + 1);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return id;
}

// Public GET: safe lesson preview when learner scans QR code from phone camera
router.get('/checkin/:token', asyncHandler(async (req, res) => {
  const id = verifyLessonQrToken(req.params.token);
  if (!id) throw new ApiError(403, 'Invalid or expired lesson QR code.');

  const lesson = await prisma.lesson.findUnique({
    where: { id },
    select: {
      id: true,
      lessonCode: true,
      startTime: true,
      endTime: true,
      durationMin: true,
      status: true,
      actualStartTime: true,
      attendanceStatus: true,
      learner: { select: { user: { select: { name: true } } } },
      instructor: { select: { user: { select: { name: true } } } },
      vehicle: { select: { vehicleCode: true, name: true, type: true } },
      enrollment: { select: { course: { select: { name: true } } } },
    },
  });
  if (!lesson) throw new ApiError(404, 'Lesson not found.');

  res.json({
    success: true,
    data: {
      id: lesson.id,
      lessonCode: lesson.lessonCode,
      learnerName: lesson.learner.user.name,
      instructorName: lesson.instructor.user.name,
      vehicleCode: lesson.vehicle.vehicleCode,
      vehicleName: lesson.vehicle.name,
      courseName: lesson.enrollment?.course?.name || 'Driving Lesson',
      startTime: lesson.startTime,
      durationMin: lesson.durationMin,
      status: lesson.status,
      actualStartTime: lesson.actualStartTime,
      attendanceStatus: lesson.attendanceStatus,
      alreadyCheckedIn: lesson.attendanceStatus === 'PRESENT' && Boolean(lesson.actualStartTime),
    },
  });
}));

// Public POST: learner confirms presence by scanning QR (idempotent; unlocks live session & verifies payroll)
router.post('/checkin/:token', asyncHandler(async (req, res) => {
  const id = verifyLessonQrToken(req.params.token);
  if (!id) throw new ApiError(403, 'Invalid or expired lesson QR code.');

  const lesson = await prisma.lesson.findUnique({
    where: { id },
    include: {
      learner: { select: { user: { select: { name: true } } } },
      instructor: { select: { userId: true, user: { select: { name: true } } } },
      vehicle: { select: { vehicleCode: true } },
    },
  });
  if (!lesson) throw new ApiError(404, 'Lesson not found.');
  if (lesson.status === 'CANCELLED') {
    throw new ApiError(409, 'This lesson has been cancelled and cannot be checked in.');
  }

  // Idempotent: never overwrite the original verified check-in timestamp
  if (lesson.attendanceStatus === 'PRESENT' && lesson.actualStartTime) {
    return res.json({
      success: true,
      alreadyCheckedIn: true,
      data: {
        lessonCode: lesson.lessonCode,
        learnerName: lesson.learner.user.name,
        attendanceStatus: lesson.attendanceStatus,
        actualStartTime: lesson.actualStartTime,
      },
    });
  }

  const now = new Date();
  const updated = await prisma.lesson.update({
    where: { id },
    data: {
      attendanceStatus: 'PRESENT',
      actualStartTime: lesson.actualStartTime || now,
      acknowledgedAt: lesson.acknowledgedAt || now,
    },
    select: {
      id: true,
      lessonCode: true,
      attendanceStatus: true,
      actualStartTime: true,
    },
  });

  // Notify instructor + active Admin/Staff so live session & GPS unlock immediately
  const staff = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [{ role: 'ADMIN' }, { role: 'EMPLOYEE', subRole: 'STAFF' }],
    },
    select: { id: true },
  });
  const recipients = [...new Set([lesson.instructor.userId, ...staff.map((u) => u.id)])];
  if (recipients.length > 0) {
    await prisma.notification.createMany({
      data: recipients.map((userId) => ({
        userId,
        channel: 'IN_APP',
        title: 'Learner QR Check-In Verified',
        message: `${lesson.learner.user.name} checked in for ${lesson.lessonCode} (${lesson.vehicle.vehicleCode}). Session & GPS ready.`,
      })),
    });
  }

  res.json({
    success: true,
    alreadyCheckedIn: false,
    data: {
      ...updated,
      learnerName: lesson.learner.user.name,
      vehicleCode: lesson.vehicle.vehicleCode,
    },
  });
}));

// Authenticated GET: generate signed QR check-in token for a lesson
router.get('/:id/qr-token', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({
    where: { id: req.params.id },
    include: {
      learner: { select: { id: true, user: { select: { name: true } } } },
      instructor: { select: { id: true, user: { select: { name: true } } } },
      vehicle: { select: { vehicleCode: true, name: true } },
    },
  });
  if (!lesson) throw new ApiError(404, 'Lesson not found.');

  const isStaff = req.user.role === 'ADMIN' || req.user.subRole === 'STAFF' || req.user.subRole === 'HR';
  const isInstructor = req.user.subRole === 'INSTRUCTOR' && req.user.instructorProfile?.id === lesson.instructorId;
  const isLearner = req.user.subRole === 'LEARNER' && req.user.learnerProfile?.id === lesson.learnerId;
  const isParent = req.user.subRole === 'PARENT' && (req.user.linkedLearners || []).some((l) => l.id === lesson.learnerId);
  if (!isStaff && !isInstructor && !isLearner && !isParent) {
    throw new ApiError(403, 'Access denied to this lesson QR code.');
  }

  const token = signLessonQrToken(lesson.id);
  res.json({
    success: true,
    data: {
      token,
      path: `/checkin/${token}`,
      lessonCode: lesson.lessonCode,
      learnerName: lesson.learner.user.name,
      instructorName: lesson.instructor.user.name,
      vehicleCode: lesson.vehicle.vehicleCode,
      vehicleName: lesson.vehicle.name,
      startTime: lesson.startTime,
      durationMin: lesson.durationMin,
      status: lesson.status,
      attendanceStatus: lesson.attendanceStatus,
      actualStartTime: lesson.actualStartTime,
    },
  });
}));

// Check available instructors & vehicles for a time slot
router.get('/availability', authenticate, asyncHandler(async (req, res) => {
  const { startTime, vehicleType, durationMin, prefersWoman, learnerId } = req.query;
  if (!startTime) throw new ApiError(400, 'startTime query parameter is required.');
  const data = await bookingService.checkAvailability({
    startTime,
    vehicleType: vehicleType || 'CAR',
    durationMin: Number(durationMin || (vehicleType === 'SCOOTER' ? 30 : 45)),
    prefersWoman: prefersWoman === 'true',
    learnerId: learnerId || null,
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
