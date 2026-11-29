import test from 'node:test';
import assert from 'node:assert/strict';
import { processVoiceCommand } from '../src/services/commandProcessor.js';

test('natural English credit phrasing extracts the customer and amount', () => {
  const cases = [
    ['Sita took Udhar of Rs 100', 'Sita', 100],
    ['Sita owes me 100 rupees', 'Sita', 100],
    ['Add 100 rupees credit for Sita', 'Sita', 100],
    ['Sita bought goods worth 100 on credit', 'Sita', 100],
    ["Record 100 rupees as Sita's Udhar", 'Sita', 100],
    ['priya rao took 1,250 rupees as udhaar', 'Priya Rao', 1250],
  ];
  for (const [text, name, amount] of cases) {
    const result = processVoiceCommand(text, 'en');
    assert.equal(result.intent, 'CREDIT', text);
    assert.equal(result.customerName, name, text);
    assert.equal(result.amount, amount, text);
    assert.equal(result.direction, 'CUSTOMER_OWES_SHOP', text);
    assert.equal(result.requiresConfirmation, true, text);
  }
});

test('customer repayments are PAYMENT intents and require confirmation', () => {
  for (const text of ['Sita paid me 200 rupees', 'Sita repaid Rs 200', 'Payment of 200 received from Sita']) {
    const result = processVoiceCommand(text, 'en');
    assert.equal(result.intent, 'PAYMENT', text);
    assert.equal(result.transactionType, 'PAYMENT', text);
    assert.equal(result.customerName, 'Sita', text);
    assert.equal(result.amount, 200, text);
    assert.equal(result.direction, 'CUSTOMER_PAID_SHOP', text);
    assert.equal(result.requiresConfirmation, true, text);
  }
});

test('natural sale and query commands retain their distinct intents', () => {
  const sale = processVoiceCommand('Record a sale of 500 rupees', 'en');
  assert.equal(sale.intent, 'SALE');
  assert.equal(sale.amount, 500);
  assert.equal(sale.requiresConfirmation, true);
  const query = processVoiceCommand("Check today's sales", 'en');
  assert.equal(query.intent, 'CHECK_SALES');
  assert.equal(query.intentGroup, 'QUERY');
  assert.equal(query.requiresConfirmation, false);
});

test('Hindi and Telugu natural credit, payment, sale, and query phrases are parsed', () => {
  const cases = [
    [String.fromCodePoint(0x0938,0x0940,0x0924,0x093e,0x0020,0x0928,0x0947,0x0020,0x20b9,0x0031,0x0030,0x0030,0x0020,0x0909,0x0927,0x093e,0x0930,0x0020,0x0932,0x093f,0x092f,0x093e), 'hi', 'CREDIT', String.fromCodePoint(0x0938,0x0940,0x0924,0x093e), 100],
    [String.fromCodePoint(0x0938,0x0940,0x0924,0x093e,0x0020,0x0928,0x0947,0x0020,0x092e,0x0941,0x091d,0x0947,0x0020,0x20b9,0x0032,0x0030,0x0030,0x0020,0x0935,0x093e,0x092a,0x0938,0x0020,0x0926,0x093f,0x090f), 'hi', 'PAYMENT', String.fromCodePoint(0x0938,0x0940,0x0924,0x093e), 200],
    [String.fromCodePoint(0x20b9,0x0035,0x0030,0x0030,0x0020,0x0915,0x0940,0x0020,0x092c,0x093f,0x0915,0x094d,0x0930,0x0940,0x0020,0x0926,0x0930,0x094d,0x091c,0x0020,0x0915,0x0930,0x0947,0x0902), 'hi', 'SALE', null, 500],
    [String.fromCodePoint(0x0906,0x091c,0x0020,0x0915,0x0940,0x0020,0x092c,0x093f,0x0915,0x094d,0x0930,0x0940,0x0020,0x092c,0x0924,0x093e,0x0913), 'hi', 'CHECK_SALES', null, null],
    [String.fromCodePoint(0x0c38,0x0c40,0x0c24,0x0c3e,0x0020,0x20b9,0x0031,0x0030,0x0030,0x0020,0x0c2c,0x0c3e,0x0c15,0x0c40,0x0020,0x0c24,0x0c40,0x0c38,0x0c41,0x0c15,0x0c41,0x0c02,0x0c26,0x0c3f), 'te', 'CREDIT', String.fromCodePoint(0x0c38,0x0c40,0x0c24,0x0c3e), 100],
    [String.fromCodePoint(0x0c38,0x0c40,0x0c24,0x0c3e,0x0020,0x0c28,0x0c3e,0x0c15,0x0c41,0x0020,0x20b9,0x0032,0x0030,0x0030,0x0020,0x0c1a,0x0c46,0x0c32,0x0c4d,0x0c32,0x0c3f,0x0c02,0x0c1a,0x0c3f,0x0c02,0x0c26,0x0c3f), 'te', 'PAYMENT', String.fromCodePoint(0x0c38,0x0c40,0x0c24,0x0c3e), 200],
    [String.fromCodePoint(0x20b9,0x0035,0x0030,0x0030,0x0020,0x0c05,0x0c2e,0x0c4d,0x0c2e,0x0c15,0x0c02,0x0020,0x0c28,0x0c2e,0x0c4b,0x0c26,0x0c41,0x0020,0x0c1a,0x0c47,0x0c2f,0x0c02,0x0c21,0x0c3f), 'te', 'SALE', null, 500],
    [String.fromCodePoint(0x0c08,0x0c30,0x0c4b,0x0c1c,0x0c41,0x0020,0x0c05,0x0c2e,0x0c4d,0x0c2e,0x0c15,0x0c3e,0x0c32,0x0c41,0x0020,0x0c0e,0x0c02,0x0c24), 'te', 'CHECK_SALES', null, null],
  ]; for (const [text, language, intent, customerName, amount] of cases) {
    const result = processVoiceCommand(text, language);
    assert.equal(result.intent, intent, text);
    assert.equal(result.customerName, customerName, text);
    assert.equal(result.amount, amount, text);
    if (['SALE', 'CREDIT', 'PAYMENT'].includes(intent)) assert.equal(result.requiresConfirmation, true, text);
  }
});

test('payment without a customer name is not treated as walk-in repayment', () => {
  const result = processVoiceCommand('Paid me 200 rupees', 'en');
  assert.equal(result.intent, 'UNKNOWN');
  assert.equal(result.customerName, null);
  assert.equal(result.requiresConfirmation, false);
});
