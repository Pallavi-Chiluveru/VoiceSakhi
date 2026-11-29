const test = require('node:test');
const assert = require('node:assert/strict');
const { affirmative, executeAgentTool, transactionLanguage, validateDraftArguments } = require('../services/agentTools');

test('transaction drafts validate supported type, customer requirement, amount, and description', () => {
  assert.deepEqual(validateDraftArguments({ type: 'credit', customerName: 'Sushma', amount: 500, description: 'Groceries' }), { type: 'CREDIT', amount: 500, description: 'Groceries', customerName: 'Sushma' });
  assert.throws(() => validateDraftArguments({ type: 'PAYMENT', amount: 300, description: 'Payment' }), /customer name is required/i);
  assert.throws(() => validateDraftArguments({ type: 'CREDIT', customerName: 'Sushma', amount: 0, description: 'Groceries' }), /positive amount/i);
  assert.throws(() => validateDraftArguments({ type: 'SALE', amount: 10, description: '' }), /description is required/i);
});

test('write confirmation only accepts explicit affirmative answers', () => {
  assert.equal(affirmative('YES!'), true);
  assert.equal(affirmative('go ahead'), true);
  assert.equal(affirmative('no, change it to 400'), false);
  assert.equal(affirmative('yes, but make it 400'), false);
});

test('unsupported tools are rejected without database writes', async () => {
  await assert.rejects(executeAgentTool({ ownerId: 'owner-id', state: {} }, 'run_database_query', {}), /Unsupported agent tool/);
});

test('mixed-language workflow metadata maps to the existing transaction language enum', () => {
  assert.equal(transactionLanguage({ language: 'mixed', latestUserText: 'రవి paid 300 rupees' }), 'te');
  assert.equal(transactionLanguage({ language: 'mixed', latestUserText: 'रवि paid 300 rupees' }), 'hi');
  assert.equal(transactionLanguage({ language: 'mixed', latestUserText: 'Ravi paid 300 rupees' }), 'en');
});

