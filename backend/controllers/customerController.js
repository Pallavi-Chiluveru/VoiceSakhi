const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { runWithTransaction } = require('../config/db');

/**
 * GET /api/customers
 * Retrieves all customers sorted by newest first.
 */
exports.getAllCustomers = async (req, res, next) => {
  try {
    const customers = await Customer.find({ owner: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      count: customers.length,
      data: customers,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/customers
 * Creates a new customer record.
 */
exports.createCustomer = async (req, res, next) => {
  try {
    const { name, phone, totalCredit, amountPaid } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Customer name is required.',
      });
    }

    const numericCredit = totalCredit !== undefined ? Number(totalCredit) : 0;
    if (!Number.isFinite(numericCredit) || numericCredit < 0) {
      return res.status(400).json({
        success: false,
        message: 'totalCredit must be 0 or a positive number.',
      });
    }

    const numericPaid = amountPaid !== undefined ? Number(amountPaid) : 0;
    if (!Number.isFinite(numericPaid) || numericPaid < 0 || numericPaid > numericCredit) {
      return res.status(400).json({
        success: false,
        message: 'amountPaid must be between 0 and totalCredit.',
      });
    }

    const customer = await Customer.create({
      name: name.trim(),
      phone: typeof phone === 'string' ? phone.trim() : '',
      totalCredit: numericCredit,
      amountPaid: numericPaid,
      owner: req.user.id,
    });

    return res.status(201).json({
      success: true,
      message: 'Customer created successfully.',
      data: customer,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/customers/:id
 * Retrieves a single customer by ID.
 */
exports.getCustomerById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID format.',
      });
    }

    const customer = await Customer.findOne({ _id: id, owner: req.user.id });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: customer,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/customers/:id/transactions
 * Retrieves all transactions associated with a specific customer.
 */
exports.getCustomerTransactions = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID format.',
      });
    }

    const customer = await Customer.findOne({ _id: id, owner: req.user.id });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found.',
      });
    }

    const transactions = await Transaction.find({ customer: id, owner: req.user.id }).sort({
      transactionDate: -1,
    });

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
 * POST /api/customers/:id/payment
 * Records a repayment from a customer and reduces their outstanding balance.
 */
exports.recordCustomerPayment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, description } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID format.',
      });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Payment amount must be a positive number greater than 0.',
      });
    }

    const result = await runWithTransaction(async (session) => {
      const sessionOpt = session ? { session } : {};
      const customer = await Customer.findOne({ _id: id, owner: req.user.id }, null, sessionOpt);

      if (!customer) {
        const notFoundErr = new Error('Customer not found.');
        notFoundErr.statusCode = 404;
        throw notFoundErr;
      }

      const outstandingBalance = Math.max(
        0,
        (customer.totalCredit || 0) - (customer.amountPaid || 0)
      );

      if (numericAmount > outstandingBalance) {
        const overpayErr = new Error(
          `Payment of ₹${numericAmount.toLocaleString('en-IN')} exceeds outstanding balance of ₹${outstandingBalance.toLocaleString('en-IN')}.`
        );
        overpayErr.statusCode = 400;
        throw overpayErr;
      }

      customer.amountPaid = (customer.amountPaid || 0) + numericAmount;
      await customer.save(sessionOpt);

      const [paymentTxn] = await Transaction.create(
        [
          {
            type: 'PAYMENT',
            amount: numericAmount,
            description:
              typeof description === 'string' && description.trim()
                ? description.trim()
                : `Udhaar repayment from ${customer.name}`,
            customer: customer._id,
            owner: req.user.id,
            transactionDate: new Date(),
          },
        ],
        sessionOpt
      );

      return { customer, paymentTransaction: paymentTxn };
    });

    return res.status(200).json({
      success: true,
      message: 'Payment recorded successfully.',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
