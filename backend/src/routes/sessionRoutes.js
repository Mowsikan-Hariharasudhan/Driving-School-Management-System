const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { validateCoordinates } = require('../services/olaMapsService');

const router = express.Router();

router.post('/start', authenticate, authorize('instructor'), async (req, res) => {
  try {
    const { routeAssignmentId, startLocation } = req.body || {};
    if (!routeAssignmentId) {
      return res.status(400).json({ error: 'routeAssignmentId is required' });
    }

    const insRes = await db.query('SELECT id FROM instructors WHERE user_id = $1', [req.user.id]);
    if (!insRes.rows.length) {
      return res.status(404).json({ error: 'Instructor profile not found' });
    }
    const instructorId = insRes.rows[0].id;

    const assignRes = await db.query(
      `SELECT id, route_id, instructor_id, assignment_status
       FROM route_assignments
       WHERE id = $1 AND instructor_id = $2`,
      [routeAssignmentId, instructorId]
    );
    if (!assignRes.rows.length) {
      return res.status(404).json({ error: 'Assigned route not found for this instructor' });
    }

    const assignment = assignRes.rows[0];
    if (assignment.assignment_status === 'completed') {
      return res.status(409).json({ error: 'This assignment is already completed' });
    }

    const activeCheck = await db.query(
      `SELECT id FROM training_sessions
       WHERE instructor_id = $1 AND session_status = 'active'`,
      [instructorId]
    );
    if (activeCheck.rows.length) {
      return res.status(409).json({ error: 'An active training session is already in progress' });
    }

    const sessionRes = await db.query(
      `INSERT INTO training_sessions (
        route_assignment_id, instructor_id, route_id, session_status, start_location
      ) VALUES ($1, $2, $3, 'active', $4)
      RETURNING *`,
      [
        assignment.id,
        instructorId,
        assignment.route_id,
        startLocation ? JSON.stringify(startLocation) : null,
      ]
    );

    await db.query(
      `UPDATE route_assignments SET assignment_status = 'in_progress' WHERE id = $1`,
      [assignment.id]
    );

    return res.status(201).json({ session: sessionRes.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to start training session' });
  }
});

router.post('/complete', authenticate, authorize('instructor'), async (req, res) => {
  try {
    const { sessionId, endLocation, completionNotes } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ error: 'sessionId is required' });
    }

    const insRes = await db.query('SELECT id FROM instructors WHERE user_id = $1', [req.user.id]);
    if (!insRes.rows.length) {
      return res.status(404).json({ error: 'Instructor profile not found' });
    }
    const instructorId = insRes.rows[0].id;

    const sessionRes = await db.query(
      `UPDATE training_sessions
       SET session_status = 'completed',
           end_time = NOW(),
           end_location = $1,
           completion_notes = $2,
           actual_duration_s = EXTRACT(EPOCH FROM (NOW() - start_time))::int
       WHERE id = $3 AND instructor_id = $4 AND session_status IN ('active', 'paused')
       RETURNING *`,
      [
        endLocation ? JSON.stringify(endLocation) : null,
        completionNotes || null,
        sessionId,
        instructorId,
      ]
    );

    if (!sessionRes.rows.length) {
      return res.status(404).json({ error: 'Active training session not found' });
    }

    const session = sessionRes.rows[0];
    await db.query(
      `UPDATE route_assignments SET assignment_status = 'completed' WHERE id = $1`,
      [session.route_assignment_id]
    );

    return res.json({ session });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to complete training session' });
  }
});

router.post('/:id/gps', authenticate, authorize('instructor'), async (req, res) => {
  try {
    const sessionId = Number(req.params.id);
    const { latitude, longitude, accuracy, speed, heading, altitude, timestamp } = req.body || {};
    validateCoordinates(latitude, longitude);

    const insRes = await db.query('SELECT id FROM instructors WHERE user_id = $1', [req.user.id]);
    if (!insRes.rows.length) {
      return res.status(404).json({ error: 'Instructor profile not found' });
    }

    const sessionRes = await db.query(
      `SELECT id FROM training_sessions
       WHERE id = $1 AND instructor_id = $2 AND session_status = 'active'`,
      [sessionId, insRes.rows[0].id]
    );
    if (!sessionRes.rows.length) {
      return res.status(403).json({ error: 'GPS tracking is only allowed during an active authorized session' });
    }

    const gpsRes = await db.query(
      `INSERT INTO gps_locations (
        session_id, latitude, longitude, accuracy, speed, heading, altitude, recorded_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        sessionId,
        Number(latitude),
        Number(longitude),
        accuracy ?? null,
        speed ?? null,
        heading ?? null,
        altitude ?? null,
        timestamp || new Date().toISOString(),
      ]
    );

    return res.status(201).json({ location: gpsRes.rows[0] });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Failed to record GPS location',
    });
  }
});

module.exports = router;
