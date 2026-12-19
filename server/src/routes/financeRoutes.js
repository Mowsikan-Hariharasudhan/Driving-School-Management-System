const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const { asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles } = require('../middleware/auth');
const paymentService = require('../services/paymentService');

// List invoices (scoped strictly for LEARNER / PARENT)
router.get('/invoices', authenticate, asyncHandler(async (req, res) => {
  let where = {};
  if (req.user.subRole === 'LEARNER') {
    where = { learnerId: req.user.learnerProfile?.id || '__none__' };
  } else if (req.user.subRole === 'PARENT') {
    where = { learnerId: { in: req.user.linkedLearners?.map((l) => l.id) || [] } };
  }

  const invoices = await prisma.invoice.findMany({
    where,
    include: {
      learner: { include: { user: { select: { name: true, phone: true } } } },
      payments: { orderBy: { paidAt: 'desc' } },
    },
    orderBy: { issuedAt: 'desc' },
  });

  const enriched = invoices.map((inv) => ({
    ...inv,
    outstandingBalance: Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount)),
  }));

  res.json({ success: true, data: enriched });
}));

// Create invoice with GST split and separate govt licence fee
router.post('/invoices', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const schema = z.object({
    learnerId: z.string(),
    enrollmentId: z.string().optional(),
    description: z.string().min(3),
    schoolFee: z.coerce.number().positive(),
    govtFee: z.coerce.number().min(0).default(0),
    gstRatePercent: z.coerce.number().min(0).max(28).optional(),
  });
  const body = schema.parse(req.body);
  const invoice = await paymentService.createInvoice(body);
  res.status(201).json({ success: true, data: invoice });
}));

// Record partial or full payment (CASH / CARD / UPI, unique receiptRef)
router.post('/invoices/:id/payments', authenticate, requireSubRoles('STAFF'), asyncHandler(async (req, res) => {
  const schema = z.object({
    amount: z.coerce.number().positive(),
    method: z.enum(['CASH', 'CARD', 'UPI']),
    receiptRef: z.string().min(3),
    notes: z.string().optional(),
  });
  const body = schema.parse(req.body);
  const result = await paymentService.recordPayment(req.params.id, body);
  res.status(201).json({ success: true, data: result });
}));

module.exports = router;
