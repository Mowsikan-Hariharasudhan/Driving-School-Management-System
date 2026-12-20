const crypto = require('node:crypto');
const prisma = require('../config/prisma');
const { recordPayment } = require('./paymentService');

/**
 * Parses Indian bank / UPI credit SMS messages (HDFC, SBI, ICICI, Axis, GPay, PhonePe, Paytm).
 * Safely ignores debit messages, OTPs, and promotional spam.
 */
function parseUpiCreditSms(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { isCredit: false, reason: 'Empty SMS text.' };

  // Ignore OTP / debited-only / failed messages
  if (/\b(otp|one time password|verification code|debited|spent|declined|failed|reversed)\b/i.test(text) && !/\bcredited\b/i.test(text)) {
    return { isCredit: false, reason: 'Not a credit SMS (debit/OTP/failed ignored).' };
  }
  if (!/\b(credited|received|deposited|cr\.?\s*(?:rs|inr|₹)|upi\s*credit)\b/i.test(text)) {
    return { isCredit: false, reason: 'No credit keyword detected in SMS.' };
  }

  // Extract amount: Rs.3,500.00 / INR 3500 / ₹3,500
  const amtMatch = text.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
  if (!amtMatch) return { isCredit: false, reason: 'Could not extract payment amount from SMS.' };

  const amount = Number(amtMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { isCredit: false, reason: 'Parsed amount is invalid.' };
  }

  // Extract UTR / UPI Reference (typically 12 digits, or alphanumeric IMPS/UPI ref)
  const utrMatch =
    text.match(/(?:utr|upi\s*ref(?:\s*no)?|ref(?:\s*no)?|rrn|txn\s*id)[:.\s#/-]*([a-z0-9]{8,22})/i) ||
    text.match(/\b(\d{12})\b/);
  const utr = utrMatch
    ? `UPI-${utrMatch[1].toUpperCase()}`
    : `UPI-SMS-${crypto.createHash('sha256').update(text).digest('hex').slice(0, 12).toUpperCase()}`;

  // Optional invoice reference (e.g., INV/2026/0003)
  const invMatch = text.match(/INV\/\d{4}\/\d{3,6}/i);
  const invoiceNo = invMatch ? invMatch[0].toUpperCase() : null;

  // Optional 10-digit mobile number mentioned in SMS (never match a slice of a 12-digit UTR)
  const phoneMatch = text.match(/(?<!\d)(?:\+91[\s-]?)?([6-9]\d{9})(?!\d)/);
  const phone = phoneMatch ? phoneMatch[1] : null;

  return {
    isCredit: true,
    amount,
    utr,
    invoiceNo,
    phone,
  };
}

async function notifyFinanceStaff(title, message) {
  const staff = await prisma.user.findMany({
    where: {
      isActive: true,
      OR: [{ role: 'ADMIN' }, { role: 'EMPLOYEE', subRole: 'STAFF' }],
    },
    select: { id: true },
  });
  if (staff.length === 0) return;
  await prisma.notification.createMany({
    data: staff.map((u) => ({
      userId: u.id,
      channel: 'IN_APP',
      title,
      message,
    })),
  });
}

/**
 * Safely reconciles a parsed UPI credit SMS against open invoices.
 * Auto-credits ONLY on an unambiguous match (invoiceNo, unique phone, or unique exact balance).
 * Otherwise notifies office staff for manual confirmation (never credits the wrong learner!).
 */
async function processUpiCreditSms({ sms, sender }) {
  const parsed = parseUpiCreditSms(sms);
  if (!parsed.isCredit) {
    return { status: 'IGNORED', reason: parsed.reason };
  }

  // Duplicate UTR protection
  const duplicate = await prisma.payment.findFirst({
    where: { receiptRef: parsed.utr },
    include: { invoice: { select: { invoiceNo: true } } },
  });
  if (duplicate) {
    return {
      status: 'DUPLICATE',
      utr: parsed.utr,
      amount: parsed.amount,
      invoiceNo: duplicate.invoice?.invoiceNo || null,
    };
  }

  // Fetch open invoices with outstanding balance > 0
  const openInvoices = await prisma.invoice.findMany({
    where: { status: { in: ['UNPAID', 'PARTIAL'] } },
    include: { learner: { include: { user: { select: { name: true, phone: true } } } } },
    orderBy: { issuedAt: 'desc' },
  });

  const withBalance = openInvoices
    .map((inv) => ({
      ...inv,
      outstanding: Math.round((Number(inv.totalAmount) - Number(inv.paidAmount)) * 100) / 100,
    }))
    .filter((inv) => inv.outstanding > 0);

  let matched = null;
  let matchReason = null;

  // Priority 1: Exact invoice number mentioned in SMS
  if (parsed.invoiceNo) {
    matched = withBalance.find((inv) => inv.invoiceNo.toUpperCase() === parsed.invoiceNo) || null;
    if (matched) matchReason = 'INVOICE_NO';
  }

  // Priority 2: Unique open invoice matching learner phone
  if (!matched && parsed.phone) {
    const byPhone = withBalance.filter((inv) =>
      String(inv.learner?.user?.phone || '').replace(/\D/g, '').endsWith(parsed.phone)
    );
    if (byPhone.length === 1 && parsed.amount <= byPhone[0].outstanding) {
      matched = byPhone[0];
      matchReason = 'PHONE';
    }
  }

  // Priority 3: Unambiguous exact outstanding balance match
  if (!matched) {
    const exactAmt = withBalance.filter((inv) => Math.abs(inv.outstanding - parsed.amount) < 0.01);
    if (exactAmt.length === 1) {
      matched = exactAmt[0];
      matchReason = 'EXACT_BALANCE';
    }
  }

  if (matched && parsed.amount <= matched.outstanding) {
    const result = await recordPayment(matched.id, {
      amount: parsed.amount,
      method: 'UPI',
      receiptRef: parsed.utr,
      notes: `Auto-reconciled from UPI SMS (${sender || 'Bank SMS'}) · Match: ${matchReason}`,
    });

    await notifyFinanceStaff(
      'UPI Payment Auto-Reconciled',
      `₹${parsed.amount.toLocaleString('en-IN')} credited to ${matched.invoiceNo} (${matched.learner?.user?.name}) · Ref ${parsed.utr}`
    );

    return {
      status: 'RECONCILED',
      matchReason,
      utr: parsed.utr,
      amount: parsed.amount,
      invoiceNo: matched.invoiceNo,
      learnerName: matched.learner?.user?.name || 'Learner',
      outstandingBalance: result.outstandingBalance,
      invoiceStatus: result.invoice.status,
    };
  }

  // Ambiguous or unmatched — keep funds safe & alert staff to match manually
  const snippet = String(sms || '').slice(0, 140);
  await notifyFinanceStaff(
    'UPI SMS — Needs Staff Match',
    `Received ₹${parsed.amount.toLocaleString('en-IN')} (Ref: ${parsed.utr}). Could not uniquely match an open invoice. SMS: "${snippet}"`
  );

  return {
    status: 'NEEDS_MATCH',
    utr: parsed.utr,
    amount: parsed.amount,
    invoiceNo: parsed.invoiceNo,
    phone: parsed.phone,
  };
}

module.exports = { parseUpiCreditSms, processUpiCreditSms };
