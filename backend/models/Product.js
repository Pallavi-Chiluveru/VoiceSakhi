const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  owner: { type: require('mongoose').Schema.Types.ObjectId, ref: 'User', index: true, default: null },
  name: { type: String, required: [true, 'Product name is required'], trim: true },
  category: { type: String, required: [true, 'Category is required'], trim: true, default: 'General' },
  quantity: { type: Number, required: true, min: [0, 'Stock quantity cannot be negative'] },
  unit: { type: String, required: [true, 'Unit is required'], trim: true, default: 'pcs' },
  price: { type: Number, required: true, min: [0, 'Price cannot be negative'] },
  minimumStock: { type: Number, default: 5, min: [0, 'Minimum stock cannot be negative'] },
  createdAt: { type: Date, default: Date.now },
}, { timestamps: false });

productSchema.index({ name: 1, category: 1 });

module.exports = mongoose.model('Product', productSchema);
