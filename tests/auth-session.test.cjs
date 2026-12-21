'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { createAuthService } = require('../server/auth');

function makeAuth() {
  const records = new Map();
  const responses = [];
  const auth = createAuthService({
    crypto,
    scrypt: promisify(crypto.scrypt),
    SESSION_TTL: 60_000,
    sessionSecret: 'test-only-session-secret',
    json: (_res, status, payload) => responses.push({ status, payload }),
    getRecord: async (_collection, id) => records.get(id) || null,
    putRecord: async (_collection, record) => records.set(record.id, record),
  });
  return { auth, records, responses };
}

test('signed session verifies and returns its subject', () => {
  const { auth } = makeAuth();
  const token = auth.signSession('admin-123');
  assert.equal(auth.verifySession(token), 'admin-123');
});

test('session verifier rejects tampering and extra token segments', () => {
  const { auth } = makeAuth();
  const token = auth.signSession('admin-123');
  const [payload, signature] = token.split('.');
  assert.equal(auth.verifySession(`${payload}.${signature.slice(0, -1)}x`), null);
  assert.equal(auth.verifySession(`${token}.extra`), null);
  assert.equal(auth.verifySession(`.${signature}`), null);
  assert.equal(auth.verifySession('not-a-session'), null);
});

test('session verifier rejects malformed signed payload claims', () => {
  const { auth } = makeAuth();
  const signPayload = value => {
    const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
    const signature = crypto.createHmac('sha256', 'test-only-session-secret').update(payload).digest('base64url');
    return `${payload}.${signature}`;
  };
  assert.equal(auth.verifySession(signPayload({ exp: Date.now() + 60_000 })), null);
  assert.equal(auth.verifySession(signPayload({ sub: '', exp: Date.now() + 60_000 })), null);
  assert.equal(auth.verifySession(signPayload({ sub: 'admin', exp: '9999999999999' })), null);
  assert.equal(auth.verifySession(signPayload([])), null);
});

test('expired signed sessions are rejected', () => {
  const { auth } = makeAuth();
  const originalNow = Date.now;
  try {
    Date.now = () => 1_000;
    const token = auth.signSession('admin-123');
    Date.now = () => 62_000;
    assert.equal(auth.verifySession(token), null);
  } finally {
    Date.now = originalNow;
  }
});

test('cookie parser tolerates malformed escapes without breaking valid cookies', () => {
  const { auth } = makeAuth();
  const parsed = auth.cookies({ headers: { cookie: 'other=%E0%A4%A; cb_admin_session=abc%2Edef' } });
  assert.equal(parsed.other, '%E0%A4%A');
  assert.equal(parsed.cb_admin_session, 'abc.def');
});

test('session token carries a non-negative session version', () => {
  const { auth } = makeAuth();
  const token = auth.signSession('admin-123', 4);
  assert.deepEqual(auth.verifySessionDetails(token), {
    userId: 'admin-123',
    sessionVersion: 4,
    exp: auth.verifySessionDetails(token).exp
  });
  assert.equal(auth.verifySession('admin-123.invalid'), null);
});

test('requireUser rejects sessions invalidated by password or account changes', async () => {
  const { auth, records, responses } = makeAuth();
  records.set('admin-123', { id: 'admin-123', active: true, role: 'super_admin', sessionVersion: 2 });
  const req = { headers: { cookie: `cb_admin_session=${encodeURIComponent(auth.signSession('admin-123', 2))}` } };
  const res = { };
  assert.equal((await auth.requireUser(req, res)).id, 'admin-123');
  records.get('admin-123').sessionVersion = 3;
  assert.equal(await auth.requireUser(req, res), null);
  assert.equal(responses.at(-1).status, 401);
});

test('requireUser rejects inactive users and enforces current roles', async () => {
  const { auth, records, responses } = makeAuth();
  records.set('admin-123', { id: 'admin-123', active: false, role: 'sales', sessionVersion: 0 });
  const req = { headers: { cookie: `cb_admin_session=${encodeURIComponent(auth.signSession('admin-123', 0))}` } };
  assert.equal(await auth.requireUser(req, {}, ['sales']), null);
  assert.equal(responses.at(-1).status, 401);
  records.get('admin-123').active = true;
  assert.equal(await auth.requireUser(req, {}, ['super_admin']), null);
  assert.equal(responses.at(-1).status, 403);
});
