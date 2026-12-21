'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedAdminMutation } = require('../server/admin-csrf');

const base = {
  method: 'POST',
  pathname: '/api/admin/leads',
  headers: { host: 'clearbot.org', origin: 'https://clearbot.org' }
};

test('allows same-origin admin mutations', () => {
  assert.equal(isAllowedAdminMutation(base), true);
  assert.equal(isAllowedAdminMutation({
    ...base,
    headers: { host: 'clearbot.org', referer: 'https://clearbot.org/admin' }
  }), true);
});

test('rejects cross-origin, malformed and opaque origins', () => {
  for (const origin of ['https://attacker.example', 'null', 'javascript:alert(1)', 'not a url']) {
    assert.equal(isAllowedAdminMutation({ ...base, headers: { host: 'clearbot.org', origin } }), false);
  }
});

test('rejects browser requests marked cross-site even without Origin', () => {
  assert.equal(isAllowedAdminMutation({
    ...base,
    headers: { host: 'clearbot.org', 'sec-fetch-site': 'cross-site' }
  }), false);
});

test('allows safe methods and non-admin routes without origin checks', () => {
  assert.equal(isAllowedAdminMutation({ ...base, method: 'GET', headers: { host: 'clearbot.org', origin: 'https://attacker.example' } }), true);
  assert.equal(isAllowedAdminMutation({ ...base, pathname: '/api/enquiries', headers: { host: 'clearbot.org', origin: 'https://attacker.example' } }), true);
});

test('allows same-origin requests with a port only when host authority matches', () => {
  assert.equal(isAllowedAdminMutation({ ...base, headers: { host: 'clearbot.org:3000', origin: 'https://clearbot.org:3000' } }), true);
  assert.equal(isAllowedAdminMutation({ ...base, headers: { host: 'clearbot.org', origin: 'https://clearbot.org:3000' } }), false);
});

test('allows headerless non-browser integrations for backward compatibility', () => {
  assert.equal(isAllowedAdminMutation({ ...base, headers: { host: 'clearbot.org' } }), true);
});
