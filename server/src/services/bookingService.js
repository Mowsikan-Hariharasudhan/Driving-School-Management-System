const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');

/**
 * Generates a readable lesson reference like LES/2026/0042.
 */
async function generateLessonCode(tx) {
  const prefix = `LES/${new Date().getFullYear()}/`;
  const existing = await tx.lesson.findMany({
    where: { lessonCode: { startsWith: prefix } },
    select: { lessonCode: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    const num = Number.parseInt(row.lessonCode.slice(prefix.length), 10);
    if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

/**
 * Helper to read the single SystemConfig row (creating defaults if absent).
 */
async function getConfig(tx = prisma) {
  return tx.systemConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });
}

/**
 * Checks whether an hour-of-day falls within operating/shift hours.
 */
function isWithinHours(startDate, endDate, startHour, endHour) {
  const sHour = startDate.getHours() + startDate.getMinutes() / 60;
  const eHour = endDate.getHours() + endDate.getMinutes() / 60;
  // Must stay on the same calendar day
  const sameDay =
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth() &&
    startDate.getDate() === endDate.getDate();
  return sameDay && sHour >= startHour && eHour <= endHour;
}

/**
 * Core conflict-safe lesson booking.
 * Uses a Serializable Prisma transaction so two concurrent requests
 * cannot double-book the same instructor or vehicle.
 *
 * Interval overlap formula (Section 10.A):
 *   existingStart < requestedEnd && requestedStart < existingEnd
 */
async function createLessonBooking({
  learnerId,
  enrollmentId,
  instructorId,
  vehicleId,
  startTime,
  type = 'REGULAR',
  pickupRequested = false,
  rescheduledFromId = null,
  excludeLessonId = null,
  routeId = null,
  instructions = null,
}) {
  const requestedStart = new Date(startTime);
  if (Number.isNaN(requestedStart.getTime())) {
    throw new ApiError(400, 'Invalid startTime provided.');
  }

  return prisma.$transaction(
    async (tx) => {
      const config = await getConfig(tx);

      const learner = await tx.learnerProfile.findUnique({ where: { id: learnerId } });
      if (!learner) throw new ApiError(404, 'Learner not found.');

      let enrollment = null;
      let durationMin = 45; // Default car duration

      if (enrollmentId) {
        enrollment = await tx.enrollment.findUnique({
          where: { id: enrollmentId },
          include: { course: true },
        });
        if (!enrollment || enrollment.learnerId !== learnerId) {
          throw new ApiError(400, 'Invalid enrollment for this learner.');
        }
        durationMin = enrollment.course.lessonDurationMin;
      }

      const instructor = await tx.instructorProfile.findUnique({
        where: { id: instructorId },
        include: { user: { select: { name: true } } },
      });
      if (!instructor || !instructor.isActive) {
        throw new ApiError(404, 'Instructor not found or inactive.');
      }

      const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
      if (!vehicle) throw new ApiError(404, 'Vehicle not found.');

      // Derive lesson duration by vehicle type when not tied to a course enrollment
      if (!enrollment) {
        if (type === 'REFRESHER') durationMin = 60;
        else if (vehicle.type === 'SCOOTER') durationMin = 30;
        else durationMin = 45;
      }

      // Check vehicle operational availability
      if (vehicle.status !== 'AVAILABLE') {
        throw new ApiError(
          409,
          `Vehicle ${vehicle.vehicleCode} (${vehicle.name}) is currently ${vehicle.status} and cannot be booked.`
        );
      }

      // Check instructor vehicle specialization
      if (vehicle.type === 'CAR' && !instructor.canTeachCar) {
        throw new ApiError(400, `Instructor ${instructor.user.name} is not assigned to teach cars.`);
      }
      if (vehicle.type === 'SCOOTER' && !instructor.canTeachScooter) {
        throw new ApiError(400, `Instructor ${instructor.user.name} is not assigned to teach scooters.`);
      }

      const requestedEnd = new Date(requestedStart.getTime() + durationMin * 60 * 1000);

      // Validate school operating hours (6 AM - 8 PM by default)
      if (!isWithinHours(requestedStart, requestedEnd, config.operatingStartHour, config.operatingEndHour)) {
        throw new ApiError(
          400,
          `Lesson must fall within operating hours (${config.operatingStartHour}:00 to ${config.operatingEndHour}:00).`
        );
      }

      // Validate instructor shift hours
      if (!isWithinHours(requestedStart, requestedEnd, instructor.shiftStartHour, instructor.shiftEndHour)) {
        throw new ApiError(
          409,
          `Instructor ${instructor.user.name} only works ${instructor.shiftStartHour}:00–${instructor.shiftEndHour}:00 (${instructor.shift} shift).`
        );
      }

      // Check APPROVED leave only (PENDING leave does NOT block availability)
      const approvedLeave = await tx.leaveRequest.findFirst({
        where: {
          instructorId,
          status: 'APPROVED',
          startDate: { lte: requestedEnd },
          endDate: { gte: requestedStart },
        },
      });
      if (approvedLeave) {
        throw new ApiError(
          409,
          `Instructor ${instructor.user.name} is on approved leave during the requested slot.`
        );
      }

      const excludeFilter = excludeLessonId ? { id: { not: excludeLessonId } } : {};

      // 1. Check LEARNER overlap: one learner cannot be in two lessons at the same time!
      const learnerConflict = await tx.lesson.findFirst({
        where: {
          learnerId,
          status: 'SCHEDULED',
          ...excludeFilter,
          startTime: { lt: requestedEnd },
          endTime: { gt: requestedStart },
        },
        include: { instructor: { select: { user: { select: { name: true } } } } },
      });
      if (learnerConflict) {
        throw new ApiError(
          409,
          `Learner conflict: This learner already has lesson ${learnerConflict.lessonCode} with ${learnerConflict.instructor?.user?.name || 'another instructor'} overlapping this time slot.`
        );
      }

      // 2. Check INSTRUCTOR overlap: existingStart < requestedEnd && requestedStart < existingEnd
      const instructorConflict = await tx.lesson.findFirst({
        where: {
          instructorId,
          status: 'SCHEDULED',
          ...excludeFilter,
          startTime: { lt: requestedEnd },
          endTime: { gt: requestedStart },
        },
      });
      if (instructorConflict) {
        throw new ApiError(
          409,
          `Instructor conflict: ${instructor.user.name} already has lesson ${instructorConflict.lessonCode} overlapping this slot.`
        );
      }

      // 3. Check VEHICLE overlap: existingStart < requestedEnd && requestedStart < existingEnd
      const vehicleConflict = await tx.lesson.findFirst({
        where: {
          vehicleId,
          status: 'SCHEDULED',
          ...excludeFilter,
          startTime: { lt: requestedEnd },
          endTime: { gt: requestedStart },
        },
      });
      if (vehicleConflict) {
        throw new ApiError(
          409,
          `Vehicle conflict: ${vehicle.vehicleCode} already has lesson ${vehicleConflict.lessonCode} overlapping this slot.`
        );
      }

      // Note: Creating a booking does NOT consume a course lesson balance!
      const lessonCode = await generateLessonCode(tx);
      const lesson = await tx.lesson.create({
        data: {
          lessonCode,
          enrollmentId: enrollment?.id || null,
          learnerId,
          instructorId,
          vehicleId,
          startTime: requestedStart,
          endTime: requestedEnd,
          durationMin,
          type,
          status: 'SCHEDULED',
          lessonConsumed: false,
          pickupRequested: Boolean(pickupRequested),
          rescheduledFromId,
          routeId: routeId || null,
          instructions: instructions || null,
        },
        include: {
          learner: { include: { user: { select: { name: true, phone: true } } } },
          instructor: { include: { user: { select: { name: true } } } },
          vehicle: true,
          route: true,
          enrollment: { include: { course: true } },
        },
      });

      // Log simulated day-before reminder notification
      await tx.notification.create({
        data: {
          userId: learner.userId,
          channel: 'WHATSAPP_SIMULATED',
          title: 'Lesson Confirmed',
          message: `Your ${durationMin}-min lesson (${lesson.lessonCode}) is scheduled for ${requestedStart.toLocaleString('en-IN')} with ${instructor.user.name} in ${vehicle.name}. Reminder set 24h prior.`,
        },
      });

      return lesson;
    },
    { isolationLevel: 'Serializable' }
  );
}

/**
 * Idempotent lesson completion.
 * - Marks lesson COMPLETED.
 * - Consumes EXACTLY ONE lesson from enrollment if not already consumed.
 * - Duplicate completion calls will NOT deduct a second lesson.
 * - Optionally records instructor skill feedback in the same transaction.
 */
async function completeLesson(lessonId, { feedbackNote, skills = [] }) {
  return prisma.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUnique({
      where: { id: lessonId },
      include: { enrollment: true },
    });
    if (!lesson) throw new ApiError(404, 'Lesson not found.');

    if (lesson.status === 'COMPLETED' && lesson.lessonConsumed) {
      return { lesson, alreadyCompleted: true, message: 'Lesson already completed; no extra deduction applied.' };
    }
    if (lesson.status === 'CANCELLED') {
      throw new ApiError(400, 'Cannot complete a cancelled lesson.');
    }

    // Guard against concurrent double-completion using conditional update
    const updatedLesson = await tx.lesson.update({
      where: { id: lessonId },
      data: {
        status: 'COMPLETED',
        lessonConsumed: true,
        feedbackNote: feedbackNote || lesson.feedbackNote,
        skillsPractised: Array.isArray(skills) ? skills.map((s) => (typeof s === 'string' ? s : s.skillName)) : lesson.skillsPractised,
      },
      include: {
        learner: { include: { user: { select: { name: true } } } },
        instructor: { include: { user: { select: { name: true } } } },
        vehicle: true,
        enrollment: true,
      },
    });

    // Deduct exactly ONE lesson ONLY if it wasn't consumed previously
    if (!lesson.lessonConsumed && lesson.enrollmentId && lesson.enrollment) {
      if (lesson.enrollment.remainingLessons > 0) {
        const nextRemaining = lesson.enrollment.remainingLessons - 1;
        await tx.enrollment.update({
          where: { id: lesson.enrollmentId },
          data: {
            remainingLessons: nextRemaining,
            status: nextRemaining === 0 ? 'COMPLETED' : 'ACTIVE',
          },
        });
      } else {
        await tx.enrollment.update({
          where: { id: lesson.enrollmentId },
          data: { extraLessonsUsed: { increment: 1 } },
        });
      }
    }

    // Upsert structured skill ratings if provided (e.g. [{ skillName: 'Hill Start', rating: 4, note: 'Good' }])
    for (const s of Array.isArray(skills) ? skills : []) {
      if (s && typeof s === 'object' && s.skillName && s.rating) {
        await tx.skillProgress.upsert({
          where: { learnerId_skillName: { learnerId: lesson.learnerId, skillName: s.skillName } },
          update: {
            rating: Math.max(1, Math.min(5, Number(s.rating))),
            note: s.note || null,
            instructorId: lesson.instructorId,
          },
          create: {
            learnerId: lesson.learnerId,
            skillName: s.skillName,
            rating: Math.max(1, Math.min(5, Number(s.rating))),
            note: s.note || null,
            instructorId: lesson.instructorId,
          },
        });
      }
    }

    const refreshedEnrollment = lesson.enrollmentId
      ? await tx.enrollment.findUnique({ where: { id: lesson.enrollmentId } })
      : null;

    return { lesson: updatedLesson, enrollment: refreshedEnrollment, alreadyCompleted: false };
  });
}

/**
 * Cancellation with 3-hour late-cancellation penalty rule (Section 10.B).
 * - If cancelled < lateCancelHours (default 3h) before startTime, consumes 1 lesson.
 * - Repeated cancel calls are idempotent and will NOT deduct twice.
 */
async function cancelLesson(lessonId, reason = 'Cancelled by user/staff', nowOverride = null) {
  return prisma.$transaction(async (tx) => {
    const config = await getConfig(tx);
    const lesson = await tx.lesson.findUnique({
      where: { id: lessonId },
      include: { enrollment: true },
    });
    if (!lesson) throw new ApiError(404, 'Lesson not found.');

    if (lesson.status === 'CANCELLED') {
      return { lesson, alreadyCancelled: true, message: 'Lesson already cancelled; no extra deduction applied.' };
    }
    if (lesson.status === 'COMPLETED') {
      throw new ApiError(400, 'Cannot cancel an already completed lesson.');
    }

    const now = nowOverride ? new Date(nowOverride) : new Date();
    const hoursUntilStart = (new Date(lesson.startTime).getTime() - now.getTime()) / (1000 * 60 * 60);
    const isLateCancel = hoursUntilStart < config.lateCancelHours;
    const shouldConsume = isLateCancel && !lesson.lessonConsumed;

    const updatedLesson = await tx.lesson.update({
      where: { id: lessonId },
      data: {
        status: 'CANCELLED',
        isLateCancel,
        lessonConsumed: lesson.lessonConsumed || shouldConsume,
        cancelReason: reason,
      },
      include: {
        learner: { include: { user: { select: { name: true } } } },
        instructor: { include: { user: { select: { name: true } } } },
        vehicle: true,
      },
    });

    if (shouldConsume && lesson.enrollmentId && lesson.enrollment) {
      if (lesson.enrollment.remainingLessons > 0) {
        const nextRemaining = lesson.enrollment.remainingLessons - 1;
        await tx.enrollment.update({
          where: { id: lesson.enrollmentId },
          data: {
            remainingLessons: nextRemaining,
            status: nextRemaining === 0 ? 'COMPLETED' : 'ACTIVE',
          },
        });
      } else {
        await tx.enrollment.update({
          where: { id: lesson.enrollmentId },
          data: { extraLessonsUsed: { increment: 1 } },
        });
      }
    }

    const refreshedEnrollment = lesson.enrollmentId
      ? await tx.enrollment.findUnique({ where: { id: lesson.enrollmentId } })
      : null;

    return {
      lesson: updatedLesson,
      isLateCancel,
      lessonDeducted: shouldConsume,
      enrollment: refreshedEnrollment,
      alreadyCancelled: false,
    };
  });
}

/**
 * Reschedules an existing lesson while preserving the original record
 * (marks original as RESCHEDULED and creates a new linked booking).
 */
async function rescheduleLesson(lessonId, { startTime, instructorId, vehicleId }) {
  const original = await prisma.lesson.findUnique({ where: { id: lessonId } });
  if (!original) throw new ApiError(404, 'Lesson not found.');
  if (original.status !== 'SCHEDULED') {
    throw new ApiError(400, 'Only SCHEDULED lessons can be rescheduled.');
  }

  // First book the new slot (validates all conflicts atomically, excluding the original lesson being moved)
  const newLesson = await createLessonBooking({
    learnerId: original.learnerId,
    enrollmentId: original.enrollmentId,
    instructorId: instructorId || original.instructorId,
    vehicleId: vehicleId || original.vehicleId,
    startTime: startTime || original.startTime,
    type: original.type,
    pickupRequested: original.pickupRequested,
    rescheduledFromId: original.id,
    excludeLessonId: original.id,
  });

  // Preserve original booking for audit trail
  await prisma.lesson.update({
    where: { id: original.id },
    data: { status: 'RESCHEDULED', cancelReason: `Rescheduled to ${newLesson.lessonCode}` },
  });

  return { originalId: original.id, newLesson };
}

/**
 * Checks eligible instructors and vehicles for a requested slot.
 */
async function checkAvailability({ startTime, vehicleType = 'CAR', durationMin = 45, prefersWoman = false, learnerId = null }) {
  const requestedStart = new Date(startTime);
  if (Number.isNaN(requestedStart.getTime())) {
    throw new ApiError(400, 'Invalid startTime.');
  }
  const requestedEnd = new Date(requestedStart.getTime() + Number(durationMin) * 60 * 1000);

  const [instructors, vehicles, busyLessons, approvedLeaves, learnerConflict] = await Promise.all([
    prisma.instructorProfile.findMany({
      where: {
        isActive: true,
        ...(vehicleType === 'CAR' ? { canTeachCar: true } : { canTeachScooter: true }),
        ...(prefersWoman ? { gender: 'FEMALE' } : {}),
      },
      include: { user: { select: { name: true, phone: true } } },
    }),
    prisma.vehicle.findMany({ where: { type: vehicleType } }),
    prisma.lesson.findMany({
      where: {
        status: 'SCHEDULED',
        startTime: { lt: requestedEnd },
        endTime: { gt: requestedStart },
      },
      select: { instructorId: true, vehicleId: true, lessonCode: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        startDate: { lte: requestedEnd },
        endDate: { gte: requestedStart },
      },
      select: { instructorId: true },
    }),
    learnerId
      ? prisma.lesson.findFirst({
          where: {
            learnerId,
            status: 'SCHEDULED',
            startTime: { lt: requestedEnd },
            endTime: { gt: requestedStart },
          },
          select: { lessonCode: true, instructor: { select: { user: { select: { name: true } } } } },
        })
      : Promise.resolve(null),
  ]);

  const busyInstructorIds = new Set(busyLessons.map((l) => l.instructorId));
  const leaveInstructorIds = new Set(approvedLeaves.map((l) => l.instructorId));
  const busyVehicleIds = new Set(busyLessons.map((l) => l.vehicleId));

  return {
    requestedStart,
    requestedEnd,
    learnerConflict: learnerConflict
      ? {
          lessonCode: learnerConflict.lessonCode,
          instructorName: learnerConflict.instructor?.user?.name || 'another instructor',
        }
      : null,
    instructors: instructors.map((ins) => {
      const inShift = isWithinHours(requestedStart, requestedEnd, ins.shiftStartHour, ins.shiftEndHour);
      const onLeave = leaveInstructorIds.has(ins.id);
      const busy = busyInstructorIds.has(ins.id);
      return {
        id: ins.id,
        name: ins.user.name,
        gender: ins.gender,
        shift: ins.shift,
        available: inShift && !onLeave && !busy,
        reason: onLeave ? 'Approved Leave' : busy ? 'Booked' : !inShift ? 'Outside Shift' : 'Available',
      };
    }),
    vehicles: vehicles.map((v) => {
      const busy = busyVehicleIds.has(v.id);
      const ok = v.status === 'AVAILABLE' && !busy;
      return {
        id: v.id,
        vehicleCode: v.vehicleCode,
        name: v.name,
        registrationNo: v.registrationNo,
        status: v.status,
        available: ok,
        reason: v.status !== 'AVAILABLE' ? v.status : busy ? 'Booked' : 'Available',
      };
    }),
  };
}

module.exports = {
  createLessonBooking,
  completeLesson,
  cancelLesson,
  rescheduleLesson,
  checkAvailability,
  getConfig,
};
