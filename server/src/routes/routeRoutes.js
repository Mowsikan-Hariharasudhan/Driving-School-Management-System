const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const olaMaps = require('../services/olaMapsService');

// Check Ola Maps configuration status (never exposes the key itself)
router.get('/status', authenticate, asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    data: { configured: Boolean(process.env.OLA_MAPS_API_KEY && process.env.OLA_MAPS_API_KEY.trim()) },
  });
}));

// List all saved training routes
router.get('/', authenticate, asyncHandler(async (_req, res) => {
  const routes = await prisma.trainingRoute.findMany({
    where: { isActive: true },
    include: { _count: { select: { lessons: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: routes });
}));

// Create/save a training route (Office Staff / Admin)
router.post('/', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const body = z.object({
    name: z.string().min(2),
    description: z.string().optional(),
    originName: z.string().min(2),
    originLat: z.coerce.number(),
    originLng: z.coerce.number(),
    destName: z.string().min(2),
    destLat: z.coerce.number(),
    destLng: z.coerce.number(),
    waypoints: z.array(z.any()).optional().default([]),
    geometry: z.any().optional(),
    estimatedDistanceM: z.coerce.number().int().min(0).optional().default(0),
    estimatedDurationS: z.coerce.number().int().min(0).optional().default(0),
  }).parse(req.body);

  const count = await prisma.trainingRoute.count();
  const routeCode = `RT-${String(count + 1).padStart(3, '0')}`;
  const created = await prisma.trainingRoute.create({
    data: { routeCode, ...body },
  });
  res.status(201).json({ success: true, data: created });
}));

// Generate road-following route via Ola Maps Directions API
router.post('/generate', authenticate, requireSubRoles('STAFF', 'HR'), asyncHandler(async (req, res) => {
  const { origin, destination, waypoints } = z.object({
    origin: z.object({ lat: z.coerce.number(), lng: z.coerce.number() }),
    destination: z.object({ lat: z.coerce.number(), lng: z.coerce.number() }),
    waypoints: z.array(z.object({ lat: z.coerce.number(), lng: z.coerce.number() })).optional(),
  }).parse(req.body);

  const route = await olaMaps.generateRoute({ origin, destination, waypoints });
  res.json({ success: true, data: route });
}));

// Ola Maps Places Autocomplete
router.get('/places/autocomplete', authenticate, asyncHandler(async (req, res) => {
  const results = await olaMaps.autocompletePlaces(req.query.input);
  res.json({ success: true, data: results });
}));

// Ola Maps Place Details
router.get('/places/details', authenticate, asyncHandler(async (req, res) => {
  if (!req.query.place_id) throw new ApiError(400, 'place_id is required.');
  const details = await olaMaps.getPlaceDetails(req.query.place_id);
  res.json({ success: true, data: details });
}));

module.exports = router;
