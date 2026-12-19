const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { ApiError } = require('./errorHandler');

/**
 * Verifies JWT bearer token and attaches fresh user profile to req.user.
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
 * Enforces top-level RBAC (ADMIN | EMPLOYEE | LEARNER).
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
 * Enforces employee sub-role permissions (HR | OFFICE | INSTRUCTOR).
 */
function requireSubRoles(...allowedSubRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    if (req.user.role === 'ADMIN') return next();
    if (!allowedSubRoles.includes(req.user.subRole)) {
      return next(new ApiError(403, `Access denied. Required sub-role: ${allowedSubRoles.join(' or ')}`));
    }
    next();
  };
}

/**
 * Checks whether the current user is allowed to access a specific learner's records.
 */
function canAccessLearner(user, learnerId) {
  if (user.role === 'ADMIN' || user.role === 'EMPLOYEE') return true;
  if (user.role === 'LEARNER' && user.learnerProfile?.id === learnerId) return true;
  return false;
}

module.exports = { authenticate, requireRoles, requireSubRoles, canAccessLearner };
