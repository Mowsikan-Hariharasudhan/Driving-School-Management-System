const ROLE_PERMISSIONS = {
  OWNER: ['*'],
  STAFF: [
    'learner.create',
    'learner.read',
    'learner.update',
    'learner.documents.verify',
    'lesson.create',
    'lesson.assign',
    'lesson.reschedule',
    'vehicle.read',
    'vehicle.allocate',
    'vehicle.maintenance.manage',
    'vehicle.complaint.resolve',
    'instructor.read',
    'instructor.assign',
    'route.create',
    'route.allocate',
    'gps.monitor',
    'finance.read',
    'payment.verify',
    'reports.view',
  ],
  HR: [
    'learner.read',
    'instructor.read',
    'attendance.manage',
    'leave.approve',
    'reports.view',
  ],
  INSTRUCTOR: [
    'lesson.start',
    'lesson.complete',
    'vehicle.read',
    'vehicle.complaint.create',
    'gps.view_assigned',
  ],
  LEARNER: ['lesson.create', 'finance.read'],
  PARENT: ['lesson.read', 'finance.read'],
};

function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.subRole === 'OWNER') return true;
  const perms = ROLE_PERMISSIONS[user.subRole] || [];
  return perms.includes('*') || perms.includes(permission);
}

module.exports = { ROLE_PERMISSIONS, hasPermission };
