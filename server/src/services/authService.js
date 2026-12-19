const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');

function signToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role, subRole: user.subRole },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );
}

async function login(email, password) {
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    include: {
      learnerProfile: { select: { id: true, learnerCode: true } },
      instructorProfile: { select: { id: true, employeeCode: true, gender: true, shift: true } },
    },
  });

  if (!user || !user.isActive) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  const { passwordHash, ...safeUser } = user;
  return { token, user: safeUser };
}

module.exports = { login, signToken };
