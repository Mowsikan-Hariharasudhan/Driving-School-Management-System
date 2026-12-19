const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles, requireSubRoles } = require('../middleware/auth');
const fleetService = require('../services/fleetService');

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const vehicles = await prisma.vehicle.findMany({
    include: {
      fuelLogs: { orderBy: { filledAt: 'desc' }, take: 5 },
      serviceLogs: { orderBy: { servicedAt: 'desc' }, take: 5 },
      breakdowns: { orderBy: { reportedAt: 'desc' }, take: 5 },
      trafficFines: {
        include: { instructor: { include: { user: { select: { name: true } } } } },
        orderBy: { occurredAt: 'desc' },
      },
      _count: { select: { lessons: true, breakdowns: true, trafficFines: true } },
    },
    orderBy: { vehicleCode: 'asc' },
  });

  const enriched = vehicles.map((v) => {
    const fuelCost = v.fuelLogs.reduce((s, f) => s + Number(f.amount), 0);
    const serviceCost = v.serviceLogs.reduce((s, l) => s + Number(l.cost), 0);
    const fineCost = v.trafficFines.reduce((s, t) => s + Number(t.amount), 0);
    const daysToInsurance = Math.ceil((new Date(v.insuranceExpiry) - Date.now()) / (1000 * 60 * 60 * 24));
    const daysToService = Math.ceil((new Date(v.nextServiceDate) - Date.now()) / (1000 * 60 * 60 * 24));
    return {
      ...v,
      runningCost: fuelCost + serviceCost + fineCost,
      fuelCost,
      serviceCost,
      fineCost,
      daysToInsurance,
      daysToService,
    };
  });

  res.json({ success: true, data: enriched });
}));

// Report breakdown & identify affected lessons
router.post('/:id/breakdown', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const { description } = z.object({ description: z.string().min(3) }).parse(req.body);
  const data = await fleetService.reportBreakdown({ vehicleId: req.params.id, description });
  res.status(201).json({ success: true, data });
}));

// Restore vehicle to AVAILABLE
router.post('/:id/restore', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const [vehicle] = await prisma.$transaction([
    prisma.vehicle.update({ where: { id: req.params.id }, data: { status: 'AVAILABLE' } }),
    prisma.vehicleBreakdown.updateMany({
      where: { vehicleId: req.params.id, isResolved: false },
      data: { isResolved: true, resolvedAt: new Date() },
    }),
  ]);
  res.json({ success: true, data: vehicle });
}));

// Mark vehicle under MAINTENANCE
router.post('/:id/maintenance', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const { description, cost } = z.object({
    description: z.string().min(2),
    cost: z.coerce.number().min(0).default(0),
  }).parse(req.body);

  const [vehicle, log] = await prisma.$transaction([
    prisma.vehicle.update({ where: { id: req.params.id }, data: { status: 'MAINTENANCE' } }),
    prisma.vehicleServiceLog.create({ data: { vehicleId: req.params.id, description, cost } }),
  ]);
  res.json({ success: true, data: { vehicle, log } });
}));

// Reassign an affected lesson to a replacement vehicle
router.post('/reassign-lesson/:lessonId', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const { replacementVehicleId } = z.object({ replacementVehicleId: z.string() }).parse(req.body);
  const updated = await fleetService.reassignLessonVehicle(req.params.lessonId, replacementVehicleId);
  res.json({ success: true, data: updated });
}));

// Log fuel expense
router.post('/:id/fuel', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const { litres, amount, odometer } = z.object({
    litres: z.coerce.number().positive(),
    amount: z.coerce.number().positive(),
    odometer: z.coerce.number().int().optional(),
  }).parse(req.body);
  const log = await prisma.vehicleFuelLog.create({
    data: { vehicleId: req.params.id, litres, amount, odometer: odometer || null },
  });
  res.status(201).json({ success: true, data: log });
}));

// Log traffic fine (auto-traces instructor driving at fine timestamp)
router.post('/:id/fines', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const body = z.object({
    challanNo: z.string().min(3),
    reason: z.string().min(3),
    amount: z.coerce.number().positive(),
    occurredAt: z.string(),
  }).parse(req.body);
  const result = await fleetService.logTrafficFine({ vehicleId: req.params.id, ...body });
  res.status(201).json({ success: true, data: result });
}));

module.exports = router;
