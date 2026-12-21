'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { filterAdminLeads } = require('../server/admin-leads');

const leads = [
  { id: '1', status: 'new', fullName: 'Asha Rao', email: 'asha@example.com', company: 'River Labs', country: 'India', phone: '+91 111' },
  { id: '2', status: 'qualified', fullName: 'Bilal Khan', email: 'bilal@example.com', company: 'Blue Water', country: 'UAE', phone: '+971 222' },
  { id: '3', status: 'new', fullName: 'Chen Li', email: 'chen@example.com', company: 'Clean Rivers', country: 'Singapore', phone: '+65 333' },
];

test('lead list status filter preserves exact status matching and all-status behavior', () => {
  assert.deepEqual(filterAdminLeads(leads, { status: 'new' }).map(lead => lead.id), ['1', '3']);
  assert.deepEqual(filterAdminLeads(leads, { status: 'all' }), leads);
  assert.deepEqual(filterAdminLeads(leads).map(lead => lead.id), ['1', '2', '3']);
});

test('lead list text search is case-insensitive across existing searchable fields', () => {
  for (const query of ['ASHA', 'BILAL@EXAMPLE.COM', 'blue water', 'singapore', '+91 111']) {
    assert.equal(filterAdminLeads(leads, { query }).length, 1, query);
  }
});

test('lead list filters can be combined and tolerate empty searchable values', () => {
  const records = [...leads, { id: '4', status: 'new', fullName: null, email: null, company: null, country: null, phone: null }];
  assert.deepEqual(filterAdminLeads(records, { status: 'new', query: 'clean' }).map(lead => lead.id), ['3']);
  assert.deepEqual(filterAdminLeads(records, { query: 'not-found' }), []);
});
