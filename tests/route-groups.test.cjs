'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveApiRouteGroup } = require('../server/routes/route-groups');

test('classifies public and health endpoints', () => {
  assert.equal(resolveApiRouteGroup('/api/health'), 'health');
  assert.equal(resolveApiRouteGroup('/api/public/projects'), 'public-content');
  assert.equal(resolveApiRouteGroup('/api/public/seo'), 'public-content');
});

test('classifies admin feature endpoints and dynamic IDs', () => {
  assert.equal(resolveApiRouteGroup('/api/admin/leads'), 'leads');
  assert.equal(resolveApiRouteGroup('/api/admin/leads/lead-123'), 'leads');
  assert.equal(resolveApiRouteGroup('/api/admin/projects/project-123'), 'projects');
  assert.equal(resolveApiRouteGroup('/api/admin/site-images'), 'site-images');
  assert.equal(resolveApiRouteGroup('/api/admin/auth/login'), 'auth');
});

test('does not classify non-API paths as API routes', () => {
  assert.equal(resolveApiRouteGroup('/about.html'), null);
  assert.equal(resolveApiRouteGroup('/api/not-yet-implemented'), 'unmatched');
});
