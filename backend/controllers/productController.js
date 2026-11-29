const mongoose = require('mongoose');
const Product = require('../models/Product');

function parseProduct(body, partial = false) {
  const result = {};
  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim()) throw Object.assign(new Error('Product name is required.'), { statusCode: 400 });
    result.name = body.name.trim();
  }
  if (body.category !== undefined) result.category = String(body.category || 'General').trim() || 'General';
  if (body.unit !== undefined) {
    if (typeof body.unit !== 'string' || !body.unit.trim()) throw Object.assign(new Error('Unit is required.'), { statusCode: 400 });
    result.unit = body.unit.trim();
  }
  for (const key of ['quantity', 'price', 'minimumStock']) {
    if (body[key] !== undefined) {
      const value = Number(body[key]);
      if (!Number.isFinite(value) || value < 0) {
        throw Object.assign(new Error(`${key} must be a valid non-negative number.`), { statusCode: 400 });
      }
      result[key] = value;
    }
  }
  if (!partial && (result.name === undefined || result.quantity === undefined || result.price === undefined || result.unit === undefined)) {
    throw Object.assign(new Error('Name, quantity, unit, and price are required.'), { statusCode: 400 });
  }
  return result;
}

exports.getProducts = async (req, res, next) => {
  try {
    const [products, lowStockCount] = await Promise.all([
      Product.find({ owner: req.user.id }).sort({ name: 1 }),
      Product.countDocuments({ owner: req.user.id, $expr: { $lte: ['$quantity', '$minimumStock'] } }),
    ]);
    return res.json({ success: true, count: products.length, lowStockCount, data: products });
  } catch (error) { return next(error); }
};

exports.getProductSummary = async (req, res, next) => {
  try {
    const [totalProducts, lowStockProducts, stockValue] = await Promise.all([
      Product.countDocuments({ owner: req.user.id }),
      Product.countDocuments({ owner: req.user.id, $expr: { $lte: ['$quantity', '$minimumStock'] } }),
      Product.aggregate([{ $match: { owner: require('mongoose').Types.ObjectId.createFromHexString(String(req.user.id)) } }, { $group: { _id: null, value: { $sum: { $multiply: ['$quantity', '$price'] } } } }]),
    ]);
    return res.json({ success: true, data: { totalProducts, lowStockProducts, stockValue: stockValue[0]?.value || 0 } });
  } catch (error) { return next(error); }
};

exports.createProduct = async (req, res, next) => {
  try {
    const product = await Product.create({ ...parseProduct(req.body), owner: req.user.id });
    return res.status(201).json({ success: true, message: 'Product created.', data: product });
  } catch (error) { return next(error); }
};

exports.updateProduct = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
    const product = await Product.findOneAndUpdate({ _id: req.params.id, owner: req.user.id }, parseProduct(req.body, true), { new: true, runValidators: true });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
    return res.json({ success: true, message: 'Product updated.', data: product });
  } catch (error) { return next(error); }
};

exports.adjustStock = async (req, res, next) => {
  try {
    const { quantity, confirmed } = req.body;
    if (confirmed !== true) return res.status(400).json({ success: false, message: 'Stock adjustment requires confirmed: true.' });
    const adjustment = Number(quantity);
    if (!Number.isFinite(adjustment) || adjustment === 0) return res.status(400).json({ success: false, message: 'Adjustment must be a non-zero number.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
    const product = await Product.findOneAndUpdate({ _id: req.params.id, owner: req.user.id, quantity: { $gte: Math.max(0, -adjustment) } }, { $inc: { quantity: adjustment } }, { new: true, runValidators: true });
    if (!product) return res.status(400).json({ success: false, message: 'Product not found or this adjustment would make stock negative.' });
    return res.json({ success: true, message: 'Stock adjusted.', data: product });
  } catch (error) { return next(error); }
};

exports.deleteProduct = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid product ID.' });
    const product = await Product.findOneAndDelete({ _id: req.params.id, owner: req.user.id });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
    return res.json({ success: true, message: 'Product deleted.', data: product });
  } catch (error) { return next(error); }
};

exports.getProductByName = async (req, res, next) => {
  try {
    const product = await Product.findOne({ owner: req.user.id, name: { $regex: `^${String(req.query.name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });
    return res.json({ success: true, data: product });
  } catch (error) { return next(error); }
};
