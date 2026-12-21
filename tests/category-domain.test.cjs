'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCategoryRecord } = require('../server/category-domain');

test('category creation maps name, normalized slug and creation metadata', () => {
  const create = createCategoryRecord({
    clean: (value, max) => String(value ?? '').trim().slice(0, max),
    safeSlug: value => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    randomUUID: () => 'category-1',
    now: () => '2026-12-21T12:00:00.000Z'
  });
  assert.deepEqual(create({ body: {}, name: '  Water Cleanup  ', slug: 'Water Cleanup' }), {
    id: 'category-1', name: 'Water Cleanup', slug: 'water-cleanup', createdAt: '2026-12-21T12:00:00.000Z'
  });
});

test('category domain rejects missing runtime dependencies', () => {
  assert.throws(() => createCategoryRecord({ clean: () => '' }), /requires clean, safeSlug, randomUUID and now/);
});
