const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');

/**
 * Reports a vehicle breakdown:
 * 1. Marks vehicle status = BREAKDOWN.
 * 2. Finds all upcoming SCHEDULED lessons using that vehicle.
 * 3. Creates a VehicleBreakdown record and alerts staff.
 */
async function reportBreakdown({ vehicleId, description }) {
  return prisma.$transaction(async (tx) => {
    const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new ApiError(404, 'Vehicle not found.');

    await tx.vehicle.update({
      where: { id: vehicleId },
      data: { status: 'BREAKDOWN' },
    });

    const affectedLessons = await tx.lesson.findMany({
      where: {
        vehicleId,
        status: 'SCHEDULED',
        startTime: { gte: new Date(Date.now() - 60 * 60 * 1000) },
      },
      include: {
        learner: { include: { user: { select: { id: true, name: true, phone: true } } } },
        instructor: { include: { user: { select: { name: true } } } },
      },
      orderBy: { startTime: 'asc' },
    });

    const breakdown = await tx.vehicleBreakdown.create({
      data: {
        vehicleId,
        description,
        affectedCount: affectedLessons.length,
      },
    });

    // Notify affected learners (simulated WhatsApp)
    for (const lesson of affectedLessons) {
      await tx.notification.create({
        data: {
          userId: lesson.learner.user.id,
          channel: 'WHATSAPP_SIMULATED',
          title: `Vehicle Update for ${lesson.lessonCode}`,
          message: `Vehicle ${vehicle.name} (${vehicle.vehicleCode}) reported a breakdown. Our team is reassigning your lesson to a replacement vehicle shortly.`,
        },
      });
    }

    return { breakdown, affectedLessons };
  });
}

/**
 * Reassigns an affected lesson to a replacement AVAILABLE vehicle.
 */
async function reassignLessonVehicle(lessonId, replacementVehicleId) {
  return prisma.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUnique({
      where: { id: lessonId },
      include: { learner: { include: { user: { select: { id: true } } } } },
    });
    if (!lesson) throw new ApiError(404, 'Lesson not found.');

    const replacement = await tx.vehicle.findUnique({ where: { id: replacementVehicleId } });
    if (!replacement || replacement.status !== 'AVAILABLE') {
      throw new ApiError(409, 'Replacement vehicle is not AVAILABLE.');
    }

    const conflict = await tx.lesson.findFirst({
      where: {
        vehicleId: replacementVehicleId,
        status: 'SCHEDULED',
        id: { not: lessonId },
        startTime: { lt: lesson.endTime },
        endTime: { gt: lesson.startTime },
      },
    });
    if (conflict) {
      throw new ApiError(409, `Replacement vehicle ${replacement.vehicleCode} already has a conflicting lesson.`);
    }

    const updated = await tx.lesson.update({
      where: { id: lessonId },
      data: { vehicleId: replacementVehicleId },
      include: { vehicle: true, learner: { include: { user: { select: { name: true } } } } },
    });

    await tx.notification.create({
      data: {
        userId: lesson.learner.user.id,
        channel: 'WHATSAPP_SIMULATED',
        title: `Replacement Vehicle Assigned`,
        message: `Your lesson ${lesson.lessonCode} has been moved to ${replacement.name} (${replacement.registrationNo}).`,
      },
    });

    return updated;
  });
}

/**
 * Logs a traffic fine and AUTOMATICALLY traces the instructor who was
 * driving that vehicle at the fine's timestamp.
 */
async function logTrafficFine({ vehicleId, challanNo, reason, amount, occurredAt }) {
  const fineTime = new Date(occurredAt);
  if (Number.isNaN(fineTime.getTime())) {
    throw new ApiError(400, 'Invalid occurredAt timestamp.');
  }

  // Find lesson using this vehicle overlapping the fine timestamp
  const matchingLesson = await prisma.lesson.findFirst({
    where: {
      vehicleId,
      startTime: { lte: fineTime },
      endTime: { gte: fineTime },
    },
    include: { instructor: { include: { user: { select: { name: true } } } } },
  });

  const fine = await prisma.trafficFine.create({
    data: {
      vehicleId,
      instructorId: matchingLesson?.instructorId || null,
      challanNo,
      reason,
      amount,
      occurredAt: fineTime,
    },
    include: {
      vehicle: true,
      instructor: { include: { user: { select: { name: true } } } },
    },
  });

  return { fine, tracedFromLesson: matchingLesson?.lessonCode || null };
}

module.exports = { reportBreakdown, reassignLessonVehicle, logTrafficFine };
