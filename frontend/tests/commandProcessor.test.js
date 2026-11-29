import test from 'node:test';
import assert from 'node:assert/strict';
import { processVoiceCommand } from '../src/services/commandProcessor.js';

test('credit commands extract customer names and amounts from common English phrasing', () => {
  const examples = [
    ['Sushma kept Rs 500 as Udhaar', 'Sushma', 500],
    ['Sushma has to give Rs 500 to me', 'Sushma', 500],
    ['priya rao has to give 1,250 rupees to me', 'Priya Rao', 1250],
    ['Ravi owes me 750 rupees', 'Ravi', 750],
    ['500 rupees as credit for Anjali', 'Anjali', 500],
  ];

  for (const [transcript, customerName, amount] of examples) {
    const result = processVoiceCommand(transcript, 'en');
    assert.equal(result.intent, 'CREDIT', transcript);
    assert.equal(result.transactionType, 'CREDIT', transcript);
    assert.equal(result.customerName, customerName, transcript);
    assert.equal(result.amount, amount, transcript);
    assert.equal(result.requiresConfirmation, true, transcript);
    assert.match(result.message, new RegExp(customerName, 'i'), transcript);
  }
});

test('credit without a stated customer stays unnamed and ordinary sales stay walk-in eligible', () => {
  const credit = processVoiceCommand('Record credit of 300 rupees', 'en');
  assert.equal(credit.intent, 'CREDIT');
  assert.equal(credit.customerName, null);
  assert.equal(credit.amount, 300);

  const sale = processVoiceCommand('Record a sale for 200 rupees', 'en');
  assert.equal(sale.intent, 'SALE');
  assert.equal(sale.customerName, null);
  assert.equal(sale.amount, 200);
});
