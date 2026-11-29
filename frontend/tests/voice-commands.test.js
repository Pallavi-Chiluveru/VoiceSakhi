import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processVoiceCommand, commandResponse } from '../src/services/commandProcessor.js';

const cases = [
  ['English sale', 'en', 'Record a sale for 200 rupees', 'SALE'],
  ['Hindi sale', 'hi', String.fromCodePoint(0x0032,0x0030,0x0030,0x0020,0x0930,0x0941,0x092a,0x092f,0x0947,0x0020,0x0915,0x0940,0x0020,0x092c,0x093f,0x0915,0x094d,0x0930,0x0940,0x0020,0x0926,0x0930,0x094d,0x091c,0x0020,0x0915,0x0930,0x0947,0x0902), 'SALE'],
  ['Telugu sale', 'te', String.fromCodePoint(0x0032,0x0030,0x0030,0x0020,0x0c30,0x0c42,0x0c2a,0x0c3e,0x0c2f,0x0c32,0x0c41,0x0020,0x0c05,0x0c2e,0x0c4d,0x0c2e,0x0c15,0x0c02,0x0020,0x0c28,0x0c2e,0x0c4b,0x0c26,0x0c41,0x0020,0x0c1a,0x0c47,0x0c2f,0x0c3f), 'SALE'],
  ['Hindi today sales', 'hi', String.fromCodePoint(0x0906,0x091c,0x0020,0x0915,0x0940,0x0020,0x092c,0x093f,0x0915,0x094d,0x0930,0x0940,0x0020,0x092c,0x0924,0x093e,0x0913), 'CHECK_SALES'],
  ['Telugu today sales', 'te', String.fromCodePoint(0x0c08,0x0c30,0x0c4b,0x0c1c,0x0c41,0x0020,0x0c05,0x0c2e,0x0c4d,0x0c2e,0x0c15,0x0c3e,0x0c32,0x0c41,0x0020,0x0c0e,0x0c02,0x0c24), 'CHECK_SALES'],
  ['Hindi credit', 'hi', String.fromCodePoint(0x0930,0x0935,0x093f,0x0020,0x0915,0x0947,0x0020,0x0928,0x093e,0x092e,0x0020,0x0035,0x0030,0x0030,0x0020,0x0930,0x0941,0x092a,0x092f,0x0947,0x0020,0x0909,0x0927,0x093e,0x0930,0x0020,0x0932,0x093f,0x0916,0x0947,0x0902), 'CREDIT'],
  ['Telugu credit', 'te', String.fromCodePoint(0x0c30,0x0c35,0x0c3f,0x0020,0x0c2a,0x0c47,0x0c30,0x0c41,0x0020,0x0c2e,0x0c40,0x0c26,0x0020,0x0035,0x0030,0x0030,0x0020,0x0c30,0x0c42,0x0c2a,0x0c3e,0x0c2f,0x0c32,0x0c41,0x0020,0x0c2c,0x0c3e,0x0c15,0x0c40,0x0020,0x0c28,0x0c2e,0x0c4b,0x0c26,0x0c41,0x0020,0x0c1a,0x0c47,0x0c2f,0x0c3f), 'CREDIT'],
  ['Hindi balance', 'hi', String.fromCodePoint(0x0930,0x0935,0x093f,0x0020,0x0915,0x093e,0x0020,0x092c,0x0915,0x093e,0x092f,0x093e,0x0020,0x0915,0x093f,0x0924,0x0928,0x093e,0x0020,0x0939,0x0948), 'CHECK_CUSTOMER_BALANCE'],
  ['Telugu balance', 'te', String.fromCodePoint(0x0c30,0x0c35,0x0c3f,0x0020,0x0c2c,0x0c3e,0x0c15,0x0c40,0x0020,0x0c0e,0x0c02,0x0c24), 'CHECK_CUSTOMER_BALANCE'],
  ['Hindi repayment', 'hi', String.fromCodePoint(0x0930,0x0935,0x093f,0x0020,0x0928,0x0947,0x0020,0x0033,0x0030,0x0030,0x0020,0x0930,0x0941,0x092a,0x092f,0x0947,0x0020,0x0935,0x093e,0x092a,0x0938,0x0020,0x0926,0x093f,0x090f), 'PAYMENT'],
  ['Telugu repayment', 'te', String.fromCodePoint(0x0c30,0x0c35,0x0c3f,0x0020,0x0033,0x0030,0x0030,0x0020,0x0c30,0x0c42,0x0c2a,0x0c3e,0x0c2f,0x0c32,0x0c41,0x0020,0x0c1a,0x0c46,0x0c32,0x0c4d,0x0c32,0x0c3f,0x0c02,0x0c1a,0x0c3e,0x0c21,0x0c41), 'PAYMENT'],
];

for (const [label, language, transcript, expected] of cases) {
  test(label, () => assert.equal(processVoiceCommand(transcript, language).intent, expected));
}

test('financial voice commands require confirmation and extract the sale amount', () => {
  const result = processVoiceCommand('200 \u0930\u0941\u092a\u092f\u0947 \u0915\u0940 \u092c\u093f\u0915\u094d\u0930\u0940 \u0926\u0930\u094d\u091c \u0915\u0930\u0947\u0902', 'hi');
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

test('Telugu mixed command identifies credit amount and native customer name', () => {
  const result = processVoiceCommand('రవి 500 రూపాయల సరుకులు తీసుకున్నాడు. అప్పుగా రాయండి.', 'te');
  assert.equal(result.intent, 'CREDIT');
  assert.equal(result.amount, 500);
  assert.equal(result.customerName, 'రవి');
});

test('Telugu payment strips honorific from customer name', () => {
  const result = processVoiceCommand('సుష్మ గారు 300 రూపాయలు చెల్లించారు.', 'te');
  assert.equal(result.intent, 'PAYMENT');
  assert.equal(result.amount, 300);
  assert.equal(result.customerName, 'సుష్మ');
});

test('Telugu sales question remains a read query', () => {
  const result = processVoiceCommand('ఈరోజు మొత్తం అమ్మకాలు ఎంత?', 'te');
  assert.equal(result.intent, 'CHECK_SALES');
  assert.equal(result.requiresConfirmation, false);
});

test('Telugu selection accepts English transaction words and Latin customer names', () => {
  const result = processVoiceCommand('Ravi 500 rupees udhaar', 'te');
  assert.equal(result.intent, 'CREDIT');
  assert.equal(result.customerName, 'Ravi');
  assert.equal(result.amount, 500);
});

test('Mixed English name honorific is excluded from a Telugu selected-language command', () => {
  const result = processVoiceCommand('Sushma garu 300 rupees paid', 'te');
  assert.equal(result.intent, 'PAYMENT');
  assert.equal(result.customerName, 'Sushma');
});
