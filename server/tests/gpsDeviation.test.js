const assert = require('assert');
const {
  normalizeDevicePayload,
  calculateMinDistanceToRouteM,
} = require('../src/services/gpsIngestionService');

console.log('Running GPS & Route Deviation unit tests...');

// 1. Valid payload normalization
const valid = normalizeDevicePayload('HTTP', {
  lat: 10.6589,
  lng: 77.0085,
  speed: 28,
  accuracy: 6,
  timestamp: '2026-12-19T10:00:00Z',
});
assert.strictEqual(valid.latitude, 10.6589);
assert.strictEqual(valid.longitude, 77.0085);
assert.strictEqual(valid.protocol, 'HTTP');

// 2. Reject invalid coordinates
assert.throws(
  () => normalizeDevicePayload('HTTP', { lat: 999, lng: 77.0085 }),
  /Invalid GPS latitude or longitude/
);

// 3. Reject invalid timestamp
assert.throws(
  () => normalizeDevicePayload('HTTP', { lat: 10.6589, lng: 77.0085, timestamp: 'not-a-date' }),
  /Invalid GPS timestamp/
);

// 4. Route deviation distance calculation
const sampleGeometry = {
  type: 'LineString',
  coordinates: [
    [77.0085, 10.6589],
    [77.0145, 10.6615],
  ],
};
const onRouteDist = calculateMinDistanceToRouteM(10.6589, 77.0085, sampleGeometry);
assert.strictEqual(onRouteDist, 0);

const offRouteDist = calculateMinDistanceToRouteM(10.6700, 77.0200, sampleGeometry);
assert.ok(offRouteDist > 150, `Expected >150m, got ${offRouteDist}m`);

console.log('✅ All 4 GPS & Route Deviation unit tests passed.');
