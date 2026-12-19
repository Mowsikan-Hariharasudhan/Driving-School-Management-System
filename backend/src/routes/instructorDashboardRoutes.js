  const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/my-routes', authenticate, authorize('instructor'), async (req, res) => {
  try {
    const insRes = await db.query(
      'SELECT id, instructor_code, name, vehicle_category FROM instructors WHERE user_id = $1',
      [req.user.id]
    );
    if (!insRes.rows.length) {
      return res.status(404).json({ error: 'Instructor profile not found for current user' });
    }
    const instructor = insRes.rows[0];

    const assignmentsRes = await db.query(
      `SELECT ra.id AS assignment_id, ra.scheduled_date, ra.scheduled_start_time,
              ra.scheduled_end_time, ra.assignment_status, ra.learner_name, ra.vehicle_registration,
              tr.id AS route_id, tr.route_name, tr.description, tr.starting_location, tr.destination,
              tr.start_coords, tr.end_coords, tr.waypoints, tr.route_geometry,
              tr.estimated_distance_m, tr.estimated_duration_s, tr.difficulty, tr.vehicle_category,
              ts.id AS session_id, ts.session_status, ts.start_time AS session_start_time,
              ts.end_time AS session_end_time
       FROM route_assignments ra
       JOIN training_routes tr ON tr.id = ra.route_id
       LEFT JOIN training_sessions ts ON ts.route_assignment_id = ra.id
       WHERE ra.instructor_id = $1
       ORDER BY ra.scheduled_date ASC, ra.scheduled_start_time ASC`,
      [instructor.id]
    );

    return res.json({
      instructor,
      assignments: assignmentsRes.rows,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load instructor routes' });
  }
});

module.exports = router;
