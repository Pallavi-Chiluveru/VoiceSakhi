const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  formatKolkataDate, kolkataDayStart, addCalendarDays, getKolkataDayRange, isValidDateString,
} = require('../utils/kolkataTime');
const Transaction = require('../models/Transaction');
const Product = require('../models/Product');

test('Kolkata day boundaries cover a full local day independent of host timezone', () => {
  const instant = new Date('2026-11-27T20:00:00.000Z');
  assert.equal(formatKolkataDate(instant), '2026-11-28');
  const range = getKolkataDayRange(instant);
  assert.equal(range.start.toISOString(), '2026-11-27T18:30:00.000Z');
  assert.equal(range.end.toISOString(), '2026-11-28T18:30:00.000Z');
});

test('date range utilities handle month/year transitions and reject impossible dates', () => {
  assert.equal(addCalendarDays('2026-01-01', -1), '2025-12-31');
  assert.equal(kolkataDayStart('2026-03-01').toISOString(), '2026-02-28T18:30:00.000Z');
  assert.equal(isValidDateString('2024-02-29'), true);
  assert.equal(isValidDateString('2025-02-29'), false);
  assert.equal(isValidDateString('2025-13-01'), false);
});

test('Transaction model accepts SALE, CREDIT, PAYMENT and rejects invalid amounts/types', () => {
  for (const type of ['SALE', 'CREDIT', 'PAYMENT']) {
    assert.equal(new Transaction({ type, amount: 1, description: 'Test' }).validateSync(), undefined);
  }
  assert.ok(new Transaction({ type: 'PAYMENT', amount: 0, description: 'Bad' }).validateSync());
  assert.ok(new Transaction({ type: 'TRANSFER', amount: 5, description: 'Bad' }).validateSync());
});

test('Product model prevents negative quantity and price', () => {
  assert.ok(new Product({ name: 'Rice', category: 'Food', quantity: -1, unit: 'kg', price: 10 }).validateSync());
  assert.ok(new Product({ name: 'Rice', category: 'Food', quantity: 1, unit: 'kg', price: -10 }).validateSync());
  assert.equal(new Product({ name: 'Rice', category: 'Food', quantity: 1, unit: 'kg', price: 10 }).validateSync(), undefined);
});

test('createTransaction rejects unconfirmed and non-positive amounts before database access', async () => {
  const controller = require('../controllers/transactionController');
  const invoke = async (body) => {
    let payload;
    let statusCode = 200;
    const res = { status(code) { statusCode = code; return this; }, json(value) { payload = value; return this; } };
    let forwarded;
    await controller.createTransaction({ body, headers: {} }, res, (error) => { forwarded = error; });
    return { statusCode, payload, forwarded };
  };
  const unconfirmed = await invoke({ type: 'SALE', amount: 5, description: 'Test' });
  assert.equal(unconfirmed.statusCode, 400);
  assert.match(unconfirmed.payload.message, /confirmation/i);
  const invalid = await invoke({ type: 'SALE', amount: -5, description: 'Test', confirmed: true });
  assert.equal(invalid.statusCode, 400);
  assert.match(invalid.payload.message, /positive/i);
});

test('analytics rejects invalid date ranges before querying MongoDB', async () => {
  const Transaction = require('../models/Transaction');
  const original = Transaction.aggregate;
  Transaction.aggregate = () => { throw new Error('database should not be queried'); };
  try {
    let statusCode = 200;
    let payload;
    const res = { status(code) { statusCode = code; return this; }, json(value) { payload = value; return this; } };
    await require('../controllers/transactionController').getSalesAnalytics({ query: { startDate: '2025-02-29', endDate: '2025-03-01' } }, res, assert.fail);
    assert.equal(statusCode, 400);
    assert.equal(payload.success, false);
  } finally { Transaction.aggregate = original; }
});
