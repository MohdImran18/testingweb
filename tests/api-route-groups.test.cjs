'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ROUTE_GROUPS, resolveApiRouteGroup } = require('../server/routes/route-groups');

test('API route inventory has unique names and callable matchers', () => {
  const names = ROUTE_GROUPS.map(group => group.name);
  assert.equal(new Set(names).size, names.length);
  for (const group of ROUTE_GROUPS) assert.equal(typeof group.match, 'function');
});

test('specific route groups win before broad fallback groups', () => {
  const cases = [
    ['/api/health', 'health'],
    ['/api/enquiries', 'enquiries'],
    ['/api/admin/auth/login', 'auth'],
    ['/api/admin/auth/me', 'auth'],
    ['/api/admin/site-images', 'site-images'],
    ['/api/public/site-images', 'site-images'],
    ['/api/admin/uploads', 'uploads'],
    ['/api/uploads/file-123', 'uploads'],
    ['/api/admin/client-partners', 'client-partners'],
    ['/api/admin/client-partners/import-originals', 'client-partners'],
    ['/api/admin/leads', 'leads'],
    ['/api/admin/leads/lead-1', 'leads'],
    ['/api/admin/projects', 'projects'],
    ['/api/admin/projects/project-1', 'projects'],
    ['/api/admin/blogs', 'blogs'],
    ['/api/admin/categories', 'blogs'],
    ['/api/admin/seo', 'seo'],
    ['/api/public/seo', 'seo'],
    ['/api/public/blogs', 'public-content'],
    ['/api/public/blog/example-post', 'public-content'],
    ['/api/admin/users', 'users'],
    ['/api/admin/users/user-1', 'users'],
    ['/api/admin/dashboard', 'admin-system'],
  ];
  for (const [pathname, expected] of cases) assert.equal(resolveApiRouteGroup(pathname), expected, pathname);
});

test('route resolver handles non-API and unmatched paths explicitly', () => {
  assert.equal(resolveApiRouteGroup('/admin'), null);
  assert.equal(resolveApiRouteGroup('api/admin/leads'), null);
  assert.equal(resolveApiRouteGroup('/api/not-yet-mapped'), 'unmatched');
  assert.equal(resolveApiRouteGroup(null), null);
});
