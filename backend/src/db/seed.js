require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const olaMapsService = require('../services/olaMapsService');

const DEFAULT_ROUTES = [
  {
    routeName: 'Pollachi Town Practice',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Pollachi Railway Station, Tamil Nadu',
    difficulty: 'Beginner',
    vehicleCategory: 'Four Wheeler',
    description: 'Core town driving route between Pollachi Bus Stand and Railway Station.',
  },
  {
    routeName: 'Pollachi College Route',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Dr. Mahalingam College of Engineering and Technology, Pollachi',
    difficulty: 'Beginner',
    vehicleCategory: 'Two Wheeler',
    description: 'Suburban college road practice route.',
  },
  {
    routeName: 'Pollachi Residential Route',
    startingLocation: 'Pollachi Railway Station, Tamil Nadu',
    destination: 'Mahalingapuram, Pollachi, Tamil Nadu',
    difficulty: 'Beginner',
    vehicleCategory: 'Two Wheeler and Four Wheeler',
    description: 'Residential street navigation and speed control.',
  },
  {
    routeName: 'Pollachi Market Route',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Pollachi Market Area, Tamil Nadu',
    difficulty: 'Intermediate',
    vehicleCategory: 'Four Wheeler',
    description: 'Busy market traffic handling and lane discipline.',
  },
  {
    routeName: 'Pollachi Anaimalai Route',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Anaimalai, Tamil Nadu',
    difficulty: 'Intermediate',
    vehicleCategory: 'Four Wheeler',
    description: 'Highway and town transition driving.',
  },
  {
    routeName: 'Pollachi Sethumadai Route',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Sethumadai, Tamil Nadu',
    difficulty: 'Intermediate',
    vehicleCategory: 'Two Wheeler and Four Wheeler',
    description: 'Extended rural-highway driving practice.',
  },
  {
    routeName: 'Pollachi Aliyar Route',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Aliyar Dam, Tamil Nadu',
    difficulty: 'Intermediate',
    vehicleCategory: 'Four Wheeler',
    description: 'Curved approach roads and scenic highway practice.',
  },
  {
    routeName: 'Pollachi Topslip Route',
    startingLocation: 'Pollachi Bus Stand, Tamil Nadu',
    destination: 'Topslip, Tamil Nadu',
    difficulty: 'Advanced',
    vehicleCategory: 'Four Wheeler',
    description: 'Advanced ghat/hill driving and hairpin bend control.',
  },
];

const DEFAULT_INSTRUCTORS = [
  { code: 'INS001', name: 'Arjun Kumar', email: 'arjun.kumar@dsms.local', vehicleCategory: 'Two Wheeler' },
  { code: 'INS002', name: 'Praveen Raj', email: 'praveen.raj@dsms.local', vehicleCategory: 'Four Wheeler' },
  { code: 'INS003', name: 'Karthik S', email: 'karthik.s@dsms.local', vehicleCategory: 'Two Wheeler and Four Wheeler' },
  { code: 'INS004', name: 'Manoj Kumar', email: 'manoj.kumar@dsms.local', vehicleCategory: 'Four Wheeler' },
];

async function seed() {
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
  const instructorPassword = process.env.DEMO_INSTRUCTOR_PASSWORD;
  if (!adminPassword || !instructorPassword) {
    throw new Error('DEMO_ADMIN_PASSWORD and DEMO_INSTRUCTOR_PASSWORD must be configured');
  }
  const adminHash = await bcrypt.hash(adminPassword, 10);
  const instructorHash = await bcrypt.hash(instructorPassword, 10);

  const adminRes = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    ['DSMS Admin', 'admin@dsms.local', adminHash]
  );
  const adminId = adminRes.rows[0].id;

  for (const ins of DEFAULT_INSTRUCTORS) {
    const userRes = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'instructor')
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [ins.name, ins.email, instructorHash]
    );
    await pool.query(
      `INSERT INTO instructors (instructor_code, user_id, name, vehicle_category, is_available, is_seed)
       VALUES ($1, $2, $3, $4, TRUE, TRUE)
       ON CONFLICT (instructor_code) DO UPDATE
       SET name = EXCLUDED.name, vehicle_category = EXCLUDED.vehicle_category, user_id = EXCLUDED.user_id`,
      [ins.code, userRes.rows[0].id, ins.name, ins.vehicleCategory]
    );
  }

  for (const route of DEFAULT_ROUTES) {
    let startCoords = null;
    let endCoords = null;
    let routeGeometry = null;
    let estimatedDistanceM = null;
    let estimatedDurationS = null;

    if (process.env.OLA_MAPS_API_KEY && process.env.OLA_MAPS_API_KEY.trim()) {
      try {
        startCoords = await olaMapsService.geocodePlace(route.startingLocation);
        endCoords = await olaMapsService.geocodePlace(route.destination);
        const generated = await olaMapsService.generateRoute({
          origin: startCoords,
          destination: endCoords,
        });
        routeGeometry = generated.geometry;
        estimatedDistanceM = generated.estimatedDistanceM;
        estimatedDurationS = generated.estimatedDurationS;
      } catch (err) {
        console.warn(`Ola Maps resolution skipped for "${route.routeName}": ${err.message}`);
      }
    }

    await pool.query(
      `INSERT INTO training_routes (
        route_name, description, starting_location, destination,
        start_coords, end_coords, route_geometry,
        estimated_distance_m, estimated_duration_s,
        difficulty, vehicle_category, status, is_active, created_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'suggested',TRUE,$12)
      ON CONFLICT (route_name) DO NOTHING`,
      [
        route.routeName,
        route.description,
        route.startingLocation,
        route.destination,
        startCoords ? JSON.stringify(startCoords) : null,
        endCoords ? JSON.stringify(endCoords) : null,
        routeGeometry ? JSON.stringify(routeGeometry) : null,
        estimatedDistanceM,
        estimatedDurationS,
        route.difficulty,
        route.vehicleCategory,
        adminId,
      ]
    );
  }

  console.log('Seed completed: 1 admin, 4 instructors, 8 Pollachi routes.');
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seed, DEFAULT_ROUTES, DEFAULT_INSTRUCTORS };
