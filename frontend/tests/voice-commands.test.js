import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processVoiceCommand, commandResponse } from '../src/services/commandProcessor.js';

const cases = [
  ['English sale', 'en', 'Record a sale for 200 rupees', 'SALE'],
  ['Hindi sale', 'hi', '200 रुपये की बिक्री दर्ज करें', 'SALE'],
  ['Telugu sale', 'te', '200 రూపాయల అమ్మకం నమోదు చేయి', 'SALE'],
  ['Hindi today sales', 'hi', 'आज की बिक्री बताओ', 'CHECK_SALES'],
  ['Telugu today sales', 'te', 'ఈరోజు అమ్మకాలు ఎంత', 'CHECK_SALES'],
  ['Hindi credit', 'hi', 'रवि के नाम 500 रुपये उधार लिखें', 'CREDIT'],
  ['Telugu credit', 'te', 'రవి పేరు మీద 500 రూపాయలు బాకీ నమోదు చేయి', 'CREDIT'],
  ['Hindi balance', 'hi', 'रवि का बकाया कितना है', 'CHECK_CUSTOMER_BALANCE'],
  ['Telugu balance', 'te', 'రవి బాకీ ఎంత', 'CHECK_CUSTOMER_BALANCE'],
  ['Hindi repayment', 'hi', 'रवि ने 300 रुपये वापस दिए', 'RECORD_REPAYMENT'],
  ['Telugu repayment', 'te', 'రవి 300 రూపాయలు చెల్లించాడు', 'RECORD_REPAYMENT'],
];

for (const [label, language, transcript, expected] of cases) {
  test(label, () => assert.equal(processVoiceCommand(transcript, language).intent, expected));
}

test('financial voice commands require confirmation and extract the sale amount', () => {
  const result = processVoiceCommand('200 रुपये की बिक्री दर्ज करें', 'hi');
  assert.equal(result.amount, 200);
  assert.equal(result.requiresConfirmation, true);
});

test('customer balance response subtracts repayments from credit', () => {
  const command = processVoiceCommand('Ravi balance check', 'en');
  const response = commandResponse({ ...command, intent: 'CHECK_CUSTOMER_BALANCE', customerName: 'Ravi' }, {}, [
    { type: 'CREDIT', amount: 500, customer: { name: 'Ravi' } },
    { type: 'PAYMENT', amount: 200, customer: { name: 'Ravi' } },
  ], 'en');
  assert.match(response, /₹300/);
});
