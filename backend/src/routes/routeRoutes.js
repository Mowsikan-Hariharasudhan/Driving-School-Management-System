const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const olaMapsService = require('../services/olaMapsService');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, route_name, description, starting_location, destination,
              start_coords, end_coords, waypoints, route_geometry,
              estimated_distance_m, estimated_duration_s, difficulty,
              vehicle_category, status, is_active, created_at
       FROM training_routes
       WHERE is_active = TRUE
       ORDER BY id ASC`
    );
    res.json({ routes: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load training routes' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid route ID' });
    }
    const result = await db.query(
      `SELECT id, route_name, description, starting_location, destination,
              start_coords, end_coords, waypoints, route_geometry,
              estimated_distance_m, estimated_duration_s, difficulty,
              vehicle_category, status, is_active, created_at
       FROM training_routes
       WHERE id = $1`,
      [id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Route not found' });
    }
    return res.json({ route: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load route' });
  }
});

router.post('/:id/resolve', authenticate, authorize('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid route ID' });
    }

    const existing = await db.query(
      'SELECT id, starting_location, destination, start_coords, end_coords, waypoints FROM training_routes WHERE id = $1',
      [id]
    );
    if (!existing.rows.length) {
      return res.status(404).json({ error: 'Route not found' });
    }

    const route = existing.rows[0];
    const startCoords = route.start_coords || (await olaMapsService.geocodePlace(route.starting_location));
    const endCoords = route.end_coords || (await olaMapsService.geocodePlace(route.destination));
    const generated = await olaMapsService.generateRoute({
      origin: startCoords,
      destination: endCoords,
      waypoints: Array.isArray(route.waypoints) ? route.waypoints : [],
    });

    const updated = await db.query(
      `UPDATE training_routes
       SET start_coords = $1,
           end_coords = $2,
           route_geometry = $3,
           estimated_distance_m = $4,
           estimated_duration_s = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        JSON.stringify(startCoords),
        JSON.stringify(endCoords),
        JSON.stringify(generated.geometry),
        generated.estimatedDistanceM,
        generated.estimatedDurationS,
        id,
      ]
    );

    return res.json({ route: updated.rows[0] });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Failed to resolve route via Ola Maps',
    });
  }
});

module.exports = router;
