const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');
const { getConfig } = require('./bookingService');

/**
 * Computes eligibility (30-day wait) and expiry (6-month validity) for a learner's licence.
 */
function computeLicenceDates(llIssuedAt, waitDays = 30, validityMonths = 6) {
  if (!llIssuedAt) return { eligibleAt: null, expiresAt: null, isEligible: false, isExpired: false, daysToExpiry: null, daysUntilEligible: null };
  const issued = new Date(llIssuedAt);
  const eligibleAt = new Date(issued.getTime() + waitDays * 24 * 60 * 60 * 1000);
  const expiresAt = new Date(issued);
  expiresAt.setMonth(expiresAt.getMonth() + validityMonths);

  const now = new Date();
  const daysToExpiry = Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const daysUntilEligible = Math.ceil((eligibleAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  return {
    eligibleAt,
    expiresAt,
    isEligible: now >= eligibleAt && now <= expiresAt,
    isExpired: now > expiresAt,
    daysToExpiry,
    daysUntilEligible: Math.max(0, daysUntilEligible),
  };
}

/**
 * Books an RTO driving test ONLY if the learner meets the 30-day LL waiting period
 * and the LL has not expired (6-month rule).
 */
async function bookRtoTest(recordId, { rtoTestDate, rtoVehicleId }) {
  const config = await getConfig();
  const record = await prisma.licenceRecord.findUnique({ where: { id: recordId } });
  if (!record) throw new ApiError(404, 'Licence record not found.');

  if (!record.llIssuedAt) {
    throw new ApiError(400, 'Learner does not have an issued Learner’s Licence (LL) yet.');
  }

  const testDate = new Date(rtoTestDate);
  if (Number.isNaN(testDate.getTime())) {
    throw new ApiError(400, 'Invalid rtoTestDate.');
  }

  const { eligibleAt, expiresAt } = computeLicenceDates(
    record.llIssuedAt,
    config.llWaitDays,
    config.llValidityMonths
  );

  if (testDate < eligibleAt) {
    throw new ApiError(
      400,
      `Ineligible: Learner must wait ${config.llWaitDays} days after LL issuance. Earliest eligible test date is ${eligibleAt.toDateString()}.`
    );
  }
  if (testDate > expiresAt) {
    throw new ApiError(
      400,
      `Ineligible: Learner’s Licence expires on ${expiresAt.toDateString()} before the requested test date.`
    );
  }

  return prisma.licenceRecord.update({
    where: { id: recordId },
    data: {
      rtoTestDate: testDate,
      rtoVehicleId: rtoVehicleId || record.rtoVehicleId,
      testResult: 'SCHEDULED',
      stage: 'TEST_SCHEDULED',
      attemptNo: { increment: 1 },
    },
    include: {
      learner: { include: { user: { select: { name: true, phone: true } } } },
      rtoVehicle: true,
    },
  });
}

/**
 * Records RTO test result.
 * - PASS: requests review & offers next course.
 * - FAIL: moves to TEST_FAILED for extra lessons + retest scheduling.
 */
async function recordTestResult(recordId, { result, notes, nextCourseOffered }) {
  if (!['PASS', 'FAIL'].includes(result)) {
    throw new ApiError(400, 'Result must be PASS or FAIL.');
  }

  const record = await prisma.licenceRecord.findUnique({
    where: { id: recordId },
    include: { learner: { include: { user: { select: { id: true, name: true } } } } },
  });
  if (!record) throw new ApiError(404, 'Licence record not found.');

  const updated = await prisma.licenceRecord.update({
    where: { id: recordId },
    data: {
      testResult: result,
      stage: result === 'PASS' ? 'TEST_PASSED' : 'TEST_FAILED',
      reviewRequested: result === 'PASS',
      nextCourseOffered: result === 'PASS' ? nextCourseOffered || 'Car Refresher / Highway Confidence' : null,
      notes: notes || record.notes,
    },
    include: {
      learner: { include: { user: { select: { name: true } } } },
      rtoVehicle: true,
    },
  });

  await prisma.notification.create({
    data: {
      userId: record.learner.user.id,
      channel: 'WHATSAPP_SIMULATED',
      title: result === 'PASS' ? 'Congratulations! Driving Test Passed' : 'Retest Support Available',
      message:
        result === 'PASS'
          ? `Well done ${record.learner.user.name}! Please leave us a quick review. Next course offer: ${updated.nextCourseOffered}.`
          : `No worries ${record.learner.user.name}. Our staff will schedule extra practice lessons and your next RTO test date.`,
    },
  });

  return updated;
}

module.exports = { computeLicenceDates, bookRtoTest, recordTestResult };
