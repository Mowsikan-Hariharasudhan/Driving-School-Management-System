const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireRoles } = require('../middleware/auth');

function computeAge(dob) {
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age;
}

// List all users (ADMIN, EMPLOYEE, LEARNER) with optional ?role= filter
router.get('/users', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const { role } = req.query;
  const where = role && ['ADMIN', 'EMPLOYEE', 'LEARNER'].includes(String(role))
    ? { role: String(role) }
    : {};

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      subRole: true,
      isActive: true,
      createdAt: true,
      instructorProfile: true,
      learnerProfile: {
        select: {
          id: true,
          learnerCode: true,
          classOfVehicles: true,
          district: true,
          state: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: users });
}));

// Create ADMIN or EMPLOYEE (HR | OFFICE | INSTRUCTOR) user
router.post('/users', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const optionalText = z.string().trim().optional().nullable().transform((v) => (v ? v : null));
  const schema = z.object({
    name: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Valid email is required'),
    phone: z.string().trim().min(8, 'Valid phone number is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    role: z.enum(['ADMIN', 'EMPLOYEE']),
    subRole: z.enum(['HR', 'OFFICE', 'INSTRUCTOR']).optional().nullable(),
    isActive: z.boolean().optional().default(true),
    // Optional InstructorProfile fields when subRole === 'INSTRUCTOR'
    employeeCode: optionalText,
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional().default('MALE'),
    shift: z.enum(['MORNING', 'EVENING', 'FULL_DAY']).optional().default('FULL_DAY'),
    shiftStartHour: z.coerce.number().int().min(0).max(23).optional().default(6),
    shiftEndHour: z.coerce.number().int().min(1).max(23).optional().default(20),
    hourlyRate: z.coerce.number().min(0).optional().default(250),
    canTeachCar: z.boolean().optional().default(true),
    canTeachScooter: z.boolean().optional().default(false),
  });

  const data = schema.parse(req.body);
  if (data.role === 'EMPLOYEE' && !data.subRole) {
    throw new ApiError(400, 'Employee sub-category (HR, OFFICE, or INSTRUCTOR) is required.');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const effectiveSubRole = data.role === 'EMPLOYEE' ? data.subRole : null;

  let employeeCode = data.employeeCode;
  if (effectiveSubRole === 'INSTRUCTOR' && !employeeCode) {
    const year = new Date().getFullYear();
    let seq = (await prisma.instructorProfile.count()) + 1;
    employeeCode = `INS/${year}/${String(seq).padStart(4, '0')}`;
    while (await prisma.instructorProfile.findUnique({ where: { employeeCode }, select: { id: true } })) {
      seq += 1;
      employeeCode = `INS/${year}/${String(seq).padStart(4, '0')}`;
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    return tx.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        phone: data.phone,
        passwordHash,
        role: data.role,
        subRole: effectiveSubRole,
        isActive: data.isActive,
        ...(effectiveSubRole === 'INSTRUCTOR'
          ? {
              instructorProfile: {
                create: {
                  employeeCode,
                  gender: data.gender,
                  shift: data.shift,
                  shiftStartHour: data.shiftStartHour,
                  shiftEndHour: data.shiftEndHour,
                  hourlyRate: data.hourlyRate,
                  canTeachCar: data.canTeachCar,
                  canTeachScooter: data.canTeachScooter,
                },
              },
            }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        subRole: true,
        isActive: true,
        createdAt: true,
        instructorProfile: true,
      },
    });
  });

  res.status(201).json({ success: true, data: created });
}));

const pinCache = new Map();

// Real-time Indian PIN Code lookup via India Post API (cached for fast responses)
router.get('/address/pincode/:pin', authenticate, asyncHandler(async (req, res) => {
  const pin = String(req.params.pin || '').trim();
  if (!/^\d{6}$/.test(pin)) {
    throw new ApiError(400, 'PIN code must be exactly 6 digits.');
  }

  if (pinCache.has(pin)) {
    return res.json({ success: true, data: pinCache.get(pin), cached: true });
  }

  const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new ApiError(502, 'Address lookup service is temporarily unavailable.');
  }

  const payload = await response.json();
  const entry = Array.isArray(payload) ? payload[0] : null;
  if (!entry || entry.Status !== 'Success' || !Array.isArray(entry.PostOffice) || entry.PostOffice.length === 0) {
    throw new ApiError(404, `No address details found for PIN code ${pin}.`);
  }

  const first = entry.PostOffice[0];
  const pickBlock = (po) => (po.Block && po.Block !== 'NA' ? po.Block : po.Division || '');
  const villages = [...new Set(entry.PostOffice.map((po) => po.Name).filter(Boolean))];
  const blocks = [...new Set(entry.PostOffice.map(pickBlock).filter(Boolean))];

  const data = {
    pinCode: pin,
    district: first.District || '',
    state: first.State || '',
    subDistTalukMandal: blocks[0] || '',
    blocks,
    villages,
    postOffices: entry.PostOffice.map((po) => ({
      name: po.Name,
      block: pickBlock(po),
      district: po.District,
      state: po.State,
    })),
  };

  pinCache.set(pin, data);
  res.json({ success: true, data });
}));

// Create Learner (maps directly to User + LearnerProfile in PostgreSQL schema)
router.post('/learners', authenticate, requireRoles('ADMIN', 'EMPLOYEE'), asyncHandler(async (req, res) => {
  const optionalText = z.string().trim().optional().nullable().transform((v) => (v ? v : null));
  const schema = z.object({
    firstName: z.string().trim().min(1, 'First name is required'),
    middleName: optionalText,
    lastName: z.string().trim().min(1, 'Last name is required'),
    dob: z.string().min(1, 'Date of birth is required'),
    age: z.coerce.number().int().min(1).max(120).optional(),
    guardianName: z.string().trim().min(1, 'Son / Wife / Daughter of is required'),
    mobileNumber: z.string().trim().regex(/^\d{10}$/, 'Mobile number must be 10 digits'),
    email: z.string().trim().email('Valid email is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    classOfVehicles: z.array(z.string().trim().min(1)).min(1, 'Select at least one Class of Vehicle (COV)'),
    aadharNumber: z.string().trim().regex(/^\d{12}$/, 'Aadhar Card number must be 12 digits'),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
    educationalQualification: z.string().trim().min(1, 'Educational qualification is required'),
    bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
    houseDoorFlatNo: z.string().trim().min(1, 'House/Door/Flat No is required'),
    streetLocalityPoliceStation: z.string().trim().min(1, 'Street/Locality/Police Station is required'),
    locationLandmark: optionalText,
    villageTown: z.string().trim().min(1, 'Village/Town is required'),
    subDistTalukMandal: z.string().trim().min(1, 'SubDist/Taluk/Mandal is required'),
    district: z.string().trim().min(1, 'District is required'),
    state: z.string().trim().min(1, 'State is required'),
    pinCode: z.string().trim().regex(/^\d{6}$/, 'Pin code must be 6 digits'),
    isActive: z.boolean().optional().default(true),
  });

  const data = schema.parse(req.body);

  const dobDate = new Date(data.dob);
  if (Number.isNaN(dobDate.getTime()) || dobDate > new Date()) {
    throw new ApiError(400, 'Please enter a valid Date of Birth.');
  }
  const age = data.age ?? computeAge(dobDate);
  const fullName = [data.firstName, data.middleName, data.lastName].filter(Boolean).join(' ');
  const passwordHash = await bcrypt.hash(data.password, 10);

  const year = new Date().getFullYear();
  let seq = (await prisma.learnerProfile.count()) + 1;
  let learnerCode = `LRN/${year}/${String(seq).padStart(4, '0')}`;
  while (await prisma.learnerProfile.findUnique({ where: { learnerCode }, select: { id: true } })) {
    seq += 1;
    learnerCode = `LRN/${year}/${String(seq).padStart(4, '0')}`;
  }

  const created = await prisma.$transaction(async (tx) => {
    return tx.user.create({
      data: {
        name: fullName,
        email: data.email.toLowerCase(),
        phone: data.mobileNumber,
        passwordHash,
        role: 'LEARNER',
        subRole: null,
        isActive: data.isActive,
        learnerProfile: {
          create: {
            learnerCode,
            firstName: data.firstName,
            middleName: data.middleName,
            lastName: data.lastName,
            dob: dobDate,
            age,
            guardianName: data.guardianName,
            mobileNumber: data.mobileNumber,
            classOfVehicles: data.classOfVehicles,
            aadharNumber: data.aadharNumber,
            gender: data.gender,
            educationalQualification: data.educationalQualification,
            bloodGroup: data.bloodGroup,
            houseDoorFlatNo: data.houseDoorFlatNo,
            streetLocalityPoliceStation: data.streetLocalityPoliceStation,
            locationLandmark: data.locationLandmark,
            villageTown: data.villageTown,
            subDistTalukMandal: data.subDistTalukMandal,
            district: data.district,
            state: data.state,
            pinCode: data.pinCode,
          },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        subRole: true,
        isActive: true,
        createdAt: true,
        learnerProfile: true,
      },
    });
  });

  res.status(201).json({ success: true, data: created });
}));

module.exports = router;
