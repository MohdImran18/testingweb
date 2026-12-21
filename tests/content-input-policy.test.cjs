'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidContentSlug, isValidSeoPath } = require('../lib/content-input-policy.cjs');

test('content slugs accept canonical lowercase URL-safe segments', () => {
  for (const slug of ['clearbot', 'river-cleanup', 'case-study-2026', 'a1']) {
    assert.equal(isValidContentSlug(slug), true, slug);
  }
});

test('content slugs reject empty, noncanonical, oversized and path-like values', () => {
  for (const slug of ['', 'Uppercase', '-leading', 'trailing-', 'two--hyphens', 'with space', '../admin', 'a/b', 'a'.repeat(181)]) {
    assert.equal(isValidContentSlug(slug), false, slug);
  }
});

test('SEO paths accept root and safe site-relative paths', () => {
  for (const path of ['/', '/products', '/case-studies/river-cleanup', '/blog/2026-update']) {
    assert.equal(isValidSeoPath(path), true, path);
  }
});

test('SEO paths reject external, traversal, query, fragment and malformed encodings', () => {
  for (const path of ['https://example.com', '//example.com/path', '/../../admin', '/%2e%2e/admin', '/a\\b', '/search?q=x', '/page#section', '/bad%ZZ', '/a/../b', '/%2F%2Fevil']) {
    assert.equal(isValidSeoPath(path), false, path);
  }
});

test('SEO paths reject control characters and overlong values', () => {
  assert.equal(isValidSeoPath('/a\nadmin'), false);
  assert.equal(isValidSeoPath('/' + 'a'.repeat(300)), false);
});
