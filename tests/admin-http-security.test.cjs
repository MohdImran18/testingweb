'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { createAuthService } = require('../server/auth');
const { createAdminRequestGuard } = require('../server/admin-request-guard');
const { getAdminAccess } = require('../server/admin-access');
const { isAllowedAdminMutation } = require('../server/admin-csrf');

async function withApi(handlerOrServer, run) {
  const server = typeof handlerOrServer === 'function' ? http.createServer(handlerOrServer) : handlerOrServer;
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try { await run(`http://127.0.0.1:${port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

function makeHarness() {
  const users = new Map([
    ['super', { id: 'super', email: 'super@example.com', name: 'Super', role: 'super_admin', active: true, sessionVersion: 0 }],
    ['sales', { id: 'sales', email: 'sales@example.com', name: 'Sales', role: 'sales', active: true, sessionVersion: 0 }],
    ['marketing', { id: 'marketing', email: 'marketing@example.com', name: 'Marketing', role: 'marketing', active: true, sessionVersion: 0 }],
    ['unknown', { id: 'unknown', email: 'unknown@example.com', name: 'Unknown', role: 'unknown', active: true, sessionVersion: 0 }],
  ]);
  const json = (res, status, payload) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(payload));
  };
  const auth = createAuthService({
    crypto, scrypt: promisify(crypto.scrypt), SESSION_TTL: 60_000,
    sessionSecret: 'integration-test-secret',
    json,
    getRecord: async (_collection, id) => users.get(id) || null,
    putRecord: async () => {},
  });
  const guard = createAdminRequestGuard({ isAllowedAdminMutation, requireUser: auth.requireUser, json });
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (!guard.checkMutation(req, res, pathname, req.method)) return;
    if (pathname !== '/api/admin/leads' && pathname !== '/api/admin/settings') return json(res, 404, { error: 'Not found' });
    const user = await guard.authenticate(req, res);
    if (!user) return;
    const access = getAdminAccess(user.role);
    if (pathname === '/api/admin/leads' && !access.canLeads) return json(res, 403, { error: 'Leads permission required.' });
    if (pathname === '/api/admin/settings' && !access.isSuper) return json(res, 403, { error: 'Super Admin permission required.' });
    return json(res, 200, { ok: true, role: user.role });
  });
  return { server, auth };
}

test('HTTP admin API rejects unauthenticated requests and cross-origin mutations', async () => {
  const { server } = makeHarness();
  await withApi(server, async base => {
    const unauthenticated = await fetch(base + '/api/admin/leads');
    assert.equal(unauthenticated.status, 401);

    const crossOrigin = await fetch(base + '/api/admin/leads', {
      method: 'POST',
      headers: { origin: 'https://attacker.example', host: new URL(base).host, 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(crossOrigin.status, 403);
    assert.equal((await crossOrigin.json()).error, 'Cross-origin admin request rejected.');
  });
});

test('HTTP admin API enforces the live role matrix for leads and settings', async () => {
  const { server, auth } = makeHarness();
  await withApi(server, async base => {
    async function request(userId, path) {
      const token = auth.signSession(userId, 0);
      return fetch(base + path, { headers: { cookie: `cb_admin_session=${encodeURIComponent(token)}` } });
    }
    assert.equal((await request('super', '/api/admin/leads')).status, 200);
    assert.equal((await request('super', '/api/admin/settings')).status, 200);
    assert.equal((await request('sales', '/api/admin/leads')).status, 200);
    assert.equal((await request('sales', '/api/admin/settings')).status, 403);
    assert.equal((await request('marketing', '/api/admin/leads')).status, 403);
    assert.equal((await request('marketing', '/api/admin/settings')).status, 403);
    assert.equal((await request('unknown', '/api/admin/leads')).status, 403);
    assert.equal((await request('unknown', '/api/admin/settings')).status, 403);
  });
});

test('HTTP admin API revokes stale sessions and honors account deactivation', async () => {
  const { server, auth } = makeHarness();
  await withApi(server, async base => {
    const token = auth.signSession('sales', 0);
    const cookie = `cb_admin_session=${encodeURIComponent(token)}`;
    const initial = await fetch(base + '/api/admin/leads', { headers: { cookie } });
    assert.equal(initial.status, 200);

    // Session revocation is represented by the current stored session version.
    // This test uses the same signed token against a second guard backed by a changed user record.
    const revokedAuth = createAuthService({
      crypto, scrypt: promisify(crypto.scrypt), SESSION_TTL: 60_000,
      sessionSecret: 'integration-test-secret', json: (res, status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(payload));
      },
      getRecord: async () => ({ id: 'sales', active: false, role: 'sales', sessionVersion: 1 }),
      putRecord: async () => {},
    });
    const revokedGuard = createAdminRequestGuard({
      isAllowedAdminMutation, requireUser: revokedAuth.requireUser,
      json: (res, status, payload) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(payload)); },
    });
    const revokedServer = http.createServer(async (req, res) => {
      if (!revokedGuard.checkMutation(req, res, '/api/admin/leads', req.method)) return;
      if (!await revokedGuard.authenticate(req, res)) return;
      res.writeHead(200); res.end('unexpected');
    });
    await withApi(revokedServer, async revokedBase => {
      const response = await fetch(revokedBase + '/api/admin/leads', { headers: { cookie } });
      assert.equal(response.status, 401);
    });
  });
});
