const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles, requireSubRoles } = require('../middleware/auth');
const leaveService = require('../services/leaveService');

// List leave requests (HR/Admin/Staff see all; Instructors see their own)
router.get('/', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const where = req.user.subRole === 'INSTRUCTOR'
    ? { instructorId: req.user.instructorProfile?.id || '__none__' }
    : {};

  const leaves = await prisma.leaveRequest.findMany({
    where,
    include: {
      instructor: { include: { user: { select: { name: true, phone: true } } } },
      reviewedBy: { select: { name: true, subRole: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Attach affected lesson counts for approved/pending leaves so HR can plan rescheduling
  const enriched = await Promise.all(
    leaves.map(async (lv) => {
      const affectedLessons = await prisma.lesson.findMany({
        where: {
          instructorId: lv.instructorId,
          status: 'SCHEDULED',
          startTime: { lte: lv.endDate },
          endTime: { gte: lv.startDate },
        },
        include: {
          learner: { include: { user: { select: { name: true } } } },
          vehicle: { select: { vehicleCode: true, name: true } },
        },
      });
      return { ...lv, affectedLessons };
    })
  );

  res.json({ success: true, data: enriched });
}));

// Trainer submits leave request (starts as PENDING)
router.post('/', authenticate, requireSubRoles('INSTRUCTOR', 'HR', 'STAFF'), asyncHandler(async (req, res) => {
  const schema = z.object({
    instructorId: z.string().optional(),
    startDate: z.string(),
    endDate: z.string(),
    reason: z.string().min(3),
  });
  const body = schema.parse(req.body);
  const instructorId = body.instructorId || req.user.instructorProfile?.id;
  if (!instructorId) throw new ApiError(400, 'instructorId is required.');

  const leave = await leaveService.submitLeaveRequest({
    instructorId,
    startDate: body.startDate,
    endDate: body.endDate,
    reason: body.reason,
  });
  res.status(201).json({ success: true, data: leave });
}));

// HR / Admin approves or rejects leave request
router.post('/:id/review', authenticate, requireSubRoles('HR'), asyncHandler(async (req, res) => {
  const { status, reviewNote } = z.object({
    status: z.enum(['APPROVED', 'REJECTED']),
    reviewNote: z.string().optional(),
  }).parse(req.body);

  const result = await leaveService.reviewLeaveRequest({
    leaveId: req.params.id,
    reviewerId: req.user.id,
    status,
    reviewNote,
  });
  res.json({ success: true, data: result });
}));

module.exports = router;
