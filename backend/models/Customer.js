const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, default: null },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    totalCredit: {
      type: Number,
      default: 0,
      min: [0, 'Total credit cannot be negative'],
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: [0, 'Amount paid cannot be negative'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

customerSchema.virtual('outstandingBalance').get(function getOutstandingBalance() {
  return Math.max(0, (this.totalCredit || 0) - (this.amountPaid || 0));
});

module.exports = mongoose.model('Customer', customerSchema);
