const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Customer = require('../models/Customer');
const { runWithTransaction } = require('../config/db');
const { addCalendarDays, formatKolkataDate, getKolkataDayRange, isValidDateString, kolkataDayStart } = require('../utils/kolkataTime');

/** GET /api/transactions/sales-analytics?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD */
exports.getSalesAnalytics = async (req, res, next) => {
  try {
    const today = formatKolkataDate();
    const [year, month] = today.split('-');
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date());
    const daysSinceMonday = ({ Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 })[weekday];
    const weekStart = addCalendarDays(today, -daysSinceMonday);
    const monthStart = `${year}-${month}-01`;
    const startDate = req.query.startDate || monthStart;
    const endDate = req.query.endDate || today;
    if (!isValidDateString(startDate) || !isValidDateString(endDate) || startDate > endDate) {
      return res.status(400).json({ success: false, message: 'Provide a valid date range using YYYY-MM-DD, with startDate on or before endDate.' });
    }
    const rangeStart = kolkataDayStart(startDate);
    const rangeEnd = kolkataDayStart(addCalendarDays(endDate, 1));
    const yearEnd = kolkataDayStart(`${Number(year) + 1}-01-01`);
    const todayStart = kolkataDayStart(today);
    const todayEnd = kolkataDayStart(addCalendarDays(today, 1));
    const weekStartBoundary = kolkataDayStart(weekStart);
    const monthStartBoundary = kolkataDayStart(`${year}-${month}-01`);
    const [stats, daily, weekly, monthly] = await Promise.all([
      Transaction.aggregate([
        { $match: { owner: new mongoose.Types.ObjectId(req.user.id), type: { $in: ['SALE', 'CREDIT'] }, transactionDate: { $gte: rangeStart, $lt: rangeEnd } } },
        { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Transaction.aggregate([
        { $match: { owner: new mongoose.Types.ObjectId(req.user.id), type: 'SALE', transactionDate: { $gte: rangeStart, $lt: rangeEnd } } },
        { $group: { _id: { $dateToString: { date: '$transactionDate', format: '%Y-%m-%d', timezone: 'Asia/Kolkata' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Transaction.aggregate([
        { $match: { owner: new mongoose.Types.ObjectId(req.user.id), type: 'SALE', transactionDate: { $gte: weekStartBoundary, $lt: todayEnd } } },
        { $group: { _id: { $dateToString: { date: '$transactionDate', format: '%G-W%V', timezone: 'Asia/Kolkata' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Transaction.aggregate([
        { $match: { owner: new mongoose.Types.ObjectId(req.user.id), type: 'SALE', transactionDate: { $gte: kolkataDayStart(`${year}-01-01`), $lt: todayEnd } } },
        { $group: { _id: { $dateToString: { date: '$transactionDate', format: '%Y-%m', timezone: 'Asia/Kolkata' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const sale = stats.find((row) => row._id === 'SALE') || { total: 0, count: 0 };
    const credit = stats.find((row) => row._id === 'CREDIT') || { total: 0, count: 0 };
    const periodTotals = await Transaction.aggregate([
      { $match: { owner: new mongoose.Types.ObjectId(req.user.id), type: 'SALE', transactionDate: { $gte: kolkataDayStart(`${year}-01-01`), $lt: yearEnd } } },
      { $group: { _id: null, today: { $sum: { $cond: [{ $gte: ['$transactionDate', todayStart] }, '$amount', 0] } }, week: { $sum: { $cond: [{ $gte: ['$transactionDate', weekStartBoundary] }, '$amount', 0] } }, month: { $sum: { $cond: [{ $gte: ['$transactionDate', monthStartBoundary] }, '$amount', 0] } } } },
    ]);
    return res.json({ success: true, data: {
      range: { startDate, endDate, timezone: 'Asia/Kolkata' },
      totals: { sales: sale.total, saleCount: sale.count, averageSale: sale.count ? sale.total / sale.count : 0, credit: credit.total, creditCount: credit.count,
        today: periodTotals[0]?.today || 0, week: periodTotals[0]?.week || 0, month: periodTotals[0]?.month || 0 },
      daily: daily.map((row) => ({ date: row._id, sales: row.total, count: row.count })),
      weekly: weekly.map((row) => ({ week: row._id, sales: row.total, count: row.count })),
      monthly: monthly.map((row) => ({ month: row._id, sales: row.total, count: row.count })),
    } });
  } catch (error) { return next(error); }
};

/**
 * POST /api/transactions
 * Creates a new SALE or CREDIT transaction after explicit user confirmation.
 */
exports.createTransaction = async (req, res, next) => {
  const rawIdempotencyKey = req.get?.('Idempotency-Key') || req.headers?.['idempotency-key'];
  const idempotencyKey = typeof rawIdempotencyKey === 'string' ? rawIdempotencyKey.trim() : '';
  try {
    const {
      type,
      amount,
      description,
      customerId,
      customerName,
      customerPhone,
      transactionDate,
      confirmed,
      originalTranscript,
      detectedInputLanguage,
    } = req.body;

    if (confirmed !== true) {
      return res.status(400).json({
        success: false,
        message: 'User confirmation (confirmed: true) is required before saving a transaction.',
      });
    }

    if (idempotencyKey.length > 128) {
      return res.status(400).json({ success: false, message: 'Idempotency-Key must be 128 characters or fewer.' });
    }
    if (idempotencyKey) {
      const existing = await Transaction.findOne({ idempotencyKey, owner: req.user.id }).populate('customer', 'name phone totalCredit amountPaid');
      if (existing) return res.status(200).json({ success: true, message: 'Transaction was already recorded.', data: existing });
    }

    if (!type || !['SALE', 'CREDIT'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Valid transaction type (SALE or CREDIT) is required.',
      });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Transaction amount must be a positive number greater than 0.',
      });
    }

    if (!description || typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Transaction description is required.',
      });
    }

    if (detectedInputLanguage && !['en', 'te', 'hi'].includes(detectedInputLanguage)) {
      return res.status(400).json({ success: false, message: 'Detected input language must be en, te, or hi.' });
    }
    if (originalTranscript !== undefined && (typeof originalTranscript !== 'string' || originalTranscript.length > 1000)) {
      return res.status(400).json({ success: false, message: 'Original transcript must be text of at most 1000 characters.' });
    }

    if (customerId && !mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customerId format.',
      });
    }

    const createdTransaction = await runWithTransaction(async (session) => {
      const sessionOpt = session ? { session } : {};
      let customerDoc = null;

      if (customerId) {
        customerDoc = await Customer.findOne({ _id: customerId, owner: req.user.id }, null, sessionOpt);
        if (!customerDoc) {
          const notFoundErr = new Error('Customer not found.');
          notFoundErr.statusCode = 404;
          throw notFoundErr;
        }
      } else if (customerName && typeof customerName === 'string' && customerName.trim()) {
        const trimmedName = customerName.trim();
        customerDoc = await Customer.findOne(
          {
            owner: req.user.id,
            name: {
              $regex: new RegExp(`^${trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
            },
          },
          null,
          sessionOpt
        );

        if (!customerDoc) {
          const [createdCustomer] = await Customer.create(
            [
              {
                name: trimmedName,
                owner: req.user.id,
                phone: typeof customerPhone === 'string' ? customerPhone.trim() : '',
                totalCredit: 0,
                amountPaid: 0,
              },
            ],
            sessionOpt
          );
          customerDoc = createdCustomer;
        }
      }

      if (type === 'CREDIT' && customerDoc) {
        customerDoc.totalCredit += numericAmount;
        await customerDoc.save(sessionOpt);
      }

      const [transaction] = await Transaction.create(
        [
          {
            type,
            owner: req.user.id,
            amount: numericAmount,
            description: description.trim(),
            ...(originalTranscript ? { originalTranscript: originalTranscript.trim() } : {}),
            ...(detectedInputLanguage ? { detectedInputLanguage } : {}),
            customer: customerDoc ? customerDoc._id : null,
            transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        sessionOpt
      );

      return transaction;
    });

    const populatedTransaction = await Transaction.findOne({ _id: createdTransaction._id, owner: req.user.id }).populate(
      'customer',
      'name phone totalCredit amountPaid'
    );

    return res.status(201).json({
      success: true,
      message: `${type} transaction recorded successfully.`,
      data: populatedTransaction,
    });
  } catch (error) {
    if (error.code === 11000 && idempotencyKey) {
      try {
        const existing = await Transaction.findOne({ idempotencyKey, owner: req.user.id }).populate('customer', 'name phone totalCredit amountPaid');
        if (existing) return res.status(200).json({ success: true, message: 'Transaction was already recorded.', data: existing });
      } catch (lookupError) { return next(lookupError); }
    }
    return next(error);
  }
};

/**
 * GET /api/transactions
 * Retrieves all transactions, newest first.
 */
exports.getAllTransactions = async (req, res, next) => {
  try {
    const transactions = await Transaction.find({ owner: req.user.id })
      .populate('customer', 'name phone totalCredit amountPaid')
      .sort({ transactionDate: -1 });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      data: transactions,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/transactions/today
 * Retrieves transactions recorded today.
 */
exports.getTodayTransactions = async (req, res, next) => {
  try {
    const { start: startOfDay, end: endOfNextDay } = getKolkataDayRange();

    const transactions = await Transaction.find({
      owner: req.user.id, transactionDate: { $gte: startOfDay, $lt: endOfNextDay },
    })
      .populate('customer', 'name phone totalCredit amountPaid')
      .sort({ transactionDate: -1 });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      data: transactions,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/transactions/summary
 * Retrieves today's sales total, outstanding credit total, and counts.
 */
exports.getTransactionSummary = async (req, res, next) => {
  try {
    const { start: startOfDay, end: endOfNextDay } = getKolkataDayRange();

    const [todayStats, customerStats, totalCustomers] = await Promise.all([
      Transaction.aggregate([
        {
          $match: {
            owner: req.user.id, transactionDate: { $gte: startOfDay, $lt: endOfNextDay },
          },
        },
        {
          $group: {
            _id: '$type',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
      Customer.aggregate([
        { $match: { owner: new mongoose.Types.ObjectId(req.user.id) } },
        {
          $group: {
            _id: null,
            outstandingCredit: {
              $sum: {
                $max: [0, { $subtract: ['$totalCredit', { $ifNull: ['$amountPaid', 0] }] }],
              },
            },
          },
        },
      ]),
      Customer.countDocuments({ owner: req.user.id }),
    ]);

    let todaySales = 0;
    let todayCredit = 0;
    let todayTransactionCount = 0;

    for (const stat of todayStats) {
      if (stat._id === 'SALE') {
        todaySales = stat.totalAmount;
      } else if (stat._id === 'CREDIT') {
        todayCredit = stat.totalAmount;
      }
      if (stat._id === 'SALE') {
        todayTransactionCount += stat.count;
      }
    }

    const outstandingCredit =
      customerStats.length > 0 ? customerStats[0].outstandingCredit : 0;

    return res.status(200).json({
      success: true,
      data: {
        todaySales,
        todayCredit,
        outstandingCredit,
        todayTransactionCount,
        totalCustomers,
      },
    });
  } catch (error) {
    return next(error);
  }
};
