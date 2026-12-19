const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const result = await db.query(
      `SELECT i.id, i.instructor_code, i.name, i.vehicle_category, i.is_available, i.is_seed,
              COUNT(ra.id) FILTER (WHERE ra.assignment_status IN ('assigned', 'in_progress'))::int AS assigned_routes_count
       FROM instructors i
       LEFT JOIN route_assignments ra ON ra.instructor_id = i.id
       GROUP BY i.id
       ORDER BY i.instructor_code ASC`
    );
    res.json({ instructors: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load instructors' });
  }
});

router.get('/available', authenticate, authorize('admin'), async (req, res) => {
  try {
    const { scheduledDate, startTime, endTime } = req.query;
    if (!scheduledDate || !startTime || !endTime) {
      return res.status(400).json({
        error: 'scheduledDate, startTime, and endTime query parameters are required',
      });
    }

    const result = await db.query(
      `SELECT i.id, i.instructor_code, i.name, i.vehicle_category, i.is_available,
              COUNT(ra_all.id) FILTER (WHERE ra_all.assignment_status IN ('assigned', 'in_progress'))::int AS assigned_routes_count,
              EXISTS (
                SELECT 1 FROM route_assignments ra
                WHERE ra.instructor_id = i.id
                  AND ra.scheduled_date = $1
                  AND ra.assignment_status IN ('assigned', 'in_progress')
                  AND ra.scheduled_start_time < $3::time
                  AND ra.scheduled_end_time > $2::time
              ) AS has_conflict
       FROM instructors i
       LEFT JOIN route_assignments ra_all ON ra_all.instructor_id = i.id
       GROUP BY i.id
       ORDER BY i.instructor_code ASC`,
      [scheduledDate, startTime, endTime]
    );

    const instructors = result.rows.map((row) => ({
      ...row,
      availableForSlot: Boolean(row.is_available) && !row.has_conflict,
    }));

    return res.json({ instructors });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to check instructor availability' });
  }
});

module.exports = router;
