const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { ApiError } = require('./errorHandler');
const { hasPermission } = require('../config/permissions');

/**
 * Verifies JWT bearer token and attaches fresh user profile (including
 * learnerProfile / instructorProfile / linkedLearners IDs) to req.user.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return next(new ApiError(401, 'Authentication required. Please sign in.'));
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return next(new ApiError(401, 'Invalid or expired session token.'));
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        subRole: true,
        isActive: true,
        learnerProfile: { select: { id: true, learnerCode: true } },
        instructorProfile: { select: { id: true, employeeCode: true, gender: true } },
        linkedLearners: { select: { id: true, learnerCode: true } },
      },
    });

    if (!user || !user.isActive) {
      return next(new ApiError(401, 'Account not found or deactivated.'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Enforces top-level 3-category RBAC (ADMIN | EMPLOYEE | USER).
 */
function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, `Access denied. Required role: ${allowedRoles.join(' or ')}`));
    }
    next();
  };
}

/**
 * Enforces fine-grained sub-role permissions (OWNER | INSTRUCTOR | STAFF | HR | LEARNER | PARENT).
 */
function requireSubRoles(...allowedSubRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    // ADMIN (OWNER) always has administrative access
    if (req.user.role === 'ADMIN') return next();
    if (!allowedSubRoles.includes(req.user.subRole)) {
      return next(new ApiError(403, `Access denied. Required sub-role: ${allowedSubRoles.join(' or ')}`));
    }
    next();
  };
}

/**
 * Checks whether the current user is allowed to access a specific learner's private records.
 * - ADMIN & EMPLOYEE (STAFF, HR, INSTRUCTOR): allowed
 * - USER/LEARNER: only their own learnerProfile
 * - USER/PARENT: only their linked child learnerProfile(s)
 */
function canAccessLearner(user, learnerId) {
  if (user.role === 'ADMIN' || user.role === 'EMPLOYEE') return true;
  if (user.subRole === 'LEARNER' && user.learnerProfile?.id === learnerId) return true;
  if (user.subRole === 'PARENT' && user.linkedLearners?.some((l) => l.id === learnerId)) return true;
  return false;
}

module.exports = { authenticate, requireRoles, requireSubRoles, canAccessLearner };
