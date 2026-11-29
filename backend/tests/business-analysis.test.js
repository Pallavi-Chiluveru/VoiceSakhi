const test = require('node:test');
const assert = require('node:assert/strict');
const { periodRange, executeBusinessTool } = require('../services/businessAnalysis');

test('custom analysis dates reject malformed and reversed ranges', () => {
  assert.throws(() => periodRange('custom', '2026-02-30', '2026-03-01'), /valid YYYY-MM-DD/i);
  assert.throws(() => periodRange('custom', '2026-03-02', '2026-03-01'), /on or before/i);
});

test('analysis tool rejects invalid owner ids before querying records', async () => {
  await assert.rejects(executeBusinessTool('not-an-owner-id', 'get_inventory_summary'), /owner is invalid/i);
});

test('unsupported business analysis tools fail closed', async () => {
  await assert.rejects(executeBusinessTool('507f1f77bcf86cd799439011', 'write_inventory', {}), /unsupported/i);
});
