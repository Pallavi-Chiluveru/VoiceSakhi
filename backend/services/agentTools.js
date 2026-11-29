const crypto = require('crypto');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const transactionController = require('../controllers/transactionController');
const paymentController = require('../controllers/paymentController');

function requiredText(value, label, max = 120) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${label} is required.`);
  return value.trim();
}

function exactName(name) { return { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }; }

function invokeController(controller, req) {
  return new Promise((resolve, reject) => {
    let statusCode = 200;
    const res = {
      status(code) { statusCode = code; return this; },
      json(body) {
        if (statusCode >= 400 || body?.success === false) return reject(Object.assign(new Error(body?.message || 'Business operation failed.'), { statusCode }));
        return resolve(body);
      },
    };
    Promise.resolve(controller(req, res, reject)).catch(reject);
  });
}

function makeRequest(ownerId, body = {}, params = {}, idempotencyKey = '') {
  return {
    user: { id: ownerId }, body, params, headers: { 'idempotency-key': idempotencyKey },
    get(name) { return name.toLowerCase() === 'idempotency-key' ? idempotencyKey : undefined; },
  };
}

function transactionLanguage(state) {
  if (['en', 'te', 'hi'].includes(state.language)) return state.language;
  if (/[\u0C00-\u0C7F]/u.test(state.latestUserText || '')) return 'te';
  if (/[\u0900-\u097F]/u.test(state.latestUserText || '')) return 'hi';
  return 'en';
}

function affirmative(text) {
  const normalized = String(text || '').normalize('NFC').trim().toLocaleLowerCase().replace(/[.!?,;。！？،]+$/u, '').replace(/\s+/g, ' ');
  return new Set([
    'yes', 'yes proceed', 'proceed', 'confirm', 'confirmed', 'go ahead', 'okay', 'ok', 'yep',
    'అవును', 'అవును చేయండి', 'సరే', 'చేయండి', 'నమోదు చేయండి',
    'हाँ', 'हां', 'हाँ आगे बढ़ो', 'हां आगे बढ़ो', 'ठीक है', 'कर दीजिए', 'आगे बढ़ें',
    'avunu', 'sare', 'cheyandi', 'haan', 'theek hai',
  ]).has(normalized);
}

function validateDraftArguments(args = {}) {
  const type = String(args.type || '').toUpperCase();
  if (!['SALE', 'CREDIT', 'PAYMENT'].includes(type)) throw new Error('Transaction type must be SALE, CREDIT, or PAYMENT.');
  const amount = Number(args.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) throw new Error('Enter a valid positive amount.');
  const description = requiredText(args.description, 'Transaction description', 240);
  const customerName = args.customerName == null ? '' : requiredText(args.customerName, 'Customer name');
  if (type !== 'SALE' && !customerName) throw new Error(`A customer name is required for ${type.toLowerCase()}.`);
  return { type, amount, description, customerName };
}

async function findUniqueCustomer(ownerId, name) {
  const matches = await Customer.find({ owner: ownerId, name: exactName(name) }).limit(2);
  if (!matches.length) throw new Error(`Customer “${name}” was not found. Ask the shopkeeper to choose an existing customer.`);
  if (matches.length !== 1) throw new Error(`More than one customer is named “${name}”. Ask which one they mean.`);
  return matches[0];
}

async function executeAgentTool({ ownerId, state }, name, args = {}) {
  if (name === 'search_customer') {
    const query = requiredText(args.name, 'Customer name', 120);
    const matches = await Customer.find({ owner: ownerId, name: { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }).limit(5).select('name totalCredit amountPaid');
    return { matches: matches.map((customer) => ({ id: String(customer._id), name: customer.name, outstandingBalance: Math.max(0, customer.totalCredit - customer.amountPaid) })) };
  }
  if (name === 'get_inventory') {
    const query = typeof args.name === 'string' ? args.name.trim() : '';
    if (query.length > 120) throw new Error('Product name must be 120 characters or fewer.');
    const filter = { owner: ownerId };
    if (query) filter.name = { $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    const products = await Product.find(filter).limit(20).select('name quantity unit price minimumStock');
    return { products: products.map((product) => ({ id: String(product._id), name: product.name, quantity: product.quantity, unit: product.unit, price: product.price, minimumStock: product.minimumStock })) };
  }
  if (name === 'get_customer_balance') {
    const customer = await findUniqueCustomer(ownerId, requiredText(args.customerName, 'Customer name'));
    return { customer: customer.name, totalCredit: customer.totalCredit, amountPaid: customer.amountPaid, outstandingBalance: Math.max(0, customer.totalCredit - customer.amountPaid) };
  }
  if (name === 'get_today_sales') {
    const body = await invokeController(transactionController.getTransactionSummary, makeRequest(ownerId));
    return { todaySales: body.data.todaySales, todayCredit: body.data.todayCredit, transactionsCount: body.data.todayTransactionCount, currency: 'INR' };
  }
  if (name === 'prepare_transaction') {
    const { type, amount, description, customerName } = validateDraftArguments(args);
    const customer = customerName ? await findUniqueCustomer(ownerId, customerName) : null;
    if (type === 'PAYMENT') {
      const outstanding = Math.max(0, customer.totalCredit - customer.amountPaid);
      if (amount > outstanding) throw new Error(`Payment exceeds ${customer.name}’s outstanding balance of ₹${outstanding.toLocaleString('en-IN')}.`);
    }
    const draft = {
      id: crypto.randomUUID(), idempotencyKey: crypto.randomUUID(), ownerId,
      type, amount, description, customerId: customer ? String(customer._id) : undefined,
      customerName: customer?.name || '', createdAt: Date.now(), originalTranscript: String(state.latestUserText || '').slice(0, 1000),
    };
    state.pendingDraft = draft;
    return {
      stage: 'WAITING_FOR_CONFIRMATION', draftId: draft.id, type,
      customer: draft.customerName || 'Walk-in Customer', amount, description,
      currentOutstandingBalance: customer ? Math.max(0, customer.totalCredit - customer.amountPaid) : null,
      note: 'Read these details back in the language the user used, then ask for explicit confirmation. No transaction has been recorded yet.',
    };
  }
  if (name === 'commit_transaction') {
    const draft = state.pendingDraft;
    if (!draft) throw new Error('There is no current transaction draft. Prepare it again and ask for confirmation.');
    if (!state.latestUserTextAt || state.latestUserTextAt <= draft.createdAt || !affirmative(state.latestUserText)) {
      throw new Error('The latest shopkeeper message is not an explicit confirmation after the read-back. No transaction was recorded. Ask for confirmation again.');
    }
    if (state.commitInFlight) throw new Error('This transaction is already being recorded.');
    state.commitInFlight = true;
    try {
      let result;
      if (draft.type === 'PAYMENT') {
        const body = await invokeController(paymentController.recordPayment, makeRequest(ownerId, {
          amount: draft.amount, description: draft.description,
          originalTranscript: draft.originalTranscript,
          detectedInputLanguage: transactionLanguage(state),
        }, { customerId: draft.customerId }, draft.idempotencyKey));
        const payment = body.data.paymentTransaction;
        result = { transactionId: String(payment._id), type: 'PAYMENT', amount: payment.amount, customer: body.data.customer.name, outstandingBalance: Math.max(0, body.data.customer.totalCredit - body.data.customer.amountPaid), message: body.message };
      } else {
        const body = await invokeController(transactionController.createTransaction, makeRequest(ownerId, {
          type: draft.type, amount: draft.amount, description: draft.description,
          customerId: draft.customerId, originalTranscript: draft.originalTranscript,
          detectedInputLanguage: transactionLanguage(state), confirmed: true,
        }, {}, draft.idempotencyKey));
        const transaction = body.data;
        result = { transactionId: String(transaction._id), type: transaction.type, amount: transaction.amount, customer: transaction.customer?.name || 'Walk-in Customer', outstandingBalance: transaction.customer ? Math.max(0, transaction.customer.totalCredit - transaction.customer.amountPaid) : null, message: body.message };
      }
      state.pendingDraft = null;
      return { committed: true, ...result };
    } finally { state.commitInFlight = false; }
  }
  throw new Error('Unsupported agent tool.');
}

module.exports = { executeAgentTool, affirmative, transactionLanguage, validateDraftArguments };
