import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiBaseUrl } from '../src/services/apiConfig.js';

test('API base URL adds the backend API prefix when omitted', () => {
  assert.equal(normalizeApiBaseUrl('https://voicesakhi.onrender.com'), 'https://voicesakhi.onrender.com/api');
});

test('API base URL preserves one API prefix and trims trailing slashes', () => {
  assert.equal(normalizeApiBaseUrl('https://voicesakhi.onrender.com/api/'), 'https://voicesakhi.onrender.com/api');
  assert.equal(normalizeApiBaseUrl('https://voicesakhi.onrender.com/api/api'), 'https://voicesakhi.onrender.com/api');
});

test('empty API base URL remains empty', () => {
  assert.equal(normalizeApiBaseUrl('  '), '');
});
