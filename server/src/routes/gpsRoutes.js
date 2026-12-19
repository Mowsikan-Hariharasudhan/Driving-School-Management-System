const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');
const { authenticate, requireRoles, requireSubRoles } = require('../middleware/auth');
const { asyncHandler, ApiError } = require('../middleware/errorHandler');
const { ingestVehicleGps } = require('../services/gpsIngestionService');

const router = express.Router();

// Physical vehicle GPS device ingestion endpoint (authenticated via device headers)
router.post(
  '/ingest',
  asyncHandler(async (req, res) => {
    const deviceIdentifier = req.headers['x-device-id'];
    const deviceKey = req.headers['x-device-key'];
    const result = await ingestVehicleGps({
      deviceIdentifier,
      deviceKey,
      payload: req.body || {},
    });
    res.status(result.duplicate ? 200 : 201).json({ success: true, ...result });
  })
);

// Register a physical GPS device to a vehicle
router.post(
  '/devices',
  authenticate,
  requireSubRoles('STAFF', 'HR'),
  asyncHandler(async (req, res) => {
    const { vehicleId, deviceIdentifier, protocol = 'HTTP' } = req.body || {};
    if (!vehicleId || !deviceIdentifier) {
      throw new ApiError(400, 'vehicleId and deviceIdentifier are required');
    }
    const rawKey = crypto.randomBytes(24).toString('hex');
    const apiKeyHash = await bcrypt.hash(rawKey, 10);

    const device = await prisma.gpsDevice.create({
      data: { vehicleId, deviceIdentifier, protocol, apiKeyHash },
    });

    res.status(201).json({
      success: true,
      device: {
        id: device.id,
        vehicleId: device.vehicleId,
        deviceIdentifier: device.deviceIdentifier,
        protocol: device.protocol,
      },
      deviceKey: rawKey, // Shown once at registration
    });
  })
);

// List route deviations for a lesson
router.get(
  '/lessons/:lessonId/deviations',
  authenticate,
  requireRoles('ADMIN', 'EMPLOYEE'),
  asyncHandler(async (req, res) => {
    const deviations = await prisma.routeDeviation.findMany({
      where: { lessonId: req.params.lessonId },
      orderBy: { detectedAt: 'desc' },
    });
    res.json({ success: true, deviations });
  })
);

// Submit legitimate reason for a route deviation
router.post(
  '/deviations/:id/reason',
  authenticate,
  requireSubRoles('INSTRUCTOR', 'STAFF'),
  asyncHandler(async (req, res) => {
    const { reason } = req.body || {};
    if (!reason || !reason.trim()) {
      throw new ApiError(400, 'Deviation reason is required');
    }
    const deviation = await prisma.routeDeviation.update({
      where: { id: req.params.id },
      data: { reason: reason.trim(), reviewStatus: 'ACKNOWLEDGED' },
    });
    res.json({ success: true, deviation });
  })
);

module.exports = router;
