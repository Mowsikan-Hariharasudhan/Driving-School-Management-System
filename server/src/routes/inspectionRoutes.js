const express = require('express');
const prisma = require('../config/prisma');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');

const router = express.Router();
const CUTOFF_MINUTES = 30;

// Instructor: upcoming lessons with 30-min complaint deadline
router.get(
  '/upcoming',
  authenticate,
  requireSubRoles('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const instructorId = req.user.instructorProfile?.id;
    if (!instructorId) throw new ApiError(404, 'Instructor profile not found');

    const lessons = await prisma.lesson.findMany({
      where: {
        instructorId,
        status: 'SCHEDULED',
        endTime: { gte: new Date() },
      },
      include: {
        learner: { include: { user: { select: { name: true } } } },
        vehicle: true,
      },
      orderBy: { startTime: 'asc' },
      take: 20,
    });

    const enriched = lessons.map((l) => {
      const deadline = new Date(new Date(l.startTime).getTime() - CUTOFF_MINUTES * 60000);
      return {
        ...l,
        complaintDeadline: deadline.toISOString(),
        isPastDeadline: Date.now() > deadline.getTime(),
      };
    });

    res.json({ success: true, data: enriched });
  })
);

// Instructor: submit vehicle inspection & complaint (enforces 30-min server-side deadline)
router.post(
  '/',
  authenticate,
  requireSubRoles('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const instructorId = req.user.instructorProfile?.id;
    if (!instructorId) throw new ApiError(404, 'Instructor profile not found');

    const { lessonId, checklist, category, severity, isEmergency = false, description, remarks } =
      req.body || {};

    if (!lessonId || !category || !severity || !description) {
      throw new ApiError(400, 'lessonId, category, severity, and description are required');
    }

    const lesson = await prisma.lesson.findFirst({
      where: { id: lessonId, instructorId },
      include: { vehicle: true },
    });
    if (!lesson) {
      throw new ApiError(404, 'Lesson not found for this instructor');
    }

    const deadline = new Date(new Date(lesson.startTime).getTime() - CUTOFF_MINUTES * 60000);
    const pastDeadline = Date.now() > deadline.getTime();

    if (pastDeadline && !isEmergency) {
      throw new ApiError(
        409,
        'The 30-minute pre-lesson complaint deadline has passed. Use Emergency Safety Complaint for critical defects.'
      );
    }

    const complaint = await prisma.$transaction(async (tx) => {
      const created = await tx.vehicleInspectionComplaint.create({
        data: {
          lessonId: lesson.id,
          instructorId,
          vehicleId: lesson.vehicleId,
          checklist: checklist || {},
          category,
          severity,
          isEmergency: Boolean(isEmergency),
          description,
          remarks: remarks || null,
          status: severity === 'CRITICAL' ? 'MAINTENANCE_REQUIRED' : 'SUBMITTED',
        },
      });

      if (severity === 'CRITICAL') {
        await tx.vehicle.update({
          where: { id: lesson.vehicleId },
          data: { status: 'MAINTENANCE' },
        });
      }

      return created;
    });

    res.status(201).json({ success: true, data: complaint });
  })
);

// Staff/Admin: list all vehicle inspection complaints
router.get(
  '/',
  authenticate,
  requireSubRoles('STAFF', 'HR'),
  asyncHandler(async (_req, res) => {
    const complaints = await prisma.vehicleInspectionComplaint.findMany({
      include: {
        instructor: { include: { user: { select: { name: true } } } },
        vehicle: true,
      },
      orderBy: { submittedAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: complaints });
  })
);

// Staff/Admin: update complaint status & optionally clear vehicle
router.put(
  '/:id/status',
  authenticate,
  requireSubRoles('STAFF', 'HR'),
  asyncHandler(async (req, res) => {
    const { status, resolutionNotes, markVehicleAvailable } = req.body || {};
    if (!status) throw new ApiError(400, 'status is required');

    const updated = await prisma.$transaction(async (tx) => {
      const complaint = await tx.vehicleInspectionComplaint.update({
        where: { id: req.params.id },
        data: {
          status,
          resolutionNotes: resolutionNotes || null,
          resolvedAt: status === 'RESOLVED' ? new Date() : null,
        },
      });

      if (markVehicleAvailable && status === 'RESOLVED') {
        await tx.vehicle.update({
          where: { id: complaint.vehicleId },
          data: { status: 'AVAILABLE' },
        });
      }
      return complaint;
    });

    res.json({ success: true, data: updated });
  })
);

module.exports = router;
