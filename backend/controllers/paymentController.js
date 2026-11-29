const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { runWithTransaction } = require('../config/db');
const mongoose = require('mongoose');
const { getKolkataDayRange } = require('../utils/kolkataTime');

/**
 * GET /api/payments/summary
 * Returns total outstanding credit, total collected today, and customer-wise breakdown.
 */
exports.getPaymentSummary = async (req, res, next) => {
  try {
    const { start: startOfDay, end: endOfDay } = getKolkataDayRange();

    const [customers, todayPayments] = await Promise.all([
      Customer.find({ owner: req.user.id }).sort({ createdAt: -1 }),
      Transaction.aggregate([
        {
          $match: {
            owner: new mongoose.Types.ObjectId(req.user.id),
            type: 'PAYMENT',
            transactionDate: { $gte: startOfDay, $lt: endOfDay },
          },
        },
        {
          $group: {
            _id: null,
            totalCollected: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    let totalOutstanding = 0;
    let totalCredit = 0;
    let totalAmountPaid = 0;

    const customerBreakdown = customers.map((c) => {
      const credit = c.totalCredit || 0;
      const paid = c.amountPaid || 0;
      const outstanding = Math.max(0, credit - paid);
      totalOutstanding += outstanding;
      totalCredit += credit;
      totalAmountPaid += paid;

      let status = 'paid';
      if (outstanding > 0 && paid === 0) status = 'pending';
      else if (outstanding > 0 && paid > 0) status = 'partial';

      return {
        _id: c._id,
        name: c.name,
        phone: c.phone,
        totalCredit: credit,
        amountPaid: paid,
        outstandingBalance: outstanding,
        status,
        createdAt: c.createdAt,
      };
    });

    const todayCollected =
      todayPayments.length > 0 ? todayPayments[0].totalCollected : 0;
    const todayPaymentCount =
      todayPayments.length > 0 ? todayPayments[0].count : 0;

    return res.status(200).json({
      success: true,
      data: {
        totalOutstanding,
        totalCredit,
        totalAmountPaid,
        todayCollected,
        todayPaymentCount,
        customers: customerBreakdown,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/payments/history
 * Returns all PAYMENT transactions, newest first, with customer info.
 */
exports.getPaymentHistory = async (req, res, next) => {
  try {
    const payments = await Transaction.find({ type: 'PAYMENT', owner: req.user.id })
      .populate('customer', 'name phone totalCredit amountPaid')
      .sort({ transactionDate: -1 });

    return res.status(200).json({
      success: true,
      count: payments.length,
      data: payments,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/payments/:customerId
 * Records a repayment — delegates to customer controller logic to keep DRY.
 * Validates amount, prevents overpayment, updates amountPaid, creates PAYMENT txn.
 */
exports.recordPayment = async (req, res, next) => {
  const rawIdempotencyKey = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
  const idempotencyKey = typeof rawIdempotencyKey === 'string' ? rawIdempotencyKey.trim() : '';
  try {
    const { customerId } = req.params;
    const { amount, description, originalTranscript, detectedInputLanguage } = req.body;

    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID format.',
      });
    }
    if (idempotencyKey.length > 128) return res.status(400).json({ success: false, message: 'Idempotency-Key must be 128 characters or fewer.' });
    if (idempotencyKey) {
      const existing = await Transaction.findOne({ owner: req.user.id, type: 'PAYMENT', idempotencyKey }).populate('customer', 'name phone totalCredit amountPaid');
      if (existing) return res.status(200).json({ success: true, message: 'Payment was already recorded.', data: { customer: existing.customer, paymentTransaction: existing } });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount must be a positive number.',
      });
    }
    if (detectedInputLanguage && !['en', 'te', 'hi'].includes(detectedInputLanguage)) return res.status(400).json({ success: false, message: 'Detected input language must be en, te, or hi.' });
    if (originalTranscript !== undefined && (typeof originalTranscript !== 'string' || originalTranscript.length > 1000)) return res.status(400).json({ success: false, message: 'Original transcript must be text of at most 1000 characters.' });

    const result = await runWithTransaction(async (session) => {
      const sessionOpt = session ? { session } : {};
      const customer = await Customer.findOne({ _id: customerId, owner: req.user.id }, null, sessionOpt);

      if (!customer) {
        const err = new Error('Customer not found.');
        err.statusCode = 404;
        throw err;
      }

      const outstanding = Math.max(
        0,
        (customer.totalCredit || 0) - (customer.amountPaid || 0)
      );

      if (numericAmount > outstanding) {
        const err = new Error(
          `Payment of ₹${numericAmount.toLocaleString('en-IN')} exceeds outstanding balance of ₹${outstanding.toLocaleString('en-IN')}.`
        );
        err.statusCode = 400;
        throw err;
      }

      const updatedCustomer = await Customer.findOneAndUpdate(
        {
          _id: customer._id,
          owner: req.user.id,
          $expr: {
            $gte: [
              { $subtract: ['$totalCredit', { $ifNull: ['$amountPaid', 0] }] },
              numericAmount,
            ],
          },
        },
        { $inc: { amountPaid: numericAmount } },
        { new: true, ...sessionOpt }
      );
      if (!updatedCustomer) {
        const err = new Error('Payment exceeds the current outstanding balance.');
        err.statusCode = 400;
        throw err;
      }

      const [paymentTxn] = await Transaction.create(
        [
          {
            type: 'PAYMENT',
            owner: req.user.id,
            amount: numericAmount,
            description:
              typeof description === 'string' && description.trim()
                ? description.trim()
                : `Udhaar repayment from ${customer.name}`,
            customer: customer._id,
            transactionDate: new Date(),
            ...(idempotencyKey ? { idempotencyKey } : {}),
            ...(typeof originalTranscript === 'string' && originalTranscript.trim() ? { originalTranscript: originalTranscript.trim() } : {}),
            ...(detectedInputLanguage ? { detectedInputLanguage } : {}),
          },
        ],
        sessionOpt
      );

      return { customer: updatedCustomer, paymentTransaction: paymentTxn };
    });

    return res.status(200).json({
      success: true,
      message: 'Payment recorded successfully.',
      data: result,
    });
  } catch (error) {
    if (error.code === 11000 && idempotencyKey) {
      try {
        const existing = await Transaction.findOne({ owner: req.user.id, type: 'PAYMENT', idempotencyKey }).populate('customer', 'name phone totalCredit amountPaid');
        if (existing) return res.status(200).json({ success: true, message: 'Payment was already recorded.', data: { customer: existing.customer, paymentTransaction: existing } });
      } catch (lookupError) { return next(lookupError); }
    }
    return next(error);
  }
};
