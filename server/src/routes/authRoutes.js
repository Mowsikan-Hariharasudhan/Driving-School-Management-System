const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate } = require('../middleware/auth');
const authService = require('../services/authService');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(6),
  pickupAddress: z.string().optional(),
  prefersWomanInstructor: z.boolean().optional(),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  phone: z.string().trim().min(8, 'Enter a valid phone number'),
  pickupAddress: z.string().trim().optional().nullable(),
  prefersWomanInstructor: z.boolean().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(4, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});

const PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  subRole: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  learnerProfile: {
    select: {
      id: true,
      learnerCode: true,
      pickupAddress: true,
      prefersWomanInstructor: true,
      documentsVerified: true,
      enrollmentSigned: true,
      hasExistingLicence: true,
      testReadinessScore: true,
      dob: true,
      age: true,
      gender: true,
      bloodGroup: true,
      guardianName: true,
      aadharNumber: true,
      classOfVehicles: true,
      educationalQualification: true,
      villageTown: true,
      district: true,
      state: true,
      pinCode: true,
      enrollments: {
        select: {
          id: true,
          enrollmentCode: true,
          totalLessons: true,
          remainingLessons: true,
          status: true,
          course: { select: { name: true, vehicleType: true, lessonDurationMin: true } },
        },
        orderBy: { enrolledAt: 'desc' },
      },
      licenceRecords: {
        select: { id: true, stage: true, llNumber: true, llExpiresAt: true, testResult: true },
        orderBy: { updatedAt: 'desc' },
        take: 1,
      },
    },
  },
  instructorProfile: {
    select: {
      id: true,
      employeeCode: true,
      gender: true,
      shift: true,
      shiftStartHour: true,
      shiftEndHour: true,
      hourlyRate: true,
      canTeachCar: true,
      canTeachScooter: true,
      isActive: true,
      _count: { select: { lessons: true, leaveRequests: true } },
    },
  },
  linkedLearners: {
    select: {
      id: true,
      learnerCode: true,
      testReadinessScore: true,
      user: { select: { name: true, phone: true } },
      enrollments: {
        select: { remainingLessons: true, totalLessons: true, course: { select: { name: true } } },
        take: 1,
      },
    },
  },
};

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const data = await authService.login(email, password);
  res.json({ success: true, ...data });
}));

router.post('/register', asyncHandler(async (req, res) => {
  const payload = registerSchema.parse(req.body);
  const data = await authService.registerLearner(payload);
  res.status(201).json({ success: true, ...data });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
}));

// Full profile for the signed-in user (all roles)
router.get('/profile', authenticate, asyncHandler(async (req, res) => {
  const profile = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: PROFILE_SELECT,
  });
  if (!profile) throw new ApiError(404, 'Profile not found.');

  // Mask Aadhar number (show only last 4 digits) for privacy
  if (profile.learnerProfile?.aadharNumber) {
    const raw = profile.learnerProfile.aadharNumber;
    profile.learnerProfile.aadharMasked = `XXXX-XXXX-${raw.slice(-4)}`;
    delete profile.learnerProfile.aadharNumber;
  }

  res.json({ success: true, data: profile });
}));

// Update own basic profile fields
router.put('/profile', authenticate, asyncHandler(async (req, res) => {
  const body = profileUpdateSchema.parse(req.body);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: req.user.id },
      data: { name: body.name, phone: body.phone },
    });

    if (req.user.learnerProfile?.id) {
      await tx.learnerProfile.update({
        where: { id: req.user.learnerProfile.id },
        data: {
          ...(body.pickupAddress !== undefined ? { pickupAddress: body.pickupAddress || null } : {}),
          ...(body.prefersWomanInstructor !== undefined
            ? { prefersWomanInstructor: Boolean(body.prefersWomanInstructor) }
            : {}),
        },
      });
    }

    return tx.user.findUnique({ where: { id: req.user.id }, select: PROFILE_SELECT });
  });

  if (updated?.learnerProfile?.aadharNumber) {
    updated.learnerProfile.aadharMasked = `XXXX-XXXX-${updated.learnerProfile.aadharNumber.slice(-4)}`;
    delete updated.learnerProfile.aadharNumber;
  }

  res.json({ success: true, data: updated, message: 'Profile updated successfully.' });
}));

// Change own password securely
router.post('/change-password', authenticate, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, passwordHash: true },
  });
  if (!user) throw new ApiError(404, 'User not found.');

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) throw new ApiError(400, 'Current password is incorrect.');

  const newHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newHash },
  });

  res.json({ success: true, message: 'Password changed successfully.' });
}));

module.exports = router;
