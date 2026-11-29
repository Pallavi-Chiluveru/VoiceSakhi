const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  type: {
    type: String,
    required: [true, 'Transaction type is required'],
    enum: {
      values: ['SALE', 'CREDIT', 'PAYMENT'],
      message: 'Transaction type must be SALE, CREDIT, or PAYMENT',
    },
  },
  amount: {
    type: Number,
    required: [true, 'Transaction amount is required'],
    validate: {
      validator: (value) => typeof value === 'number' && Number.isFinite(value) && value > 0,
      message: 'Transaction amount must be a positive number',
    },
  },
  description: {
    type: String,
    required: [true, 'Transaction description is required'],
    trim: true,
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    default: null,
  },
  idempotencyKey: { type: String, trim: true, maxlength: 128 },
  transactionDate: {
    type: Date,
    default: Date.now,
  },
});

transactionSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Transaction', transactionSchema);
