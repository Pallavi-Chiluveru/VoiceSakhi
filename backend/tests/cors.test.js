const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET ||= 'test-only-jwt-secret-with-at-least-32-characters';
process.env.CORS_ORIGINS = 'https://shop.example,http://localhost:5173';
process.env.FRONTEND_URL = '';

const app = require('../server');

test('production CORS allows the configured frontend, credentials, headers, and preflight', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const preflight = await fetch(`${baseUrl}/api/auth/preferences`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://shop.example',
        'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'authorization,content-type,idempotency-key',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://shop.example');
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
    assert.match(preflight.headers.get('access-control-allow-methods'), /PATCH/);
    assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i);
    assert.match(preflight.headers.get('access-control-allow-headers'), /content-type/i);
    assert.match(preflight.headers.get('access-control-allow-headers'), /idempotency-key/i);

    const protectedRequest = await fetch(`${baseUrl}/api/auth/me`, { headers: { Origin: 'https://shop.example' } });
    assert.equal(protectedRequest.status, 401);
    assert.equal(protectedRequest.headers.get('access-control-allow-origin'), 'https://shop.example');

    const protectedAnalysis = await fetch(`${baseUrl}/api/agent/analysis/chat`, {
      method: 'POST', headers: { Origin: 'https://shop.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What are my sales today?', language: 'en' }),
    });
    assert.equal(protectedAnalysis.status, 401);

    const localOrigin = await fetch(`${baseUrl}/api/auth/me`, { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(localOrigin.status, 403);
    assert.equal(localOrigin.headers.get('access-control-allow-origin'), null);

    const unknownOrigin = await fetch(`${baseUrl}/api/auth/me`, { headers: { Origin: 'https://untrusted.example' } });
    assert.equal(unknownOrigin.status, 403);
    assert.equal(unknownOrigin.headers.get('access-control-allow-origin'), null);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
