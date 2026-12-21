'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSeoRecord } = require('../server/seo-domain');

test('SEO record preserves page path, bounded metadata, robots default and updater', () => {
  const create = createSeoRecord({
    clean: (value, max) => String(value ?? '').trim().slice(0, max),
    now: () => '2026-12-21T12:00:00.000Z'
  });
  const record = create({
    body: { title: ' Title ', description: 'Description', robots: '', ogImage: 'x'.repeat(900) },
    pagePath: '/products', updatedBy: 'admin@example.test'
  });
  assert.equal(record.id, 'seo:/products');
  assert.equal(record.path, '/products');
  assert.equal(record.fields.title, 'Title');
  assert.equal(record.fields.robots, 'index,follow');
  assert.equal(record.fields.ogImage.length, 800);
  assert.equal(record.updatedAt, '2026-12-21T12:00:00.000Z');
  assert.equal(record.updatedBy, 'admin@example.test');
});

test('SEO domain rejects missing runtime dependencies', () => {
  assert.throws(() => createSeoRecord({ clean: () => '' }), /requires clean and now/);
});
