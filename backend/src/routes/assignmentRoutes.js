const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await db.query(
      `SELECT ra.*, tr.route_name, tr.starting_location, tr.destination,
              i.name AS instructor_name, i.instructor_code
       FROM route_assignments ra
       JOIN training_routes tr ON tr.id = ra.route_id
       JOIN instructors i ON i.id = ra.instructor_id
       ORDER BY ra.created_at DESC`
    );
    res.json({ assignments: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load route assignments' });
  }
});

router.post('/', authenticate, authorize('admin'), async (req, res) => {
  const {
    routeId,
    instructorId,
    scheduledDate,
    scheduledStartTime,
    scheduledEndTime,
    learnerName,
    vehicleRegistration,
  } = req.body || {};

  if (!routeId || !instructorId || !scheduledDate || !scheduledStartTime || !scheduledEndTime) {
    return res.status(400).json({
      error: 'routeId, instructorId, scheduledDate, scheduledStartTime, and scheduledEndTime are required',
    });
  }

  if (scheduledStartTime >= scheduledEndTime) {
    return res.status(400).json({ error: 'scheduledEndTime must be after scheduledStartTime' });
  }

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const routeRes = await client.query(
      'SELECT id, route_name, is_active FROM training_routes WHERE id = $1 FOR UPDATE',
      [routeId]
    );
    if (!routeRes.rows.length || !routeRes.rows[0].is_active) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Training route not found or inactive' });
    }

    const insRes = await client.query(
      'SELECT id, name, is_available FROM instructors WHERE id = $1 FOR UPDATE',
      [instructorId]
    );
    if (!insRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Instructor not found' });
    }
    if (!insRes.rows[0].is_available) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Instructor is currently unavailable' });
    }

    const dupRes = await client.query(
      `SELECT id FROM route_assignments
       WHERE route_id = $1 AND instructor_id = $2 AND scheduled_date = $3
         AND scheduled_start_time = $4 AND assignment_status IN ('assigned', 'in_progress')`,
      [routeId, instructorId, scheduledDate, scheduledStartTime]
    );
    if (dupRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Duplicate route allocation for this slot' });
    }

    const overlapRes = await client.query(
      `SELECT id FROM route_assignments
       WHERE instructor_id = $1
         AND scheduled_date = $2
         AND assignment_status IN ('assigned', 'in_progress')
         AND scheduled_start_time < $4::time
         AND scheduled_end_time > $3::time`,
      [instructorId, scheduledDate, scheduledStartTime, scheduledEndTime]
    );
    if (overlapRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Instructor has an overlapping assignment during this time slot',
      });
    }

    const insertRes = await client.query(
      `INSERT INTO route_assignments (
        route_id, instructor_id, assigned_by, learner_name, vehicle_registration,
        scheduled_date, scheduled_start_time, scheduled_end_time, assignment_status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'assigned')
      RETURNING *`,
      [
        routeId,
        instructorId,
        req.user.id,
        learnerName || 'Assigned Learner',
        vehicleRegistration || 'TN-41-DS-0001',
        scheduledDate,
        scheduledStartTime,
        scheduledEndTime,
      ]
    );

    await client.query(
      `UPDATE training_routes SET status = 'assigned', updated_at = NOW() WHERE id = $1`,
      [routeId]
    );

    await client.query('COMMIT');
    return res.status(201).json({ assignment: insertRes.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    return res.status(500).json({ error: 'Failed to allocate route' });
  } finally {
    client.release();
  }
});

module.exports = router;
