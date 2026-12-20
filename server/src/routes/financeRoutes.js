const router = require('express').Router();
const crypto = require('node:crypto');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { authenticate, requireSubRoles, canAccessLearner } = require('../middleware/auth');
const paymentService = require('../services/paymentService');
const { processUpiCreditSms } = require('../services/upiSmsService');

function verifyWebhookSecret(provided) {
  const expected = process.env.CALL_WEBHOOK_SECRET || '';
  if (!expected) return { ok: false, status: 503, message: 'Webhook secret is not configured in server/.env.' };
  const a = Buffer.from(String(provided || ''), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, message: 'Invalid webhook secret.' };
  }
  return { ok: true };
}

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

// Check UPI SMS webhook configuration status (never exposes secret)
router.get('/upi-webhook-status', authenticate, requireSubRoles('STAFF', 'HR'), (_req, res) => {
  res.json({
    success: true,
    data: {
      configured: Boolean(process.env.CALL_WEBHOOK_SECRET),
      endpoint: '/api/finance/webhooks/upi-sms',
    },
  });
});

// Automatic UPI Payment SMS Sync Webhook (works with Android MacroDroid SMS Received trigger)
router.post('/webhooks/upi-sms', asyncHandler(async (req, res) => {
  const providedSecret =
    req.get('x-webhook-secret') ||
    req.get('x-call-secret') ||
    req.query.secret ||
    req.body?.secret;

  const check = verifyWebhookSecret(providedSecret);
  if (!check.ok) throw new ApiError(check.status, check.message);

  const sms = req.body?.sms ?? req.body?.message ?? req.body?.text ?? req.body?.body ?? req.query?.sms;
  const sender = req.body?.sender ?? req.body?.from ?? req.body?.number ?? 'Bank SMS';
  if (!sms || String(sms).trim().length < 5) {
    throw new ApiError(400, 'SMS message text is required.');
  }

  const outcome = await processUpiCreditSms({ sms: String(sms), sender: String(sender) });
  const httpCode = outcome.status === 'RECONCILED' ? 201 : 200;
  res.status(httpCode).json({ success: true, data: outcome });
}));

function getPeriodRange(period) {
  const now = new Date();
  if (period === 'week') {
    const start = new Date(now);
    const day = start.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    start.setDate(start.getDate() + diffToMonday);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    const fmt = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return { start, end, label: `${fmt(start)} – ${fmt(end)}` };
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const label = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    return { start, end, label };
  }
  return { start: null, end: null, label: 'All Time' };
}

function overlapDays(rangeStart, rangeEnd, leaveStart, leaveEnd) {
  const s = new Date(Math.max(leaveStart.getTime(), rangeStart ? rangeStart.getTime() : leaveStart.getTime()));
  const e = new Date(Math.min(leaveEnd.getTime(), rangeEnd ? rangeEnd.getTime() : leaveEnd.getTime()));
  if (e < s) return 0;
  const msPerDay = 86400000;
  return Math.floor((new Date(e.toDateString()) - new Date(s.toDateString())) / msPerDay) + 1;
}

// Payroll & Student Collections Hub summary (weekly / monthly / all)
router.get('/payroll-summary', authenticate, requireSubRoles('STAFF', 'HR', 'INSTRUCTOR'), asyncHandler(async (req, res) => {
  const period = ['week', 'month', 'all'].includes(req.query.period) ? req.query.period : 'week';
  const { start, end, label } = getPeriodRange(period);
  const isInstructorOnly = req.user.role !== 'ADMIN' && req.user.subRole === 'INSTRUCTOR';

  const instructorWhere = isInstructorOnly
    ? { id: req.user.instructorProfile?.id || '__none__' }
    : { isActive: true };

  const lessonDateWhere = start && end ? { startTime: { gte: start, lte: end } } : {};
  const leaveDateWhere = start && end ? { startDate: { lte: end }, endDate: { gte: start } } : {};
  const invoiceDateWhere = start && end ? { issuedAt: { gte: start, lte: end } } : {};

  const [instructors, lessons, leaves, invoices] = await Promise.all([
    prisma.instructorProfile.findMany({
      where: instructorWhere,
      include: { user: { select: { name: true, email: true } } },
      orderBy: { employeeCode: 'asc' },
    }),
    prisma.lesson.findMany({
      where: {
        ...lessonDateWhere,
        ...(isInstructorOnly ? { instructorId: req.user.instructorProfile?.id || '__none__' } : {}),
      },
      select: { instructorId: true, status: true, durationMin: true, attendanceStatus: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        status: 'APPROVED',
        ...leaveDateWhere,
        ...(isInstructorOnly ? { instructorId: req.user.instructorProfile?.id || '__none__' } : {}),
      },
      select: { instructorId: true, startDate: true, endDate: true },
    }),
    isInstructorOnly
      ? Promise.resolve([])
      : prisma.invoice.findMany({
          where: invoiceDateWhere,
          include: {
            learner: { include: { user: { select: { name: true } } } },
            payments: { select: { amount: true, method: true } },
          },
          orderBy: { issuedAt: 'desc' },
        }),
  ]);

  const trainers = instructors.map((ins) => {
    const insLessons = lessons.filter((l) => l.instructorId === ins.id);
    const sessionsScheduled = insLessons.filter((l) => l.status !== 'CANCELLED').length;
    const completedLessons = insLessons.filter((l) => l.status === 'COMPLETED');
    const sessionsCompleted = completedLessons.length;
    const verifiedCheckIns = insLessons.filter((l) => l.attendanceStatus === 'PRESENT').length;
    const sessionsCancelled = insLessons.filter((l) => l.status === 'CANCELLED').length;
    const totalMinutes = completedLessons.reduce((s, l) => s + Number(l.durationMin || 0), 0);
    const hoursWorked = Math.round((totalMinutes / 60) * 100) / 100;
    const hourlyRate = Number(ins.hourlyRate || 0);
    const computedSalary = Math.round(hoursWorked * hourlyRate);

    const insLeaves = leaves.filter((lv) => lv.instructorId === ins.id);
    const leaveDays = insLeaves.reduce((sum, lv) => sum + overlapDays(start, end, new Date(lv.startDate), new Date(lv.endDate)), 0);

    let status = 'NO_SESSIONS';
    if (sessionsCompleted > 0 || sessionsScheduled > 0) {
      status = 'ACTIVE';
    } else if (leaveDays > 0) {
      status = 'ON_LEAVE';
    }

    return {
      id: ins.id,
      employeeCode: ins.employeeCode,
      name: ins.user.name,
      hourlyRate,
      sessionsScheduled,
      sessionsCompleted,
      verifiedCheckIns,
      sessionsCancelled,
      leaveDays,
      hoursWorked,
      computedSalary,
      status,
    };
  });

  const trainersWithSessions = trainers.filter((t) => t.sessionsScheduled > 0).length;
  const trainersAttended = trainers.filter((t) => t.sessionsCompleted > 0).length;
  const totalCompletedSessions = trainers.reduce((s, t) => s + t.sessionsCompleted, 0);
  const totalVerifiedCheckIns = trainers.reduce((s, t) => s + t.verifiedCheckIns, 0);
  const totalHoursWorked = Math.round(trainers.reduce((s, t) => s + t.hoursWorked, 0) * 100) / 100;
  const totalPayroll = Math.round(trainers.reduce((s, t) => s + t.computedSalary, 0));

  let schoolRevenueCollected = 0;
  let gstCollected = 0;
  let govtFeesSeparate = 0;
  let totalCollected = 0;
  let studentOutstanding = 0;

  const studentCollections = invoices.map((inv) => {
    const schoolFee = Number(inv.schoolFee || 0);
    const gstAmount = Number(inv.gstAmount || 0);
    const govtFee = Number(inv.govtFee || 0);
    const totalAmount = Number(inv.totalAmount || 0);
    const paidAmount = Number(inv.paidAmount || 0);
    const balanceDue = Math.max(0, totalAmount - paidAmount);
    const methods = [...new Set((inv.payments || []).map((p) => p.method))];

    // Pro-rate collected amounts cleanly keeping Govt RTO fee separate
    const paidRatio = totalAmount > 0 ? Math.min(1, paidAmount / totalAmount) : 0;
    schoolRevenueCollected += Math.round(schoolFee * paidRatio);
    gstCollected += Math.round(gstAmount * paidRatio);
    govtFeesSeparate += Math.round(govtFee * paidRatio);
    totalCollected += paidAmount;
    studentOutstanding += balanceDue;

    return {
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      learnerName: inv.learner?.user?.name || 'Learner',
      courseName: inv.description,
      schoolFee,
      gstAmount,
      govtFee,
      totalAmount,
      paidAmount,
      balanceDue,
      methods,
      status: inv.status,
    };
  });

  res.json({
    success: true,
    data: {
      period,
      rangeLabel: label,
      isInstructorOnly,
      summary: {
        totalTrainers: trainers.length,
        trainersWithSessions,
        trainersAttended,
        totalCompletedSessions,
        totalVerifiedCheckIns,
        totalHoursWorked,
        totalPayroll,
        schoolRevenueCollected,
        gstCollected,
        govtFeesSeparate,
        totalCollected,
        studentOutstanding,
        netSchoolMargin: schoolRevenueCollected - totalPayroll,
      },
      trainers,
      studentCollections,
    },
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
