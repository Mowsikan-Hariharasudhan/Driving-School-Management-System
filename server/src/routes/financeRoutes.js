const router = require('express').Router();
const crypto = require('node:crypto');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles, canAccessLearner } = require('../middleware/auth');
const paymentService = require('../services/paymentService');

function getRazorpayCreds() {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    throw new ApiError(503, 'Razorpay keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server/.env.');
  }
  return { keyId, keySecret };
}

// Check Razorpay configuration status (never exposes secret)
router.get('/razorpay/status', authenticate, asyncHandler(async (_req, res) => {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  res.json({
    success: true,
    data: { configured: Boolean(keyId && keySecret), keyId: keyId || null },
  });
}));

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

// Create Razorpay Test Mode order for an invoice (supports partial or full payment)
router.post('/invoices/:id/razorpay/order', authenticate, asyncHandler(async (req, res) => {
  const { keyId, keySecret } = getRazorpayCreds();
  const { amount } = z.object({ amount: z.coerce.number().positive() }).parse(req.body);

  const invoice = await prisma.invoice.findUnique({
    where: { id: req.params.id },
    include: { learner: { include: { user: { select: { name: true, email: true, phone: true } } } } },
  });
  if (!invoice) throw new ApiError(404, 'Invoice not found.');
  if (!canAccessLearner(req.user, invoice.learnerId)) {
    throw new ApiError(403, 'Access denied. You cannot pay another learner’s invoice.');
  }

  const outstanding = Math.max(0, Number(invoice.totalAmount) - Number(invoice.paidAmount));
  if (amount > outstanding) {
    throw new ApiError(400, `Amount ₹${amount} exceeds outstanding balance ₹${outstanding}.`);
  }

  const amountPaise = Math.round(amount * 100);
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: `${invoice.invoiceNo}-${Date.now()}`.slice(0, 40),
      notes: { invoiceId: invoice.id, invoiceNo: invoice.invoiceNo },
    }),
  });

  const order = await rzpRes.json().catch(() => ({}));
  if (!rzpRes.ok || !order.id) {
    throw new ApiError(502, order?.error?.description || 'Failed to create Razorpay order.');
  }

  res.status(201).json({
    success: true,
    data: {
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      keyId,
      invoiceNo: invoice.invoiceNo,
      learnerName: invoice.learner.user.name,
      learnerEmail: invoice.learner.user.email,
      learnerPhone: invoice.learner.user.phone,
    },
  });
}));

// Verify Razorpay HMAC-SHA256 signature and record payment atomically
router.post('/invoices/:id/razorpay/verify', authenticate, asyncHandler(async (req, res) => {
  const { keySecret } = getRazorpayCreds();
  const body = z.object({
    razorpay_order_id: z.string().min(3),
    razorpay_payment_id: z.string().min(3),
    razorpay_signature: z.string().min(3),
    amount: z.coerce.number().positive(),
  }).parse(req.body);

  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) throw new ApiError(404, 'Invoice not found.');
  if (!canAccessLearner(req.user, invoice.learnerId)) {
    throw new ApiError(403, 'Access denied.');
  }

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${body.razorpay_order_id}|${body.razorpay_payment_id}`)
    .digest('hex');

  const sigValid =
    expected.length === body.razorpay_signature.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(body.razorpay_signature));

  if (!sigValid) {
    throw new ApiError(400, 'Invalid Razorpay payment signature.');
  }

  const result = await paymentService.recordPayment(invoice.id, {
    amount: body.amount,
    method: 'UPI',
    receiptRef: body.razorpay_payment_id,
    notes: `Razorpay Order ${body.razorpay_order_id}`,
  });

  res.status(201).json({ success: true, data: result });
}));

module.exports = router;
