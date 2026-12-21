'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDashboardSummary } = require('../server/admin-dashboard');

const fixedNow = new Date('2026-12-21T10:30:00.000Z');

test('dashboard summary preserves totals, status counts and UTC today count', () => {
  const leads = [
    { id: '1', status: 'new', createdAt: '2026-12-21T01:00:00.000Z' },
    { id: '2', status: 'qualified', createdAt: '2026-12-21T09:00:00.000Z' },
    { id: '3', createdAt: '2026-12-20T23:59:59.000Z' },
  ];
  const blogs = [{ status: 'published' }, { status: 'draft' }, { status: 'published' }, { status: 'scheduled' }];
  assert.deepEqual(buildDashboardSummary({ leads, blogs, canLeads: true, canContent: true, now: fixedNow }), {
    totalLeads: 3,
    newToday: 2,
    statuses: { new: 2, qualified: 1 },
    totalBlogs: 4,
    publishedBlogs: 2,
    drafts: 1,
    recentLeads: leads,
  });
});

test('dashboard summary hides all lead metrics for users without lead access', () => {
  const result = buildDashboardSummary({ leads: [{ id: 'private', status: 'new', createdAt: '2026-12-21T10:00:00.000Z' }], blogs: [], canLeads: false, canContent: true, now: fixedNow });
  assert.deepEqual(result.recentLeads, []);
  assert.equal(result.totalLeads, 0);
  assert.equal(result.newToday, 0);
  assert.deepEqual(result.statuses, {});
});

test('dashboard recent leads omit private notes and raw form fields and cap at eight', () => {
  const leads = Array.from({ length: 10 }, (_, index) => ({
    id: String(index), notes: [{ text: 'private' }], formFields: { internal: 'private' }, fullName: `Lead ${index}`,
  }));
  const result = buildDashboardSummary({ leads, blogs: [], canLeads: true, now: fixedNow });
  assert.equal(result.recentLeads.length, 8);
  assert.equal(result.recentLeads[0].id, '0');
  assert.equal('notes' in result.recentLeads[0], false);
  assert.equal('formFields' in result.recentLeads[0], false);
});

test('dashboard summary hides content metrics from users without content access', () => {
  const result = buildDashboardSummary({ leads: [{ id: 'lead-1' }], blogs: [{ status: 'published' }, { status: 'draft' }], canLeads: true, canContent: false, now: fixedNow });
  assert.equal(result.totalBlogs, 0);
  assert.equal(result.publishedBlogs, 0);
  assert.equal(result.drafts, 0);
});
