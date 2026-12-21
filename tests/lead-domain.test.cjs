'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLeadDomain } = require('../server/lead-domain');

let id = 0;
const fixedTime = '2026-12-21T10:00:00.000Z';
const domain = createLeadDomain({
  clean: (value, max = 1000) => String(value ?? '').trim().slice(0, max),
  randomUUID: () => `test-id-${++id}`,
  now: () => fixedTime,
});

 test('lead creation preserves field normalization, defaults and bounded form fields', () => {
  const lead = domain.leadFromPayload({
    name: '  Asha Rao ', email: ' ASHA@EXAMPLE.COM ', phone: ' 123456 ', consent: true,
    message: 'River cleanup', cleaningNeeds: ['Weeds', 'Trash'],
    formFields: Object.fromEntries(Array.from({ length: 45 }, (_, i) => [`field-${i}`, `value-${i}`])),
  }, 'manual');
  assert.equal(lead.id, 'test-id-1');
  assert.equal(lead.createdAt, fixedTime);
  assert.equal(lead.updatedAt, fixedTime);
  assert.equal(lead.fullName, 'Asha Rao');
  assert.equal(lead.email, 'asha@example.com');
  assert.equal(lead.consent, true);
  assert.equal(lead.useCase, 'River cleanup');
  assert.equal(lead.source, 'manual');
  assert.equal(lead.status, 'new');
  assert.equal(lead.emailNotification, 'pending');
  assert.equal(Object.keys(lead.formFields).length, 40);
  assert.deepEqual(lead.cleaningNeeds, ['Weeds', 'Trash']);
});

test('lead update only changes allowed fields and preserves existing private data', () => {
  const current = { id: 'lead-1', fullName: 'Old name', status: 'new', notes: [{ text: 'existing' }], formFields: { keep: true } };
  const updated = domain.normalizeLeadUpdate({ fullName: 'New name', status: 'qualified', id: 'tamper', formFields: { replace: true } }, current);
  assert.equal(updated.fullName, 'New name');
  assert.equal(updated.status, 'qualified');
  assert.equal(updated.id, 'lead-1');
  assert.deepEqual(updated.formFields, { keep: true });
  assert.deepEqual(updated.notes, [{ text: 'existing' }]);
  assert.equal(updated.updatedAt, fixedTime);
});

test('lead update appends an attributed note and applies existing field length limits', () => {
  const updated = domain.normalizeLeadUpdate({ useCase: 'x'.repeat(6000), note: 'Follow up', noteBy: '  Sales User  ' }, { id: 'lead-2' });
  assert.equal(updated.useCase.length, 5000);
  assert.deepEqual(updated.notes, [{ id: 'test-id-2', text: 'Follow up', createdAt: fixedTime, by: 'Sales User' }]);
});

test('lead domain rejects missing runtime dependencies', () => {
  assert.throws(() => createLeadDomain({ clean: () => '' }), /requires clean, randomUUID and now/);
});
