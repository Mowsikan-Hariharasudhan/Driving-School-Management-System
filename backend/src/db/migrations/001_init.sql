CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('admin', 'instructor', 'learner')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS instructors (
  id SERIAL PRIMARY KEY,
  instructor_code VARCHAR(32) UNIQUE NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(120) NOT NULL,
  vehicle_category VARCHAR(80) NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_seed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS training_routes (
  id SERIAL PRIMARY KEY,
  route_name VARCHAR(160) UNIQUE NOT NULL,
  description TEXT,
  starting_location VARCHAR(200) NOT NULL,
  destination VARCHAR(200) NOT NULL,
  start_coords JSONB,
  end_coords JSONB,
  waypoints JSONB NOT NULL DEFAULT '[]'::jsonb,
  route_geometry JSONB,
  estimated_distance_m INTEGER,
  estimated_duration_s INTEGER,
  difficulty VARCHAR(32) NOT NULL CHECK (difficulty IN ('Beginner', 'Intermediate', 'Advanced')),
  vehicle_category VARCHAR(80) NOT NULL DEFAULT 'Four Wheeler',
  status VARCHAR(32) NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested', 'approved', 'assigned')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS route_assignments (
  id SERIAL PRIMARY KEY,
  route_id INTEGER NOT NULL REFERENCES training_routes(id) ON DELETE CASCADE,
  instructor_id INTEGER NOT NULL REFERENCES instructors(id) ON DELETE CASCADE,
  assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  learner_name VARCHAR(120) DEFAULT 'Assigned Learner',
  vehicle_registration VARCHAR(40) DEFAULT 'TN-41-DS-0001',
  scheduled_date DATE NOT NULL,
  scheduled_start_time TIME NOT NULL,
  scheduled_end_time TIME NOT NULL,
  assignment_status VARCHAR(32) NOT NULL DEFAULT 'assigned' CHECK (assignment_status IN ('assigned', 'in_progress', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_route_assignments_instructor_date
  ON route_assignments (instructor_id, scheduled_date, assignment_status);

CREATE INDEX IF NOT EXISTS idx_route_assignments_route
  ON route_assignments (route_id, assignment_status);

CREATE TABLE IF NOT EXISTS training_sessions (
  id SERIAL PRIMARY KEY,
  route_assignment_id INTEGER NOT NULL REFERENCES route_assignments(id) ON DELETE CASCADE,
  instructor_id INTEGER NOT NULL REFERENCES instructors(id) ON DELETE CASCADE,
  route_id INTEGER NOT NULL REFERENCES training_routes(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  end_time TIMESTAMPTZ,
  session_status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (session_status IN ('active', 'paused', 'completed', 'cancelled')),
  start_location JSONB,
  end_location JSONB,
  actual_distance_m INTEGER DEFAULT 0,
  actual_duration_s INTEGER DEFAULT 0,
  completion_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_training_sessions_instructor
  ON training_sessions (instructor_id, session_status);

CREATE TABLE IF NOT EXISTS gps_locations (
  id SERIAL PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES training_sessions(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy DOUBLE PRECISION,
  speed DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  altitude DOUBLE PRECISION,
  recorded_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gps_locations_session_time
  ON gps_locations (session_id, recorded_at);
