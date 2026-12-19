const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles, requireSubRoles } = require('../middleware/auth');

function ensureLessonAccess(user, lesson) {
  if (user.role === 'ADMIN') return;
  if (user.role === 'EMPLOYEE' && (user.subRole === 'STAFF' || user.subRole === 'HR')) return;
  if (user.subRole === 'INSTRUCTOR' && user.instructorProfile?.id === lesson.instructorId) return;
  throw new ApiError(403, 'Access denied. You do not own this assignment.');
}

async function notifyStaff(title, message) {
  const staffUsers = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [{ role: 'ADMIN' }, { role: 'EMPLOYEE', subRole: { in: ['STAFF', 'HR'] } }],
    },
    select: { id: true },
  });
  if (staffUsers.length === 0) return;
  await prisma.notification.createMany({
    data: staffUsers.map((u) => ({
      userId: u.id,
      channel: 'IN_APP',
      title,
      message,
    })),
  });
}

// ============================================================
// INSTRUCTOR DASHBOARD OVERVIEW (strictly scoped to own work)
// ============================================================
router.get('/instructor-dashboard', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const instructorId = req.user.instructorProfile?.id || req.query.instructorId;
  const where = instructorId ? { instructorId } : {};

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  const [lessons, leaves, notifications, incidents] = await Promise.all([
    prisma.lesson.findMany({
      where,
      include: {
        learner: { include: { user: { select: { name: true, phone: true } } } },
        instructor: { include: { user: { select: { name: true } } } },
        vehicle: true,
        enrollment: { include: { course: true } },
        route: true,
        _count: { select: { messages: true, gpsLogs: true } },
      },
      orderBy: { startTime: 'asc' },
    }),
    prisma.leaveRequest.findMany({
      where: { ...where, status: 'APPROVED', endDate: { gte: startOfDay } },
      orderBy: { startDate: 'asc' },
    }),
    prisma.notification.findMany({
      where: { userId: req.user.id },
      take: 15,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.incidentReport.findMany({
      where,
      take: 10,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const todayLessons = lessons.filter((l) => {
    const t = new Date(l.startTime);
    return t >= startOfDay && t < endOfDay && l.status !== 'CANCELLED';
  });
  const activeSession = lessons.find((l) => l.status === 'SCHEDULED' && l.actualStartTime && !l.actualEndTime) || null;
  const upcomingLessons = lessons.filter((l) => l.status === 'SCHEDULED' && new Date(l.startTime) >= startOfDay);
  const completedLessons = lessons.filter((l) => l.status === 'COMPLETED');
  const cancelledLessons = lessons.filter((l) => l.status === 'CANCELLED');
  const pendingAck = lessons.filter((l) => l.status === 'SCHEDULED' && !l.acknowledgedAt);

  res.json({
    success: true,
    data: {
      counts: {
        today: todayLessons.length,
        upcoming: upcomingLessons.length,
        completed: completedLessons.length,
        cancelled: cancelledLessons.length,
        pendingAck: pendingAck.length,
        unreadNotifications: notifications.filter((n) => !n.isRead).length,
      },
      activeSession,
      todayLessons,
      assignments: lessons,
      approvedLeaves: leaves,
      notifications,
      incidents,
    },
  });
}));

// Assignment Detail (shared by Office Staff & owning Instructor)
router.get('/lessons/:id', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({
    where: { id: req.params.id },
    include: {
      learner: { include: { user: { select: { name: true, phone: true } }, skillProgress: true } },
      instructor: { include: { user: { select: { id: true, name: true, phone: true } } } },
      vehicle: true,
      enrollment: { include: { course: true } },
      route: true,
      messages: { orderBy: { createdAt: 'asc' } },
      incidents: { orderBy: { createdAt: 'desc' } },
      gpsLogs: { orderBy: { recordedAt: 'desc' }, take: 50 },
    },
  });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);
  res.json({ success: true, data: lesson });
}));

// Instructor acknowledges assignment
router.post('/lessons/:id/acknowledge', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({ where: { id: req.params.id } });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);

  const updated = await prisma.lesson.update({
    where: { id: lesson.id },
    data: { acknowledgedAt: new Date() },
  });
  await notifyStaff(`Assignment Acknowledged`, `${req.user.name} acknowledged lesson ${lesson.lessonCode}.`);
  res.json({ success: true, data: updated });
}));

// Instructor starts authorized training session (enables GPS tracking)
router.post('/lessons/:id/start', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({ where: { id: req.params.id } });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);
  if (lesson.status !== 'SCHEDULED') {
    throw new ApiError(400, `Cannot start a lesson in status ${lesson.status}.`);
  }

  const updated = await prisma.lesson.update({
    where: { id: lesson.id },
    data: { actualStartTime: lesson.actualStartTime || new Date(), acknowledgedAt: lesson.acknowledgedAt || new Date() },
  });
  await notifyStaff(`Session Started`, `${req.user.name} started lesson ${lesson.lessonCode}. Live GPS tracking authorized.`);
  res.json({ success: true, data: updated });
}));

// Submit GPS update ONLY for authorized active session
router.post('/lessons/:id/gps', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({ where: { id: req.params.id } });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);
  if (lesson.status !== 'SCHEDULED' || !lesson.actualStartTime) {
    throw new ApiError(400, 'GPS updates are only accepted during an active started session.');
  }

  const body = z.object({
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    accuracy: z.coerce.number().optional(),
    speed: z.coerce.number().optional(),
    heading: z.coerce.number().optional(),
  }).parse(req.body);

  const log = await prisma.gpsLocationLog.create({
    data: {
      lessonId: lesson.id,
      instructorId: lesson.instructorId,
      latitude: body.latitude,
      longitude: body.longitude,
      accuracy: body.accuracy ?? null,
      speed: body.speed ?? null,
      heading: body.heading ?? null,
    },
  });
  res.status(201).json({ success: true, data: log });
}));

// Read GPS trail (Office Staff / Admin / owning Instructor)
router.get('/lessons/:id/gps', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({ where: { id: req.params.id } });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);

  const logs = await prisma.gpsLocationLog.findMany({
    where: { lessonId: lesson.id },
    orderBy: { recordedAt: 'asc' },
  });
  res.json({ success: true, data: logs });
}));

// Office Staff / Admin monitors all active training sessions
router.get('/active-sessions', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (_req, res) => {
  const sessions = await prisma.lesson.findMany({
    where: { status: 'SCHEDULED', actualStartTime: { not: null }, actualEndTime: null },
    include: {
      learner: { include: { user: { select: { name: true } } } },
      instructor: { include: { user: { select: { name: true } } } },
      vehicle: true,
      route: true,
      gpsLogs: { orderBy: { recordedAt: 'desc' }, take: 1 },
    },
    orderBy: { actualStartTime: 'desc' },
  });
  res.json({ success: true, data: sessions });
}));

// Assignment Communication Center (Office Staff ↔ Instructor)
router.get('/lessons/:id/messages', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({ where: { id: req.params.id } });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);

  const messages = await prisma.assignmentMessage.findMany({
    where: { lessonId: lesson.id },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ success: true, data: messages });
}));

router.post('/lessons/:id/messages', authenticate, asyncHandler(async (req, res) => {
  const lesson = await prisma.lesson.findUnique({
    where: { id: req.params.id },
    include: { instructor: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!lesson) throw new ApiError(404, 'Assignment not found.');
  ensureLessonAccess(req.user, lesson);

  const { messageType, body } = z.object({
    messageType: z.enum(['INSTRUCTION', 'UPDATE', 'RESCHEDULE_REQUEST', 'INCIDENT', 'VEHICLE_ISSUE', 'ATTENDANCE']).default('UPDATE'),
    body: z.string().min(2),
  }).parse(req.body);

  const message = await prisma.assignmentMessage.create({
    data: {
      lessonId: lesson.id,
      senderId: req.user.id,
      senderName: req.user.name,
      senderRole: req.user.subRole || req.user.role,
      messageType,
      body,
    },
  });

  // Notify the other side automatically
  if (req.user.subRole === 'INSTRUCTOR') {
    await notifyStaff(`${messageType} · ${lesson.lessonCode}`, `${req.user.name}: ${body}`);
  } else {
    await prisma.notification.create({
      data: {
        userId: lesson.instructor.user.id,
        channel: 'IN_APP',
        title: `Update on ${lesson.lessonCode}`,
        message: `${req.user.name} (${messageType}): ${body}`,
      },
    });
  }

  res.status(201).json({ success: true, data: message });
}));

// Incident Reports (Instructor → Office Staff)
router.get('/incidents', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const where = req.user.subRole === 'INSTRUCTOR'
    ? { instructorId: req.user.instructorProfile?.id || '__none__' }
    : {};
  const incidents = await prisma.incidentReport.findMany({
    where,
    include: {
      instructor: { include: { user: { select: { name: true } } } },
      vehicle: { select: { vehicleCode: true, name: true } },
      lesson: { select: { lessonCode: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: incidents });
}));

router.post('/incidents', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const body = z.object({
    lessonId: z.string().optional().nullable(),
    vehicleId: z.string().optional().nullable(),
    instructorId: z.string().optional(),
    type: z.enum(['BREAKDOWN', 'DELAY', 'LEARNER_ABSENT', 'ROUTE_ISSUE', 'ACCIDENT', 'OTHER']),
    description: z.string().min(3),
  }).parse(req.body);

  const instructorId = body.instructorId || req.user.instructorProfile?.id;
  if (!instructorId) throw new ApiError(400, 'instructorId is required.');

  const incident = await prisma.incidentReport.create({
    data: {
      lessonId: body.lessonId || null,
      vehicleId: body.vehicleId || null,
      instructorId,
      type: body.type,
      description: body.description,
    },
  });

  await notifyStaff(`Incident: ${body.type}`, `${req.user.name} reported: ${body.description}`);
  res.status(201).json({ success: true, data: incident });
}));

router.post('/incidents/:id/resolve', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const { resolvedNote } = z.object({ resolvedNote: z.string().optional() }).parse(req.body || {});
  const updated = await prisma.incidentReport.update({
    where: { id: req.params.id },
    data: { status: 'RESOLVED', resolvedById: req.user.id, resolvedNote: resolvedNote || null, resolvedAt: new Date() },
  });
  res.json({ success: true, data: updated });
}));

module.exports = router;
