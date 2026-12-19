require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function addDays(base, days) {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

function setTodayHour(dayOffset, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d;
}

async function main() {
  console.log('Seeding FirstGear Driving School database...');

  // Clean existing records in safe FK order for idempotent re-seeding
  await prisma.notification.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.licenceRecord.deleteMany();
  await prisma.practiceTestAttempt.deleteMany();
  await prisma.skillProgress.deleteMany();
  await prisma.lesson.deleteMany();
  await prisma.trafficFine.deleteMany();
  await prisma.vehicleBreakdown.deleteMany();
  await prisma.vehicleServiceLog.deleteMany();
  await prisma.vehicleFuelLog.deleteMany();
  await prisma.leaveRequest.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.enquiry.deleteMany();
  await prisma.vehicle.deleteMany();
  await prisma.instructorProfile.deleteMany();
  await prisma.learnerProfile.deleteMany();
  await prisma.course.deleteMany();
  await prisma.user.deleteMany();
  await prisma.systemConfig.deleteMany();

  // 1. System Config (configurable assumptions kept explicit!)
  await prisma.systemConfig.create({
    data: {
      id: 'default',
      schoolName: 'FirstGear Driving School',
      city: 'Pune',
      operatingStartHour: 6,
      operatingEndHour: 20,
      gstRatePercent: 18,
      defaultGovtLicenceFee: 1500,
      extraLessonFee: 450,
      trialLessonFee: 300,
      defaultHourlyPayRate: 250,
      lateCancelHours: 3,
      llWaitDays: 30,
      llValidityMonths: 6,
    },
  });

  // 2. Four Official Courses from PDF
  const [twoWheeler, carLearner, carLicence, refresher] = await Promise.all([
    prisma.course.create({
      data: {
        code: 'CRS-2W',
        name: 'Two-Wheeler',
        description: '10 riding lessons of 30 minutes on a scooter and a road signs class.',
        vehicleType: 'SCOOTER',
        baseFee: 3500,
        govtFee: 0,
        totalLessons: 10,
        lessonDurationMin: 30,
        simulatorSessions: 0,
        includesTheory: true,
        includesPickup: false,
        includesLicence: false,
      },
    }),
    prisma.course.create({
      data: {
        code: 'CRS-CAR',
        name: 'Car Learner',
        description: '20 driving lessons of 45 minutes in a dual-control car, home pickup, theory classes and 4 simulator sessions.',
        vehicleType: 'CAR',
        baseFee: 7500,
        govtFee: 0,
        totalLessons: 20,
        lessonDurationMin: 45,
        simulatorSessions: 4,
        includesTheory: true,
        includesPickup: true,
        includesLicence: false,
      },
    }),
    prisma.course.create({
      data: {
        code: 'CRS-CAR-LIC',
        name: 'Car + Licence',
        description: 'Everything in Car Learner plus licence form assistance, RTO test booking, and school car on test day.',
        vehicleType: 'CAR',
        baseFee: 9000,
        govtFee: 1500, // Strictly separated govt licence fee (total displayed = ₹10,500)
        totalLessons: 20,
        lessonDurationMin: 45,
        simulatorSessions: 4,
        includesTheory: true,
        includesPickup: true,
        includesLicence: true,
      },
    }),
    prisma.course.create({
      data: {
        code: 'CRS-REF',
        name: 'Refresher',
        description: 'One-hour confidence-building lesson for existing licence holders.',
        vehicleType: 'CAR',
        baseFee: 700,
        govtFee: 0,
        totalLessons: 1,
        lessonDurationMin: 60,
        simulatorSessions: 0,
        includesTheory: false,
        includesPickup: true,
        includesLicence: false,
      },
    }),
  ]);

  // 3. Users (3 Top-level Categories: ADMIN, EMPLOYEE, USER)
  const [adminHash, staffHash, hrHash, teachHash, learnHash, parentHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Staff@123', 10),
    bcrypt.hash('Hr@123', 10),
    bcrypt.hash('Teach@123', 10),
    bcrypt.hash('Learn@123', 10),
    bcrypt.hash('Parent@123', 10),
  ]);

  const owner = await prisma.user.create({
    data: { name: 'Siddharth Deshmukh', email: 'owner@firstgear.in', phone: '9822000001', passwordHash: adminHash, role: 'ADMIN', subRole: 'OWNER' },
  });
  await prisma.user.create({
    data: { name: 'Neha Kulkarni', email: 'staff@firstgear.in', phone: '9822000002', passwordHash: staffHash, role: 'EMPLOYEE', subRole: 'STAFF' },
  });
  const hrUser = await prisma.user.create({
    data: { name: 'Kavita Joshi', email: 'hr@firstgear.in', phone: '9822000003', passwordHash: hrHash, role: 'EMPLOYEE', subRole: 'HR' },
  });

  // Instructors
  const insRajesh = await prisma.user.create({
    data: {
      name: 'Rajesh Sharma',
      email: 'rajesh@firstgear.in',
      phone: '9822000101',
      passwordHash: teachHash,
      role: 'EMPLOYEE',
      subRole: 'INSTRUCTOR',
      instructorProfile: {
        create: {
          employeeCode: 'INS-001',
          gender: 'MALE',
          shift: 'FULL_DAY',
          shiftStartHour: 6,
          shiftEndHour: 20,
          hourlyRate: 280,
          canTeachCar: true,
          canTeachScooter: false,
        },
      },
    },
    include: { instructorProfile: true },
  });

  const insAnanya = await prisma.user.create({
    data: {
      name: 'Ananya Patil',
      email: 'ananya@firstgear.in',
      phone: '9822000102',
      passwordHash: teachHash,
      role: 'EMPLOYEE',
      subRole: 'INSTRUCTOR',
      instructorProfile: {
        create: {
          employeeCode: 'INS-002',
          gender: 'FEMALE',
          shift: 'MORNING',
          shiftStartHour: 6,
          shiftEndHour: 14,
          hourlyRate: 300,
          canTeachCar: true,
          canTeachScooter: true,
        },
      },
    },
    include: { instructorProfile: true },
  });

  const insVikram = await prisma.user.create({
    data: {
      name: 'Vikram Gokhale',
      email: 'vikram@firstgear.in',
      phone: '9822000103',
      passwordHash: teachHash,
      role: 'EMPLOYEE',
      subRole: 'INSTRUCTOR',
      instructorProfile: {
        create: {
          employeeCode: 'INS-003',
          gender: 'MALE',
          shift: 'EVENING',
          shiftStartHour: 12,
          shiftEndHour: 20,
          hourlyRate: 260,
          canTeachCar: true,
          canTeachScooter: true,
        },
      },
    },
    include: { instructorProfile: true },
  });

  const insMeera = await prisma.user.create({
    data: {
      name: 'Meera Nair',
      email: 'meera@firstgear.in',
      phone: '9822000104',
      passwordHash: teachHash,
      role: 'EMPLOYEE',
      subRole: 'INSTRUCTOR',
      instructorProfile: {
        create: {
          employeeCode: 'INS-004',
          gender: 'FEMALE',
          shift: 'FULL_DAY',
          shiftStartHour: 6,
          shiftEndHour: 20,
          hourlyRate: 270,
          canTeachCar: false,
          canTeachScooter: true,
        },
      },
    },
    include: { instructorProfile: true },
  });

  // Parent user linked to Aarav
  const parentAarav = await prisma.user.create({
    data: { name: 'Suresh Menon', email: 'parent.aarav@gmail.com', phone: '9822000901', passwordHash: parentHash, role: 'USER', subRole: 'PARENT' },
  });

  // Learners
  const lrnAarav = await prisma.user.create({
    data: {
      name: 'Aarav Menon',
      email: 'aarav@learner.in',
      phone: '9822000201',
      passwordHash: learnHash,
      role: 'USER',
      subRole: 'LEARNER',
      learnerProfile: {
        create: {
          learnerCode: 'LRN/2026/0001',
          parentUserId: parentAarav.id,
          pickupAddress: 'Kothrud, Pune',
          prefersWomanInstructor: false,
          idProofRef: 'AADHAAR-XXXX-4521',
          addressProofRef: 'ELEC-BILL-8812',
          photoRef: 'PHOTO-0001.jpg',
          documentsVerified: true,
          enrollmentSigned: true,
          signedAt: addDays(new Date(), -38),
          testReadinessScore: 80,
        },
      },
    },
    include: { learnerProfile: true },
  });

  const lrnPriya = await prisma.user.create({
    data: {
      name: 'Priya Iyer',
      email: 'priya@learner.in',
      phone: '9822000202',
      passwordHash: learnHash,
      role: 'USER',
      subRole: 'LEARNER',
      learnerProfile: {
        create: {
          learnerCode: 'LRN/2026/0002',
          pickupAddress: 'Baner Road, Pune',
          prefersWomanInstructor: true,
          idProofRef: 'AADHAAR-XXXX-9102',
          addressProofRef: 'RENT-AGR-3310',
          photoRef: 'PHOTO-0002.jpg',
          documentsVerified: true,
          enrollmentSigned: true,
          signedAt: addDays(new Date(), -15),
          testReadinessScore: 65,
        },
      },
    },
    include: { learnerProfile: true },
  });

  const lrnRohan = await prisma.user.create({
    data: {
      name: 'Rohan Pawar',
      email: 'rohan@learner.in',
      phone: '9822000203',
      passwordHash: learnHash,
      role: 'USER',
      subRole: 'LEARNER',
      learnerProfile: {
        create: {
          learnerCode: 'LRN/2026/0003',
          pickupAddress: 'Viman Nagar, Pune',
          idProofRef: 'PAN-XXXX-3321',
          documentsVerified: true,
          enrollmentSigned: true,
          signedAt: addDays(new Date(), -52),
          testReadinessScore: 90,
        },
      },
    },
    include: { learnerProfile: true },
  });

  const lrnSneha = await prisma.user.create({
    data: {
      name: 'Sneha Kulkarni',
      email: 'sneha@learner.in',
      phone: '9822000204',
      passwordHash: learnHash,
      role: 'USER',
      subRole: 'LEARNER',
      learnerProfile: {
        create: {
          learnerCode: 'LRN/2026/0004',
          pickupAddress: 'Wakad, Pune',
          prefersWomanInstructor: true,
          hasExistingLicence: true,
          documentsVerified: true,
          enrollmentSigned: true,
          signedAt: addDays(new Date(), -5),
          testReadinessScore: 75,
        },
      },
    },
    include: { learnerProfile: true },
  });

  // 4. Fleet Vehicles (Dual-Control Cars & Scooters)
  const now = new Date();
  const [car1, car2, car7, car8, sc1, sc2] = await Promise.all([
    prisma.vehicle.create({
      data: {
        vehicleCode: 'CAR-01',
        registrationNo: 'MH-12-FG-1001',
        name: 'Maruti Swift Dual',
        type: 'CAR',
        isDualControl: true,
        status: 'AVAILABLE',
        insuranceExpiry: addDays(now, 140),
        pucExpiry: addDays(now, 80),
        nextServiceDate: addDays(now, 45),
        odometerKm: 24500,
      },
    }),
    prisma.vehicle.create({
      data: {
        vehicleCode: 'CAR-02',
        registrationNo: 'MH-12-FG-1002',
        name: 'Hyundai i20 Dual',
        type: 'CAR',
        isDualControl: true,
        status: 'AVAILABLE',
        insuranceExpiry: addDays(now, 95),
        pucExpiry: addDays(now, 60),
        nextServiceDate: addDays(now, 12),
        odometerKm: 31200,
      },
    }),
    prisma.vehicle.create({
      data: {
        vehicleCode: 'CAR-07',
        registrationNo: 'MH-12-FG-1007',
        name: 'Tata Altroz Dual',
        type: 'CAR',
        isDualControl: true,
        status: 'AVAILABLE',
        insuranceExpiry: addDays(now, 180),
        pucExpiry: addDays(now, 110),
        nextServiceDate: addDays(now, 5),
        odometerKm: 19800,
      },
    }),
    prisma.vehicle.create({
      data: {
        vehicleCode: 'CAR-08',
        registrationNo: 'MH-12-FG-1008',
        name: 'Maruti Baleno Dual',
        type: 'CAR',
        isDualControl: true,
        status: 'MAINTENANCE',
        insuranceExpiry: addDays(now, 210),
        pucExpiry: addDays(now, 140),
        nextServiceDate: addDays(now, -1),
        odometerKm: 41000,
      },
    }),
    prisma.vehicle.create({
      data: {
        vehicleCode: 'SC-01',
        registrationNo: 'MH-12-FG-2001',
        name: 'Honda Activa 6G',
        type: 'SCOOTER',
        isDualControl: false,
        status: 'AVAILABLE',
        insuranceExpiry: addDays(now, 6), // Expiring soon alert!
        pucExpiry: addDays(now, 40),
        nextServiceDate: addDays(now, 30),
        odometerKm: 11400,
      },
    }),
    prisma.vehicle.create({
      data: {
        vehicleCode: 'SC-02',
        registrationNo: 'MH-12-FG-2002',
        name: 'TVS Jupiter',
        type: 'SCOOTER',
        isDualControl: false,
        status: 'AVAILABLE',
        insuranceExpiry: addDays(now, 150),
        pucExpiry: addDays(now, 70),
        nextServiceDate: addDays(now, 22),
        odometerKm: 8200,
      },
    }),
  ]);

  // Fleet logs (Fuel, Service, Traffic Fine traced to Rajesh)
  await prisma.vehicleFuelLog.createMany({
    data: [
      { vehicleId: car1.id, litres: 32.5, amount: 3450, odometer: 24500 },
      { vehicleId: car2.id, litres: 28.0, amount: 2980, odometer: 31200 },
      { vehicleId: car7.id, litres: 30.0, amount: 3190, odometer: 19800 },
      { vehicleId: sc1.id, litres: 4.5, amount: 480, odometer: 11400 },
    ],
  });
  await prisma.vehicleServiceLog.createMany({
    data: [
      { vehicleId: car8.id, description: 'Clutch plate & brake pad replacement', cost: 8500 },
      { vehicleId: car1.id, description: 'Regular 20k km service', cost: 4200 },
    ],
  });
  await prisma.trafficFine.create({
    data: {
      vehicleId: car7.id,
      instructorId: insRajesh.instructorProfile.id,
      challanNo: 'MH12CH202600412',
      reason: 'Red light signal jump at JM Road',
      amount: 1000,
      occurredAt: setTodayHour(-2, 10, 15),
      status: 'UNPAID',
    },
  });

  // 5. Enrollments
  const [enrAarav, enrPriya, enrRohan, enrSneha] = await Promise.all([
    prisma.enrollment.create({
      data: {
        enrollmentCode: 'ENR/2026/0001',
        learnerId: lrnAarav.learnerProfile.id,
        courseId: carLicence.id,
        totalLessons: 20,
        remainingLessons: 8, // Lesson 12 of 20
        schoolFee: 9000,
        govtFee: 1500,
        status: 'ACTIVE',
      },
    }),
    prisma.enrollment.create({
      data: {
        enrollmentCode: 'ENR/2026/0002',
        learnerId: lrnPriya.learnerProfile.id,
        courseId: twoWheeler.id,
        totalLessons: 10,
        remainingLessons: 6,
        schoolFee: 3500,
        govtFee: 0,
        status: 'ACTIVE',
      },
    }),
    prisma.enrollment.create({
      data: {
        enrollmentCode: 'ENR/2026/0003',
        learnerId: lrnRohan.learnerProfile.id,
        courseId: carLearner.id,
        totalLessons: 20,
        remainingLessons: 2,
        schoolFee: 7500,
        govtFee: 0,
        status: 'ACTIVE',
      },
    }),
    prisma.enrollment.create({
      data: {
        enrollmentCode: 'ENR/2026/0004',
        learnerId: lrnSneha.learnerProfile.id,
        courseId: refresher.id,
        totalLessons: 1,
        remainingLessons: 1,
        schoolFee: 700,
        govtFee: 0,
        status: 'ACTIVE',
      },
    }),
  ]);

  // 6. Enquiries (Call, Walk-in, WhatsApp)
  await prisma.enquiry.createMany({
    data: [
      {
        referenceNo: 'ENQ/2026/0001',
        name: 'Aditi Sawant',
        phone: '9822111001',
        email: 'aditi@example.com',
        source: 'WHATSAPP',
        vehicleType: 'SCOOTER',
        courseId: twoWheeler.id,
        hasLearnerLicence: false,
        pickupAddress: 'Deccan Gymkhana, Pune',
        prefersWomanInstructor: true,
        status: 'NEW',
      },
      {
        referenceNo: 'ENQ/2026/0002',
        name: 'Karan Malhotra',
        phone: '9822111002',
        email: 'karan@example.com',
        source: 'CALL',
        vehicleType: 'CAR',
        courseId: carLicence.id,
        hasLearnerLicence: false,
        pickupAddress: 'Aundh, Pune',
        wantsTrialLesson: true,
        trialScheduledAt: setTodayHour(1, 7, 0),
        status: 'TRIAL_SCHEDULED',
        notes: 'Nervous beginner, requested trial lesson first.',
      },
      {
        referenceNo: 'ENQ/2026/0003',
        name: 'Aarav Menon',
        phone: '9822000201',
        source: 'WALK_IN',
        vehicleType: 'CAR',
        courseId: carLicence.id,
        status: 'CONVERTED',
        convertedLearnerId: lrnAarav.learnerProfile.id,
      },
    ],
  });

  // 7. Lessons (Completed + Today + Tomorrow)
  await prisma.lesson.createMany({
    data: [
      {
        lessonCode: 'LES/2026/0001',
        enrollmentId: enrAarav.id,
        learnerId: lrnAarav.learnerProfile.id,
        instructorId: insRajesh.instructorProfile.id,
        vehicleId: car7.id,
        startTime: setTodayHour(-2, 10, 0),
        endTime: setTodayHour(-2, 10, 45),
        durationMin: 45,
        type: 'REGULAR',
        status: 'COMPLETED',
        lessonConsumed: true,
        feedbackNote: 'Good steering control; hill start clutch bite needs more practice.',
        skillsPractised: ['Steering', 'Hill Start', 'Reverse Parking'],
      },
      {
        lessonCode: 'LES/2026/0002',
        enrollmentId: enrPriya.id,
        learnerId: lrnPriya.learnerProfile.id,
        instructorId: insAnanya.instructorProfile.id,
        vehicleId: sc1.id,
        startTime: setTodayHour(-1, 8, 0),
        endTime: setTodayHour(-1, 8, 30),
        durationMin: 30,
        type: 'REGULAR',
        status: 'COMPLETED',
        lessonConsumed: true,
        feedbackNote: 'Balanced figure-8 well.',
        skillsPractised: ['Balance', 'U-Turns'],
      },
      {
        lessonCode: 'LES/2026/0003',
        enrollmentId: enrAarav.id,
        learnerId: lrnAarav.learnerProfile.id,
        instructorId: insRajesh.instructorProfile.id,
        vehicleId: car7.id,
        startTime: setTodayHour(0, 7, 0),
        endTime: setTodayHour(0, 7, 45),
        durationMin: 45,
        type: 'REGULAR',
        status: 'SCHEDULED',
        pickupRequested: true,
      },
      {
        lessonCode: 'LES/2026/0004',
        enrollmentId: enrPriya.id,
        learnerId: lrnPriya.learnerProfile.id,
        instructorId: insMeera.instructorProfile.id,
        vehicleId: sc2.id,
        startTime: setTodayHour(0, 9, 0),
        endTime: setTodayHour(0, 9, 30),
        durationMin: 30,
        type: 'REGULAR',
        status: 'SCHEDULED',
      },
      {
        lessonCode: 'LES/2026/0005',
        enrollmentId: enrRohan.id,
        learnerId: lrnRohan.learnerProfile.id,
        instructorId: insVikram.instructorProfile.id,
        vehicleId: car1.id,
        startTime: setTodayHour(1, 16, 0),
        endTime: setTodayHour(1, 16, 45),
        durationMin: 45,
        type: 'REGULAR',
        status: 'SCHEDULED',
      },
      {
        lessonCode: 'LES/2026/0006',
        enrollmentId: enrSneha.id,
        learnerId: lrnSneha.learnerProfile.id,
        instructorId: insAnanya.instructorProfile.id,
        vehicleId: car2.id,
        startTime: setTodayHour(1, 11, 0),
        endTime: setTodayHour(1, 12, 0),
        durationMin: 60,
        type: 'REFRESHER',
        status: 'SCHEDULED',
        pickupRequested: true,
      },
    ],
  });

  // 8. Skill Progress & Practice Tests
  await prisma.skillProgress.createMany({
    data: [
      { learnerId: lrnAarav.learnerProfile.id, skillName: 'Steering Control', rating: 4, note: 'Smooth in city lanes', instructorId: insRajesh.instructorProfile.id },
      { learnerId: lrnAarav.learnerProfile.id, skillName: 'Reverse Parking', rating: 2, note: 'Needs mirror alignment practice', instructorId: insRajesh.instructorProfile.id },
      { learnerId: lrnAarav.learnerProfile.id, skillName: 'Hill Start', rating: 2, note: 'Occasional stall on steep incline', instructorId: insRajesh.instructorProfile.id },
      { learnerId: lrnAarav.learnerProfile.id, skillName: 'Traffic Signs & Signals', rating: 4, note: 'Ready for LL test', instructorId: insRajesh.instructorProfile.id },
      { learnerId: lrnPriya.learnerProfile.id, skillName: 'Scooter Balance', rating: 4, note: 'Confident at low speeds', instructorId: insAnanya.instructorProfile.id },
    ],
  });

  await prisma.practiceTestAttempt.createMany({
    data: [
      { learnerId: lrnAarav.learnerProfile.id, score: 8, totalQuestions: 10, passed: true },
      { learnerId: lrnPriya.learnerProfile.id, score: 6, totalQuestions: 10, passed: true },
      { learnerId: lrnRohan.learnerProfile.id, score: 9, totalQuestions: 10, passed: true },
    ],
  });

  // 9. Licence Records (30-day eligibility & 6-month expiry scenarios)
  await prisma.licenceRecord.createMany({
    data: [
      {
        learnerId: lrnAarav.learnerProfile.id,
        enrollmentId: enrAarav.id,
        llNumber: 'MH12/2026/LL00481',
        llIssuedAt: addDays(now, -36), // Eligible for RTO test (>30 days)!
        llExpiresAt: addDays(now, 144),
        stage: 'ELIGIBLE_FOR_TEST',
        rtoVehicleId: car7.id,
        testResult: 'NOT_BOOKED',
      },
      {
        learnerId: lrnPriya.learnerProfile.id,
        enrollmentId: enrPriya.id,
        llNumber: 'MH12/2026/LL00512',
        llIssuedAt: addDays(now, -12), // Still waiting (<30 days)!
        llExpiresAt: addDays(now, 168),
        stage: 'LL_ISSUED',
        testResult: 'NOT_BOOKED',
      },
      {
        learnerId: lrnRohan.learnerProfile.id,
        enrollmentId: enrRohan.id,
        llNumber: 'MH12/2026/LL00309',
        llIssuedAt: addDays(now, -50),
        llExpiresAt: addDays(now, 130),
        stage: 'TEST_PASSED',
        rtoTestDate: addDays(now, -3),
        rtoVehicleId: car1.id,
        testResult: 'PASS',
        attemptNo: 1,
        reviewRequested: true,
        nextCourseOffered: 'Car Refresher / Highway Confidence',
      },
    ],
  });

  // 10. Leave Requests (1 pending, 1 approved)
  await prisma.leaveRequest.createMany({
    data: [
      {
        instructorId: insRajesh.instructorProfile.id,
        startDate: setTodayHour(2, 6, 0),
        endDate: setTodayHour(2, 20, 0),
        reason: 'Family medical appointment',
        status: 'PENDING',
      },
      {
        instructorId: insVikram.instructorProfile.id,
        startDate: setTodayHour(5, 6, 0),
        endDate: setTodayHour(5, 20, 0),
        reason: 'Personal leave',
        status: 'APPROVED',
        reviewedById: hrUser.id,
        reviewNote: 'Approved; please coordinate shift coverage.',
        reviewedAt: new Date(),
      },
    ],
  });

  // 11. Invoices & Payments (Separate Govt Fees + GST + Partial Payments)
  const inv1 = await prisma.invoice.create({
    data: {
      invoiceNo: 'INV/2026/0001',
      learnerId: lrnAarav.learnerProfile.id,
      enrollmentId: enrAarav.id,
      description: 'Car + Licence Package (ENR/2026/0001)',
      schoolFee: 9000,
      gstRatePercent: 18,
      gstAmount: 1620,
      govtFee: 1500, // Shown apart from school's own revenue!
      totalAmount: 12120,
      paidAmount: 6000, // Partial payment!
      status: 'PARTIAL',
    },
  });
  await prisma.payment.create({
    data: {
      invoiceId: inv1.id,
      amount: 6000,
      method: 'UPI',
      receiptRef: 'UPI-2026-0001',
      notes: 'First installment on enrollment',
    },
  });

  const inv2 = await prisma.invoice.create({
    data: {
      invoiceNo: 'INV/2026/0002',
      learnerId: lrnPriya.learnerProfile.id,
      enrollmentId: enrPriya.id,
      description: 'Two-Wheeler Course (ENR/2026/0002)',
      schoolFee: 3500,
      gstRatePercent: 18,
      gstAmount: 630,
      govtFee: 0,
      totalAmount: 4130,
      paidAmount: 4130,
      status: 'PAID',
    },
  });
  await prisma.payment.create({
    data: {
      invoiceId: inv2.id,
      amount: 4130,
      method: 'CARD',
      receiptRef: 'CARD-2026-0002',
    },
  });

  const inv3 = await prisma.invoice.create({
    data: {
      invoiceNo: 'INV/2026/0003',
      learnerId: lrnRohan.learnerProfile.id,
      enrollmentId: enrRohan.id,
      description: 'Car Learner Course (ENR/2026/0003)',
      schoolFee: 7500,
      gstRatePercent: 18,
      gstAmount: 1350,
      govtFee: 0,
      totalAmount: 8850,
      paidAmount: 5000,
      status: 'PARTIAL',
    },
  });
  await prisma.payment.create({
    data: {
      invoiceId: inv3.id,
      amount: 5000,
      method: 'CASH',
      receiptRef: 'CASH-2026-0003',
    },
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: owner.id,
        channel: 'IN_APP',
        title: 'Insurance Expiring Soon',
        message: 'SC-01 (Honda Activa 6G) insurance expires in 6 days.',
      },
      {
        userId: lrnAarav.id,
        channel: 'WHATSAPP_SIMULATED',
        title: 'Lesson Reminder',
        message: 'Reminder: Car lesson LES/2026/0003 scheduled today at 7:00 AM with Rajesh Sharma.',
      },
    ],
  });

  console.log('✅ Seed completed successfully!');
  console.log('Demo Accounts:');
  console.log('  ADMIN (Owner):       owner@firstgear.in / Admin@123');
  console.log('  EMPLOYEE (Staff):    staff@firstgear.in / Staff@123');
  console.log('  EMPLOYEE (HR):       hr@firstgear.in    / Hr@123');
  console.log('  EMPLOYEE (Trainer):  rajesh@firstgear.in / Teach@123');
  console.log('  USER (Learner):      aarav@learner.in   / Learn@123');
  console.log('  USER (Parent):       parent.aarav@gmail.com / Parent@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
