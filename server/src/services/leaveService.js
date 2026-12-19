const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');

/**
 * Trainer submits a leave request. Starts as PENDING.
 * Pending leave does NOT block bookings until approved by HR/Admin.
 */
async function submitLeaveRequest({ instructorId, startDate, endDate, reason }) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    throw new ApiError(400, 'Valid startDate and endDate (end >= start) are required.');
  }

  return prisma.leaveRequest.create({
    data: { instructorId, startDate: start, endDate: end, reason, status: 'PENDING' },
    include: { instructor: { include: { user: { select: { name: true } } } } },
  });
}

/**
 * HR or Admin approves or rejects a leave request.
 * On APPROVED: detects all already-scheduled affected lessons WITHOUT silently deleting them.
 */
async function reviewLeaveRequest({ leaveId, reviewerId, status, reviewNote }) {
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    throw new ApiError(400, 'Status must be APPROVED or REJECTED.');
  }

  const existing = await prisma.leaveRequest.findUnique({
    where: { id: leaveId },
    include: { instructor: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!existing) throw new ApiError(404, 'Leave request not found.');

  const updated = await prisma.leaveRequest.update({
    where: { id: leaveId },
    data: {
      status,
      reviewedById: reviewerId,
      reviewNote: reviewNote || null,
      reviewedAt: new Date(),
    },
    include: {
      instructor: { include: { user: { select: { name: true } } } },
      reviewedBy: { select: { name: true, subRole: true } },
    },
  });

  // Identify affected SCHEDULED lessons (never silently delete them!)
  let affectedLessons = [];
  if (status === 'APPROVED') {
    affectedLessons = await prisma.lesson.findMany({
      where: {
        instructorId: existing.instructorId,
        status: 'SCHEDULED',
        startTime: { lte: existing.endDate },
        endTime: { gte: existing.startDate },
      },
      include: {
        learner: { include: { user: { select: { name: true, phone: true } } } },
        vehicle: { select: { vehicleCode: true, name: true } },
      },
      orderBy: { startTime: 'asc' },
    });

    await prisma.notification.create({
      data: {
        userId: existing.instructor.user.id,
        channel: 'IN_APP',
        title: `Leave ${status}`,
        message: `Your leave (${existing.startDate.toDateString()} – ${existing.endDate.toDateString()}) was ${status}. ${affectedLessons.length} scheduled lesson(s) flagged for staff rescheduling.`,
      },
    });
  }

  return { leave: updated, affectedLessons };
}

module.exports = { submitLeaveRequest, reviewLeaveRequest };
