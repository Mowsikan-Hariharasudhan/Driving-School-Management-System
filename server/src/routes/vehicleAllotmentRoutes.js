const express = require('express');
const prisma = require('../config/prisma');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');

const router = express.Router();

// Instructor: view own assigned vehicle
router.get(
  '/my-vehicle',
  authenticate,
  requireSubRoles('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const instructorId = req.user.instructorProfile?.id;
    if (!instructorId) throw new ApiError(404, 'Instructor profile not found');

    const active = await prisma.instructorVehicleAssignment.findFirst({
      where: { instructorId, status: 'ACTIVE' },
      include: { vehicle: true },
      orderBy: { assignedAt: 'desc' },
    });
    res.json({ success: true, data: active });
  })
);

// Staff/Admin: list all instructors, their active vehicle assignment, history, and summary
router.get(
  '/',
  authenticate,
  requireSubRoles('STAFF', 'HR'),
  asyncHandler(async (_req, res) => {
    const [instructors, vehicles, history] = await Promise.all([
      prisma.instructorProfile.findMany({
        where: { isActive: true },
        include: {
          user: { select: { name: true, email: true, phone: true } },
          assignedVehicle: true,
          vehicleAssignments: {
            include: { vehicle: true },
            orderBy: { assignedAt: 'desc' },
            take: 10,
          },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      prisma.vehicle.findMany({ orderBy: { registrationNo: 'asc' } }),
      prisma.instructorVehicleAssignment.findMany({
        include: {
          instructor: { include: { user: { select: { name: true } } } },
          vehicle: true,
        },
        orderBy: { assignedAt: 'desc' },
        take: 30,
      }),
    ]);

    const assignedVehicleIds = new Set(
      instructors.map((i) => i.assignedVehicleId).filter(Boolean)
    );

    const summary = {
      totalVehicles: vehicles.length,
      assignedVehicles: assignedVehicleIds.size,
      availableVehicles: vehicles.filter(
        (v) => v.status === 'AVAILABLE' && !assignedVehicleIds.has(v.id)
      ).length,
      unassignedInstructors: instructors.filter((i) => !i.assignedVehicleId).length,
    };

    res.json({ success: true, data: { instructors, vehicles, history, summary } });
  })
);

// Staff/Admin: allocate or change vehicle for an instructor (transactional)
router.post(
  '/',
  authenticate,
  requireSubRoles('STAFF', 'HR'),
  asyncHandler(async (req, res) => {
    const { instructorId, vehicleId, assignedAt, notes } = req.body || {};
    if (!instructorId || !vehicleId) {
      throw new ApiError(400, 'instructorId and vehicleId are required');
    }

    const result = await prisma.$transaction(async (tx) => {
      const instructor = await tx.instructorProfile.findUnique({
        where: { id: instructorId },
      });
      if (!instructor || !instructor.isActive) {
        throw new ApiError(404, 'Active instructor not found');
      }

      const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
      if (!vehicle) throw new ApiError(404, 'Vehicle not found');
      if (vehicle.status !== 'AVAILABLE') {
        throw new ApiError(409, `Vehicle ${vehicle.registrationNo} is ${vehicle.status}`);
      }

      const conflict = await tx.instructorProfile.findFirst({
        where: { assignedVehicleId: vehicleId, id: { not: instructorId } },
      });
      if (conflict) {
        throw new ApiError(409, 'Vehicle is already assigned to another instructor');
      }

      // Release any previous active assignment for this instructor (preserve history)
      await tx.instructorVehicleAssignment.updateMany({
        where: { instructorId, status: 'ACTIVE' },
        data: { status: 'RELEASED', releasedAt: new Date() },
      });

      const assignment = await tx.instructorVehicleAssignment.create({
        data: {
          instructorId,
          vehicleId,
          assignedAt: assignedAt ? new Date(assignedAt) : new Date(),
          status: 'ACTIVE',
          notes: notes || null,
        },
        include: { vehicle: true },
      });

      await tx.instructorProfile.update({
        where: { id: instructorId },
        data: { assignedVehicleId: vehicleId },
      });

      return assignment;
    });

    res.status(201).json({ success: true, data: result });
  })
);

// Staff/Admin: release an instructor's active vehicle assignment (preserves history)
router.delete(
  '/:instructorId',
  authenticate,
  requireSubRoles('STAFF', 'HR'),
  asyncHandler(async (req, res) => {
    await prisma.$transaction(async (tx) => {
      await tx.instructorVehicleAssignment.updateMany({
        where: { instructorId: req.params.instructorId, status: 'ACTIVE' },
        data: { status: 'RELEASED', releasedAt: new Date() },
      });
      await tx.instructorProfile.update({
        where: { id: req.params.instructorId },
        data: { assignedVehicleId: null },
      });
    });
    res.json({ success: true, message: 'Vehicle assignment released' });
  })
);

module.exports = router;
