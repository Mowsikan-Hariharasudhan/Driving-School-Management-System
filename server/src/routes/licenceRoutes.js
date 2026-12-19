const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const { computeLicenceDates, bookRtoTest, recordTestResult } = require('../services/licenceService');
const { getConfig } = require('../services/bookingService');

router.get('/', authenticate, asyncHandler(async (req, res) => {
  const config = await getConfig();
  let where = {};
  if (req.user.subRole === 'LEARNER') {
    where = { learnerId: req.user.learnerProfile?.id || '__none__' };
  } else if (req.user.subRole === 'PARENT') {
    where = { learnerId: { in: req.user.linkedLearners?.map((l) => l.id) || [] } };
  }

  const records = await prisma.licenceRecord.findMany({
    where,
    include: {
      learner: { include: { user: { select: { name: true, phone: true } } } },
      enrollment: { include: { course: true } },
      rtoVehicle: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  const enriched = records.map((r) => ({
    ...r,
    computed: computeLicenceDates(r.llIssuedAt, config.llWaitDays, config.llValidityMonths),
  }));

  res.json({ success: true, data: enriched });
}));

// Issue Learner's Licence (LL) and auto-calculate 6-month expiry
router.post('/:id/issue-ll', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const { llNumber, llIssuedAt } = z.object({
    llNumber: z.string().min(3),
    llIssuedAt: z.string(),
  }).parse(req.body);

  const config = await getConfig();
  const { expiresAt, isEligible } = computeLicenceDates(llIssuedAt, config.llWaitDays, config.llValidityMonths);
  const updated = await prisma.licenceRecord.update({
    where: { id: req.params.id },
    data: {
      llNumber,
      llIssuedAt: new Date(llIssuedAt),
      llExpiresAt: expiresAt,
      stage: isEligible ? 'ELIGIBLE_FOR_TEST' : 'LL_ISSUED',
    },
  });
  res.json({ success: true, data: updated });
}));

// Book RTO test (strictly enforces 30-day wait & 6-month expiry!)
router.post('/:id/book-test', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const { rtoTestDate, rtoVehicleId } = z.object({
    rtoTestDate: z.string(),
    rtoVehicleId: z.string().optional(),
  }).parse(req.body);

  const updated = await bookRtoTest(req.params.id, { rtoTestDate, rtoVehicleId });
  res.json({ success: true, data: updated });
}));

// Record RTO test PASS / FAIL
router.post('/:id/result', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const { result, notes, nextCourseOffered } = z.object({
    result: z.enum(['PASS', 'FAIL']),
    notes: z.string().optional(),
    nextCourseOffered: z.string().optional(),
  }).parse(req.body);

  const updated = await recordTestResult(req.params.id, { result, notes, nextCourseOffered });
  res.json({ success: true, data: updated });
}));

module.exports = router;
