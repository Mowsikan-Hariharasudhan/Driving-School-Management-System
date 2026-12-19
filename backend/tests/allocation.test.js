const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  getClient: jest.fn(),
  pool: { query: jest.fn(), on: jest.fn() },
}));

process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');

const db = require('../src/config/db');
const app = require('../src/app');
const { DEFAULT_ROUTES, DEFAULT_INSTRUCTORS } = require('../src/db/seed');
const { normalizeRouteResponse } = require('../src/services/olaMapsService');

const SECRET = process.env.JWT_SECRET;
const adminToken = jwt.sign({ id: 1, email: 'admin@dsms.local', name: 'DSMS Admin', role: 'admin' }, SECRET);
const arjunToken = jwt.sign(
  { id: 2, email: 'arjun.kumar@dsms.local', name: 'Arjun Kumar', role: 'instructor', instructorId: 1 },
  SECRET
);

describe('Route Allocation & Instructor Dashboard Workflow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('seeds 8 default Pollachi routes and 4 default instructors', () => {
    expect(DEFAULT_ROUTES).toHaveLength(8);
    expect(DEFAULT_ROUTES[0].routeName).toBe('Pollachi Town Practice');
    expect(DEFAULT_INSTRUCTORS).toHaveLength(4);
    expect(DEFAULT_INSTRUCTORS[0]).toMatchObject({ code: 'INS001', name: 'Arjun Kumar' });
  });

  it('allows admin to allocate a route to an available instructor', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 1, route_name: 'Pollachi Town Practice', is_active: true }] }) // route
        .mockResolvedValueOnce({ rows: [{ id: 1, name: 'Arjun Kumar', is_available: true }] }) // instructor
        .mockResolvedValueOnce({ rows: [] }) // duplicate check
        .mockResolvedValueOnce({ rows: [] }) // overlap check
        .mockResolvedValueOnce({ rows: [{ id: 10, route_id: 1, instructor_id: 1, assignment_status: 'assigned' }] }) // insert
        .mockResolvedValueOnce({}) // update route status
        .mockResolvedValueOnce({}), // COMMIT
      release: jest.fn(),
    };
    db.getClient.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/route-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        routeId: 1,
        instructorId: 1,
        scheduledDate: '2026-12-20',
        scheduledStartTime: '09:00',
        scheduledEndTime: '10:00',
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.assignment.assignment_status).toBe('assigned');
  });

  it('rejects duplicate route allocation with 409', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 1, is_active: true }] })
        .mockResolvedValueOnce({ rows: [{ id: 1, is_available: true }] })
        .mockResolvedValueOnce({ rows: [{ id: 10 }] }) // duplicate found
        .mockResolvedValueOnce({}), // ROLLBACK
      release: jest.fn(),
    };
    db.getClient.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/route-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        routeId: 1,
        instructorId: 1,
        scheduledDate: '2026-12-20',
        scheduledStartTime: '09:00',
        scheduledEndTime: '10:00',
      });

    expect(res.statusCode).toBe(409);
  });

  it('rejects overlapping assignment for an instructor with 409', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 2, is_active: true }] })
        .mockResolvedValueOnce({ rows: [{ id: 1, is_available: true }] })
        .mockResolvedValueOnce({ rows: [] }) // no exact duplicate
        .mockResolvedValueOnce({ rows: [{ id: 10 }] }) // overlap found
        .mockResolvedValueOnce({}), // ROLLBACK
      release: jest.fn(),
    };
    db.getClient.mockResolvedValueOnce(mockClient);

    const res = await request(app)
      .post('/api/route-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        routeId: 2,
        instructorId: 1,
        scheduledDate: '2026-12-20',
        scheduledStartTime: '09:30',
        scheduledEndTime: '10:30',
      });

    expect(res.statusCode).toBe(409);
  });

  it('returns only the authenticated instructor routes and blocks admin from instructor endpoint', async () => {
    const forbidden = await request(app)
      .get('/api/instructor/my-routes')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(forbidden.statusCode).toBe(403);

    db.query
      .mockResolvedValueOnce({ rows: [{ id: 1, instructor_code: 'INS001', name: 'Arjun Kumar' }] })
      .mockResolvedValueOnce({ rows: [{ assignment_id: 10, route_name: 'Pollachi Town Practice' }] });

    const res = await request(app)
      .get('/api/instructor/my-routes')
      .set('Authorization', `Bearer ${arjunToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.instructor.name).toBe('Arjun Kumar');
    expect(res.body.assignments[0].route_name).toBe('Pollachi Town Practice');
  });

  it('rejects invalid GPS coordinates with 400', async () => {
    const res = await request(app)
      .post('/api/sessions/1/gps')
      .set('Authorization', `Bearer ${arjunToken}`)
      .send({ latitude: 999, longitude: 77.008 });

    expect(res.statusCode).toBe(400);
  });

  it('normalizes Ola Maps Directions response into GeoJSON LineString', () => {
    const normalized = normalizeRouteResponse({
      routes: [
        {
          overview_polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
          legs: [{ distance: 3200, duration: 480 }],
        },
      ],
    });

    expect(normalized.geometry.type).toBe('LineString');
    expect(normalized.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    expect(normalized.estimatedDistanceM).toBe(3200);
    expect(normalized.estimatedDurationS).toBe(480);
  });
});
