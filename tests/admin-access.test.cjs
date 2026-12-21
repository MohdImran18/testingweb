'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getAdminAccess } = require('../server/admin-access');

test('super admin receives lead, content and user-administration capabilities', () => {
  assert.deepEqual(getAdminAccess('super_admin'), {
    canLeads: true, canContent: true, isSuper: true
  });
});

test('sales role receives lead access only', () => {
  assert.deepEqual(getAdminAccess('sales'), {
    canLeads: true, canContent: false, isSuper: false
  });
});

test('marketing role receives content access only', () => {
  assert.deepEqual(getAdminAccess('marketing'), {
    canLeads: false, canContent: true, isSuper: false
  });
});

test('unknown, missing and malformed roles fail closed', () => {
  for (const role of ['admin', 'user', '', null, undefined, 123, {}]) {
    assert.deepEqual(getAdminAccess(role), {
      canLeads: false, canContent: false, isSuper: false
    });
  }
});

test('returned capability map cannot be mutated', () => {
  const access = getAdminAccess('sales');
  assert.equal(Object.isFrozen(access), true);
  assert.throws(() => { access.canContent = true; }, TypeError);
  assert.equal(getAdminAccess('sales').canContent, false);
});
