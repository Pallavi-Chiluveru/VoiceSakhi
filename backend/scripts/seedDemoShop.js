require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Transaction = require('../models/Transaction');
const transactionController = require('../controllers/transactionController');
const paymentController = require('../controllers/paymentController');
const productController = require('../controllers/productController');

const ACCOUNT = {
  email: 'venkatesh@gmail.com',
  ownerName: 'Chiluveru Venkateshwar Rao',
  shopName: 'Sri Sai Venkateshwara Kirana and General Store',
};
const MARKER = '[DEMO DATA]';

function callController(controller, req) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
    };
    controller(req, res, reject);
  });
}

function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(12, 0, 0, 0);
  return d;
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is disabled in production.');
  if (process.env.ALLOW_DEMO_SEED !== 'true') throw new Error('Set ALLOW_DEMO_SEED=true explicitly to run this local demo seed.');
  await connectDB();

  const user = await User.findOne({ email: ACCOUNT.email });
  if (!user) throw new Error('Specified demo account does not exist; no account was created.');
  if (user.ownerName !== ACCOUNT.ownerName || user.shopName !== ACCOUNT.shopName) {
    throw new Error('The account email exists but owner/shop identity does not match; refusing to seed.');
  }
  const ownerId = user._id;

  const customersSpec = ['Ravi', 'Sushma', 'Ramesh', 'Lakshmi', 'Priya'];
  const customers = {};
  for (const name of customersSpec) {
    let customer = await Customer.findOne({ owner: ownerId, name: new RegExp(`^${name}$`, 'i') });
    if (customer && !String(customer.phone || '').includes('DEMO')) {
      throw new Error(`Owner already has a customer named ${name}; refusing to modify or duplicate it.`);
    }
    if (!customer) customer = await Customer.create({ owner: ownerId, name, phone: `DEMO-${name}`, totalCredit: 0, amountPaid: 0 });
    customers[name] = customer;
  }

  const productsSpec = [
    ['Rice', 50, 'kg', 58, 5], ['Sugar', 25, 'kg', 46, 5],
    ['Sunflower Oil', 10, 'litres', 145, 3], ['Toor Dal', 5, 'kg', 165, 5],
    ['Soap', 20, 'units', 35, 5], ['Biscuits', 3, 'packets', 20, 5],
  ];
  for (const [name, quantity, unit, price, minimumStock] of productsSpec) {
    const existing = await Product.findOne({ owner: ownerId, name: new RegExp(`^${name}$`, 'i') });
    if (existing) {
      if (existing.category !== 'Demo Grocery') throw new Error(`Owner already has a non-demo product named ${name}; refusing to modify or duplicate it.`);
      continue;
    }
    const result = await callController(productController.createProduct, {
      user: { id: ownerId }, body: { name, category: 'Demo Grocery', quantity, unit, price, minimumStock },
    });
    if (result.statusCode >= 400 || !result.body.success) throw new Error(`Could not seed product ${name}: ${result.body.message}`);
  }

  const txSpecs = [
    { key: 'sale-rice-oil', type: 'SALE', amount: 450, description: `${MARKER} Rice and oil`, customer: 'Priya', daysAgo: 0 },
    { key: 'sale-sugar-biscuits', type: 'SALE', amount: 250, description: `${MARKER} Sugar and biscuits`, customer: 'Lakshmi', daysAgo: 1 },
    { key: 'sale-groceries', type: 'SALE', amount: 650, description: `${MARKER} Groceries`, customer: 'Ramesh', daysAgo: 3 },
    { key: 'credit-ravi', type: 'CREDIT', amount: 500, description: `${MARKER} Ravi grocery credit`, customer: 'Ravi', daysAgo: 0 },
    { key: 'credit-sushma', type: 'CREDIT', amount: 200, description: `${MARKER} Sushma grocery credit`, customer: 'Sushma', daysAgo: 1 },
    { key: 'credit-ramesh', type: 'CREDIT', amount: 800, description: `${MARKER} Ramesh grocery credit`, customer: 'Ramesh', daysAgo: 2 },
    { key: 'credit-lakshmi', type: 'CREDIT', amount: 300, description: `${MARKER} Lakshmi grocery credit`, customer: 'Lakshmi', daysAgo: 4 },
  ];
  for (const spec of txSpecs) {
    const idempotencyKey = `demo-${ownerId}-${spec.key}`;
    if (await Transaction.exists({ owner: ownerId, idempotencyKey })) continue;
    const result = await callController(transactionController.createTransaction, {
      user: { id: ownerId }, headers: { 'idempotency-key': idempotencyKey },
      body: { type: spec.type, amount: spec.amount, description: spec.description, customerId: String(customers[spec.customer]._id), confirmed: true, transactionDate: dateOffset(spec.daysAgo), originalTranscript: `${MARKER} seeded for project demonstration` },
    });
    if (result.statusCode >= 400 || !result.body.success) throw new Error(`Could not seed ${spec.key}: ${result.body.message}`);
  }

  const payments = [
    { key: 'payment-ravi', customer: 'Ravi', amount: 300, daysAgo: 0 },
    { key: 'payment-lakshmi', customer: 'Lakshmi', amount: 300, daysAgo: 2 },
  ];
  for (const spec of payments) {
    const idempotencyKey = `demo-${ownerId}-${spec.key}`;
    if (await Transaction.exists({ owner: ownerId, idempotencyKey })) continue;
    const result = await callController(paymentController.recordPayment, {
      user: { id: ownerId }, params: { customerId: String(customers[spec.customer]._id) },
      headers: { 'idempotency-key': idempotencyKey },
      body: { amount: spec.amount, description: `${MARKER} repayment from ${spec.customer}`, originalTranscript: `${MARKER} seeded for project demonstration` },
    });
    if (result.statusCode >= 400 || !result.body.success) throw new Error(`Could not seed ${spec.key}: ${result.body.message}`);
    await Transaction.updateOne({ _id: result.body.data.paymentTransaction._id, owner: ownerId }, { $set: { transactionDate: dateOffset(spec.daysAgo) } });
  }

  const [customerCount, productCount, transactionCount, sales, credit, paid, lowStock] = await Promise.all([
    Customer.countDocuments({ owner: ownerId }), Product.countDocuments({ owner: ownerId }), Transaction.countDocuments({ owner: ownerId }),
    Transaction.aggregate([{ $match: { owner: ownerId, type: 'SALE' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Customer.aggregate([{ $match: { owner: ownerId } }, { $group: { _id: null, total: { $sum: '$totalCredit' }, paid: { $sum: '$amountPaid' } } }]),
    Transaction.aggregate([{ $match: { owner: ownerId, type: 'PAYMENT' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Product.countDocuments({ owner: ownerId, $expr: { $lte: ['$quantity', '$minimumStock'] } }),
  ]);
  console.log(JSON.stringify({ accountMatched: true, counts: { customers: customerCount, products: productCount, transactions: transactionCount }, salesTotal: sales[0]?.total || 0, credit: credit[0]?.total || 0, customerPaid: credit[0]?.paid || 0, paymentTransactions: paid[0]?.total || 0, pending: (credit[0]?.total || 0) - (credit[0]?.paid || 0), lowStockProducts: lowStock }, null, 2));
}

main().catch((error) => { console.error(`Demo seed failed: ${error.message}`); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
