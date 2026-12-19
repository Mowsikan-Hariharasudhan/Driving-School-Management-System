const STORAGE_KEY = 'dsms_local_db_v2';

const INITIAL_DATA = {
  users: [
    { id: 1, name: 'DSMS Admin', email: 'admin@dsms.local', role: 'admin', instructor: null },
    {
      id: 2,
      name: 'Arjun Kumar',
      email: 'arjun.kumar@dsms.local',
      role: 'instructor',
      instructor: { id: 1, instructor_code: 'INS001', name: 'Arjun Kumar', vehicle_category: 'Two Wheeler', is_available: true },
    },
  ],
  instructors: [
    { id: 1, instructor_code: 'INS001', name: 'Arjun Kumar', vehicle_category: 'Two Wheeler', is_available: true },
    { id: 2, instructor_code: 'INS002', name: 'Praveen Raj', vehicle_category: 'Four Wheeler', is_available: true },
    { id: 3, instructor_code: 'INS003', name: 'Karthik S', vehicle_category: 'Two Wheeler and Four Wheeler', is_available: true },
    { id: 4, instructor_code: 'INS004', name: 'Manoj Kumar', vehicle_category: 'Four Wheeler', is_available: true },
  ],
  routes: [
    { id: 1, route_name: 'Pollachi Town Practice', starting_location: 'Pollachi Bus Stand', destination: 'Pollachi Railway Station', difficulty: 'Beginner', vehicle_category: 'Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 2, route_name: 'Pollachi College Route', starting_location: 'Pollachi Bus Stand', destination: 'Dr. Mahalingam College of Engineering and Technology', difficulty: 'Beginner', vehicle_category: 'Two Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 3, route_name: 'Pollachi Residential Route', starting_location: 'Pollachi Railway Station', destination: 'Mahalingapuram', difficulty: 'Beginner', vehicle_category: 'Two Wheeler and Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 4, route_name: 'Pollachi Market Route', starting_location: 'Pollachi Bus Stand', destination: 'Pollachi Market', difficulty: 'Intermediate', vehicle_category: 'Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 5, route_name: 'Pollachi Anaimalai Route', starting_location: 'Pollachi Bus Stand', destination: 'Anaimalai', difficulty: 'Intermediate', vehicle_category: 'Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 6, route_name: 'Pollachi Sethumadai Route', starting_location: 'Pollachi Bus Stand', destination: 'Sethumadai', difficulty: 'Intermediate', vehicle_category: 'Two Wheeler and Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 7, route_name: 'Pollachi Aliyar Route', starting_location: 'Pollachi Bus Stand', destination: 'Aliyar Dam', difficulty: 'Intermediate', vehicle_category: 'Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
    { id: 8, route_name: 'Pollachi Topslip Route', starting_location: 'Pollachi Bus Stand', destination: 'Topslip', difficulty: 'Advanced', vehicle_category: 'Four Wheeler', status: 'suggested', estimated_distance_m: null, estimated_duration_s: null, route_geometry: null, start_location_meta: null, end_location_meta: null },
  ],
  assignments: [],
  sessions: [],
  gpsLocations: [],
};

function readDb() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DATA));
    return structuredClone(INITIAL_DATA);
  }
  return JSON.parse(raw);
}

function writeDb(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export const localStore = {
  login(email, password) {
    const db = readDb();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!user || !password) throw new Error('Invalid credentials');
    return {
      token: `local-token-${user.id}`,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, instructor: user.instructor },
    };
  },

  getRoutes() {
    return readDb().routes;
  },

  updateRouteWithVerifiedGeometry(routeId, { startMeta, endMeta, geometry, distanceM, durationS }) {
    const db = readDb();
    let updatedRoute = null;
    db.routes = db.routes.map((r) => {
      if (r.id !== routeId) return r;
      updatedRoute = {
        ...r,
        starting_location: startMeta.formatted_address || startMeta.place_name,
        destination: endMeta.formatted_address || endMeta.place_name,
        start_location_meta: startMeta,
        end_location_meta: endMeta,
        route_geometry: geometry,
        estimated_distance_m: distanceM,
        estimated_duration_s: durationS,
      };
      return updatedRoute;
    });
    writeDb(db);
    return updatedRoute;
  },

  getInstructors() {
    const db = readDb();
    return db.instructors.map((ins) => ({
      ...ins,
      assigned_routes_count: db.assignments.filter(
        (a) => a.instructor_id === ins.id && ['assigned', 'in_progress'].includes(a.assignment_status)
      ).length,
    }));
  },

  getAvailableInstructors(scheduledDate, startTime, endTime) {
    const db = readDb();
    return db.instructors.map((ins) => {
      const hasConflict = db.assignments.some(
        (a) =>
          a.instructor_id === ins.id &&
          a.scheduled_date === scheduledDate &&
          ['assigned', 'in_progress'].includes(a.assignment_status) &&
          a.scheduled_start_time < endTime &&
          a.scheduled_end_time > startTime
      );
      return {
        ...ins,
        assigned_routes_count: db.assignments.filter(
          (a) => a.instructor_id === ins.id && ['assigned', 'in_progress'].includes(a.assignment_status)
        ).length,
        availableForSlot: ins.is_available && !hasConflict,
      };
    });
  },

  allocateRoute({ routeId, instructorId, scheduledDate, scheduledStartTime, scheduledEndTime, learnerName, vehicleRegistration }) {
    if (scheduledStartTime >= scheduledEndTime) {
      throw new Error('End time must be after start time');
    }
    const db = readDb();
    const dup = db.assignments.some(
      (a) =>
        a.route_id === routeId &&
        a.instructor_id === instructorId &&
        a.scheduled_date === scheduledDate &&
        a.scheduled_start_time === scheduledStartTime &&
        ['assigned', 'in_progress'].includes(a.assignment_status)
    );
    if (dup) throw new Error('Duplicate route allocation for this slot');

    const overlap = db.assignments.some(
      (a) =>
        a.instructor_id === instructorId &&
        a.scheduled_date === scheduledDate &&
        ['assigned', 'in_progress'].includes(a.assignment_status) &&
        a.scheduled_start_time < scheduledEndTime &&
        a.scheduled_end_time > scheduledStartTime
    );
    if (overlap) throw new Error('Instructor has an overlapping assignment during this time slot');

    const assignment = {
      id: Date.now(),
      route_id: routeId,
      instructor_id: instructorId,
      learner_name: learnerName || 'Assigned Learner',
      vehicle_registration: vehicleRegistration || 'TN-41-DS-0001',
      scheduled_date: scheduledDate,
      scheduled_start_time: scheduledStartTime,
      scheduled_end_time: scheduledEndTime,
      assignment_status: 'assigned',
    };
    db.assignments.push(assignment);
    db.routes = db.routes.map((r) => (r.id === routeId ? { ...r, status: 'assigned' } : r));
    writeDb(db);
    return assignment;
  },

  getMyRoutes(instructorId) {
    const db = readDb();
    const instructor = db.instructors.find((i) => i.id === instructorId);
    const assignments = db.assignments
      .filter((a) => a.instructor_id === instructorId)
      .map((a) => {
        const route = db.routes.find((r) => r.id === a.route_id) || {};
        const session = db.sessions.find((s) => s.route_assignment_id === a.id);
        return {
          ...route,
          assignment_id: a.id,
          scheduled_date: a.scheduled_date,
          scheduled_start_time: a.scheduled_start_time,
          scheduled_end_time: a.scheduled_end_time,
          assignment_status: a.assignment_status,
          learner_name: a.learner_name,
          vehicle_registration: a.vehicle_registration,
          session_id: session?.id || null,
          session_status: session?.session_status || null,
        };
      });
    return { instructor, assignments };
  },

  startTraining(routeAssignmentId, instructorId) {
    const db = readDb();
    const active = db.sessions.find((s) => s.instructor_id === instructorId && s.session_status === 'active');
    if (active) throw new Error('An active training session is already in progress');

    const session = {
      id: Date.now(),
      route_assignment_id: routeAssignmentId,
      instructor_id: instructorId,
      session_status: 'active',
      start_time: new Date().toISOString(),
    };
    db.sessions.push(session);
    db.assignments = db.assignments.map((a) =>
      a.id === routeAssignmentId ? { ...a, assignment_status: 'in_progress' } : a
    );
    writeDb(db);
    return session;
  },

  completeTraining(sessionId) {
    const db = readDb();
    const session = db.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error('Active training session not found');
    session.session_status = 'completed';
    session.end_time = new Date().toISOString();
    db.assignments = db.assignments.map((a) =>
      a.id === session.route_assignment_id ? { ...a, assignment_status: 'completed' } : a
    );
    writeDb(db);
    return session;
  },

  recordGps(sessionId, payload) {
    const db = readDb();
    db.gpsLocations.push({ id: Date.now(), session_id: sessionId, ...payload });
    writeDb(db);
  },
};
