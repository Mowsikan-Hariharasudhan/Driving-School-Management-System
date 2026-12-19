const { Prisma } = require('@prisma/client');
const prisma = require('../config/prisma');
const { ApiError } = require('../middleware/errorHandler');
const { getConfig } = require('./bookingService');

function toDecimal(val) {
  return new Prisma.Decimal(val || 0);
}

/**
 * Creates a GST invoice keeping government licence fees strictly SEPARATE
 * from FirstGear's own taxable school revenue.
 */
async function createInvoice({ learnerId, enrollmentId, description, schoolFee, govtFee = 0, gstRatePercent }) {
  const config = await getConfig();
  const rate = gstRatePercent !== undefined ? toDecimal(gstRatePercent) : toDecimal(config.gstRatePercent);
  const school = toDecimal(schoolFee);
  const govt = toDecimal(govtFee);
  const gst = school.mul(rate).div(100).toDecimalPlaces(2);
  const total = school.add(gst).add(govt).toDecimalPlaces(2);

  const count = await prisma.invoice.count();
  const invoiceNo = `INV/${new Date().getFullYear()}/${String(count + 1).padStart(4, '0')}`;

  return prisma.invoice.create({
    data: {
      invoiceNo,
      learnerId,
      enrollmentId: enrollmentId || null,
      description,
      schoolFee: school,
      gstRatePercent: rate,
      gstAmount: gst,
      govtFee: govt,
      totalAmount: total,
      paidAmount: toDecimal(0),
      status: 'UNPAID',
    },
    include: {
      learner: { include: { user: { select: { name: true, phone: true } } } },
      payments: true,
    },
  });
}

/**
 * Records a partial or full payment atomically using Decimal arithmetic.
 * Unique receiptRef prevents duplicate payment entries.
 */
async function recordPayment(invoiceId, { amount, method, receiptRef, notes }) {
  const payAmount = toDecimal(amount);
  if (payAmount.lte(0)) {
    throw new ApiError(400, 'Payment amount must be greater than zero.');
  }

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new ApiError(404, 'Invoice not found.');

    const outstanding = toDecimal(invoice.totalAmount).sub(toDecimal(invoice.paidAmount));
    if (payAmount.gt(outstanding)) {
      throw new ApiError(400, `Payment ₹${payAmount.toFixed(2)} exceeds outstanding balance ₹${outstanding.toFixed(2)}.`);
    }

    const payment = await tx.payment.create({
      data: {
        invoiceId,
        amount: payAmount,
        method,
        receiptRef,
        notes: notes || null,
      },
    });

    const newPaid = toDecimal(invoice.paidAmount).add(payAmount).toDecimalPlaces(2);
    const total = toDecimal(invoice.totalAmount);
    const status = newPaid.gte(total) ? 'PAID' : 'PARTIAL';

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoiceId },
      data: { paidAmount: newPaid, status },
      include: { payments: true, learner: { include: { user: { select: { name: true } } } } },
    });

    return {
      payment,
      invoice: updatedInvoice,
      outstandingBalance: total.sub(newPaid).toDecimalPlaces(2).toNumber(),
    };
  });
}

module.exports = { createInvoice, recordPayment };
