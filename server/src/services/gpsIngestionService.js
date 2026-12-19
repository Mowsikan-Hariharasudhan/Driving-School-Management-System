const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');

const DEVIATION_THRESHOLD_M = Number(process.env.ROUTE_DEVIATION_THRESHOLD_M || 150);

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculateMinDistanceToRouteM(lat, lng, geometry) {
  const coords = geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length === 0) return null;
  let min = Infinity;
  for (const [rLng, rLat] of coords) {
    const d = haversineMeters(lat, lng, rLat, rLng);
    if (d < min) min = d;
  }
  return Number.isFinite(min) ? Math.round(min) : null;
}

/**
 * Modular protocol adapter for physical vehicle GPS trackers.
 * Supports HTTP, MQTT, TCP, and SIM-based payloads.
 */
function normalizeDevicePayload(protocol, raw) {
  const lat = Number(raw.latitude ?? raw.lat);
  const lng = Number(raw.longitude ?? raw.lng ?? raw.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new ApiError(400, 'Invalid GPS latitude or longitude');
  }
  const recordedAt = raw.timestamp ? new Date(raw.timestamp) : new Date();
  if (Number.isNaN(recordedAt.getTime())) {
    throw new ApiError(400, 'Invalid GPS timestamp');
  }
  return {
    protocol: protocol || 'HTTP',
    latitude: lat,
    longitude: lng,
    speed: raw.speed != null ? Number(raw.speed) : null,
    heading: raw.heading != null ? Number(raw.heading) : null,
    accuracy: raw.accuracy != null ? Number(raw.accuracy) : null,
    recordedAt,
  };
}

async function ingestVehicleGps({ deviceIdentifier, deviceKey, payload }) {
  if (!deviceIdentifier || !deviceKey) {
    throw new ApiError(401, 'Device credentials (x-device-id, x-device-key) are required');
  }

  const device = await prisma.gpsDevice.findUnique({ where: { deviceIdentifier } });
  if (!device || !device.isActive) {
    throw new ApiError(401, 'GPS device not registered or inactive');
  }

  const validKey = await bcrypt.compare(deviceKey, device.apiKeyHash);
  if (!validKey) {
    throw new ApiError(401, 'Invalid GPS device credentials');
  }

  const normalized = normalizeDevicePayload(device.protocol, payload);

  const activeLesson = await prisma.lesson.findFirst({
    where: {
      vehicleId: device.vehicleId,
      status: 'SCHEDULED',
      actualStartTime: { not: null },
      actualEndTime: null,
    },
    include: { route: true },
    orderBy: { actualStartTime: 'desc' },
  });

  if (!activeLesson) {
    throw new ApiError(409, 'No active training lesson for this vehicle');
  }

  const lastLog = await prisma.gpsLocationLog.findFirst({
    where: { lessonId: activeLesson.id },
    orderBy: { recordedAt: 'desc' },
  });

  if (
    lastLog &&
    lastLog.latitude === normalized.latitude &&
    lastLog.longitude === normalized.longitude &&
    Math.abs(normalized.recordedAt.getTime() - lastLog.recordedAt.getTime()) < 2000
  ) {
    return { duplicate: true, log: lastLog, deviation: null };
  }

  const log = await prisma.gpsLocationLog.create({
    data: {
      lessonId: activeLesson.id,
      instructorId: activeLesson.instructorId,
      vehicleId: device.vehicleId,
      deviceIdentifier: device.deviceIdentifier,
      latitude: normalized.latitude,
      longitude: normalized.longitude,
      accuracy: normalized.accuracy,
      speed: normalized.speed,
      heading: normalized.heading,
      recordedAt: normalized.recordedAt,
    },
  });

  await prisma.gpsDevice.update({
    where: { id: device.id },
    data: { lastSeenAt: new Date() },
  });

  let deviation = null;
  if (activeLesson.route?.geometry && (normalized.accuracy == null || normalized.accuracy <= 50)) {
    const distM = calculateMinDistanceToRouteM(
      normalized.latitude,
      normalized.longitude,
      activeLesson.route.geometry
    );
    if (distM !== null && distM > DEVIATION_THRESHOLD_M) {
      deviation = await prisma.routeDeviation.create({
        data: {
          lessonId: activeLesson.id,
          vehicleId: device.vehicleId,
          instructorId: activeLesson.instructorId,
          latitude: normalized.latitude,
          longitude: normalized.longitude,
          deviationDistanceM: distM,
        },
      });
    }
  }

  return { duplicate: false, log, deviation };
}

module.exports = {
  DEVIATION_THRESHOLD_M,
  haversineMeters,
  calculateMinDistanceToRouteM,
  normalizeDevicePayload,
  ingestVehicleGps,
};
