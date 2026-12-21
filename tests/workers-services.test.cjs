'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const { createWorkerSessionService, createD1RateLimiter, createWorkerEmailService } = require('../server/workers-services.cjs');

const secret = 'worker-test-secret-with-at-least-thirty-two-characters';

test('Worker Web Crypto sessions sign and verify the existing HMAC token shape', async () => {
  let now = 1_000_000;
  const service = createWorkerSessionService({ crypto: webcrypto, secret, ttlMs: 5000, now: () => now });
  const token = await service.signSession('admin-7');
  assert.equal(token.split('.').length, 2);
  assert.equal(await service.verifySession(token), 'admin-7');
  assert.equal(await service.verifySession(token + 'tampered'), null);
  assert.equal(await service.verifySession('not-a-token'), null);
  now += 5001;
  assert.equal(await service.verifySession(token), null);
});

test('Worker session service rejects missing or weak secrets', () => {
  assert.throws(() => createWorkerSessionService({ crypto: webcrypto, secret: 'short' }), /at least 32 characters/);
});

test('D1 rate limiter hashes identities and enforces atomic window counts', async () => {
  const counts = new Map();
  const db = { prepare(sql) { return { bind(...values) { return { first: async () => { assert.match(sql, /ON CONFLICT/); const key = values[0] + ':' + values[1]; const count = (counts.get(key) || 0) + 1; counts.set(key, count); return { hit_count: count }; } }; } }; } };
  const limiter = createD1RateLimiter({ db, now: () => 12_345 });
  assert.deepEqual(await limiter.consume('login', 'user@example.test', 2, 10_000), { allowed: true, remaining: 1, resetAt: 20_000 });
  assert.equal((await limiter.consume('login', 'user@example.test', 2, 10_000)).allowed, true);
  assert.equal((await limiter.consume('login', 'user@example.test', 2, 10_000)).allowed, false);
  assert.equal((await limiter.consume('lead', 'user@example.test', 2, 10_000)).allowed, true);
});

test('D1 rate limiter validates parameters and supports stale-window cleanup', async () => {
  let cleanupSql = '';
  const db = { prepare(sql) { cleanupSql = sql; return { bind(value) { return { run: async () => ({ meta: { changes: value > 0 ? 3 : 0 } }) }; } }; } };
  const limiter = createD1RateLimiter({ db, now: () => 50_000 });
  await assert.rejects(() => limiter.consume('login', 'id', 0, 1000), /positive values/);
  assert.equal(await limiter.cleanup(10_000), 3);
  assert.match(cleanupSql, /DELETE FROM request_rate_limits/);
});

test('Worker email adapter emits escaped enquiry content through injected provider', async () => {
  let message;
  const service = createWorkerEmailService({ sendEmail: async payload => { message = payload; }, notifyTo: 'ops@example.test', from: 'noreply@example.test' });
  assert.equal(await service.sendEnquiryEmail({ id: 'lead-12345678', fullName: '<Customer>', comments: 'A & B' }), true);
  assert.equal(message.to, 'ops@example.test');
  assert.match(message.subject, /lead-123/);
  assert.match(message.html, /&lt;Customer&gt;/);
  assert.match(message.html, /A &amp; B/);
});

test('Worker email adapter safely reports missing provider', async () => {
  const service = createWorkerEmailService({ sendEmail: null, notifyTo: 'ops@example.test', from: 'noreply@example.test' });
  assert.equal(await service.sendEnquiryEmail({ id: 'lead-1' }), false);
});
