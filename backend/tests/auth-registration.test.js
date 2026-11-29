const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.JWT_SECRET ||= 'registration-test-secret-with-at-least-32-characters';
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const authController = require('../controllers/authController');

function makeResponse() {
  return {
    statusCode: 200,
    body: null,
    cookieValue: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    cookie(_name, value, options) { this.cookieValue = { value, options }; return this; },
  };
}

async function invokeRegister(body) {
  const response = makeResponse();
  let forwardedError;
  await authController.register({ body }, response, (error) => { forwardedError = error; });
  return { response, forwardedError };
}

test('registration rejects absent body and missing required fields with 400', async () => {
  const absent = await invokeRegister(undefined);
  assert.equal(absent.response.statusCode, 400);
  assert.match(absent.response.body.message, /required/i);
  const partial = await invokeRegister({ ownerName: 'Shop owner' });
  assert.equal(partial.response.statusCode, 400);
});

test('registration rejects invalid email and short passwords with 400', async () => {
  const invalidEmail = await invokeRegister({ ownerName: 'Owner', shopName: 'Shop', email: 'bad', phone: '123', password: 'long-enough' });
  assert.equal(invalidEmail.response.statusCode, 400);
  assert.match(invalidEmail.response.body.message, /email/i);
  const shortPassword = await invokeRegister({ ownerName: 'Owner', shopName: 'Shop', email: 'owner@example.com', phone: '123', password: 'short' });
  assert.equal(shortPassword.response.statusCode, 400);
  assert.match(shortPassword.response.body.message, /8 characters/i);
});

test('registration normalizes email, hashes password, and returns 201 with secure session cookie', async () => {
  const originals = { exists: User.exists, create: User.create };
  let created;
  User.exists = async () => null;
  User.create = async (payload) => {
    created = payload;
    return { _id: 'user-id', ...payload };
  };
  try {
    const { response, forwardedError } = await invokeRegister({ ownerName: ' Owner ', shopName: ' Shop ', email: ' OWNER@Example.com ', phone: ' 123 ', password: 'correct horse battery staple' });
    assert.equal(forwardedError, undefined);
    assert.equal(response.statusCode, 201);
    assert.equal(created.email, 'owner@example.com');
    assert.equal(created.ownerName, 'Owner');
    assert.equal(await bcrypt.compare('correct horse battery staple', created.passwordHash), true);
    assert.equal(Object.hasOwn(response.body.data, 'passwordHash'), false);
    assert.ok(response.cookieValue?.value);
    assert.equal(response.cookieValue.options.httpOnly, true);
  } finally {
    User.exists = originals.exists;
    User.create = originals.create;
  }
});

test('registration returns 409 for existing accounts and duplicate key races', async () => {
  const originals = { exists: User.exists, create: User.create };
  try {
    User.exists = async () => ({ _id: 'existing' });
    const existing = await invokeRegister({ ownerName: 'Owner', shopName: 'Shop', email: 'owner@example.com', phone: '123', password: 'password-123' });
    assert.equal(existing.response.statusCode, 409);

    User.exists = async () => null;
    User.create = async () => { const error = new Error('duplicate'); error.code = 11000; throw error; };
    const race = await invokeRegister({ ownerName: 'Owner', shopName: 'Shop', email: 'owner@example.com', phone: '123', password: 'password-123' });
    assert.equal(race.response.statusCode, 409);
  } finally {
    User.exists = originals.exists;
    User.create = originals.create;
  }
});

test('registration maps Mongoose validation failures to 400 and forwards unexpected failures', async () => {
  const originals = { exists: User.exists, create: User.create };
  try {
    User.exists = async () => null;
    User.create = async () => {
      const error = new Error('bad document');
      error.name = 'ValidationError';
      error.errors = { ownerName: { message: 'Owner name is required.' } };
      throw error;
    };
    const validation = await invokeRegister({ ownerName: 'Owner', shopName: 'Shop', email: 'owner@example.com', phone: '123', password: 'password-123' });
    assert.equal(validation.response.statusCode, 400);
    assert.match(validation.response.body.message, /Owner name/);

    User.create = async () => { throw new Error('database unavailable'); };
    const unexpected = await invokeRegister({ ownerName: 'Owner', shopName: 'Shop', email: 'owner@example.com', phone: '123', password: 'password-123' });
    assert.equal(unexpected.forwardedError.message, 'database unavailable');
  } finally {
    User.exists = originals.exists;
    User.create = originals.create;
  }
});
