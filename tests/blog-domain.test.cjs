'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createBlogDomain } = require('../server/blog-domain');

let id = 0;
let tick = 0;
const times = ['2026-12-21T11:00:00.000Z', '2026-12-21T11:01:00.000Z', '2026-12-21T11:02:00.000Z'];
const domain = createBlogDomain({
  clean: (value, max = 1000) => String(value ?? '').trim().slice(0, max),
  safeSlug: value => String(value ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  sanitizeHtml: value => String(value ?? '').replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ''),
  safeContentUrl: value => value ? String(value).trim() : '',
  randomUUID: () => `blog-test-${++id}`,
  now: () => times[Math.min(tick++, times.length - 1)]
});

test('blog creation preserves content mapping, sanitization, defaults and caps', () => {
  const blog = domain.createBlogRecord({
    body: { excerpt: '  Short ', content: '<p>safe</p><script>alert(1)</script>', featuredImage: '/cover.jpg', imageAlt: 'Cover', category: 'News', tags: Array.from({ length: 25 }, (_, i) => `tag-${i}`), author: '', seo: { title: 'SEO' } },
    title: 'Clearbot Update', slug: 'clearbot-update', status: 'published', defaultAuthor: 'Admin'
  });
  assert.equal(blog.id, 'blog-test-1');
  assert.equal(blog.excerpt, 'Short');
  assert.equal(blog.content, '<p>safe</p>');
  assert.equal(blog.featuredImage, '/cover.jpg');
  assert.equal(blog.tags.length, 20);
  assert.equal(blog.author, 'Admin');
  assert.equal(blog.status, 'published');
  assert.equal(blog.publishAt, times[0]);
  assert.equal(blog.createdAt, times[0]);
  assert.equal(blog.updatedAt, times[0]);
});

test('blog update sanitizes content and protects IDs and creation metadata', () => {
  const current = { id: 'b-1', slug: 'old', status: 'draft', createdAt: 'yesterday', author: 'Editor', privateMeta: true };
  const updated = domain.normalizeBlogUpdate({
    id: 'tamper', createdAt: 'today', content: '<p>ok</p><script>bad()</script>',
    featuredImage: '/new.jpg', slug: 'New Blog', tags: ['a', 'b']
  }, current);
  assert.equal(updated.id, 'b-1');
  assert.equal(updated.createdAt, 'yesterday');
  assert.equal(updated.privateMeta, true);
  assert.equal(updated.content, '<p>ok</p>');
  assert.equal(updated.featuredImage, '/new.jpg');
  assert.equal(updated.slug, 'new-blog');
  assert.deepEqual(updated.tags, ['a', 'b']);
});

test('publishing a draft stamps publishAt while invalid statuses do not overwrite status', () => {
  const published = domain.normalizeBlogUpdate({ status: 'published' }, { id: 'b-2', status: 'draft', publishAt: '' });
  assert.equal(published.status, 'published');
  assert.equal(published.publishAt, times[2]);
  const unchanged = domain.normalizeBlogUpdate({ status: 'invalid' }, { id: 'b-3', status: 'scheduled' });
  assert.equal(unchanged.status, 'scheduled');
});

test('scheduled and draft creation keep explicit or empty publishAt', () => {
  const scheduled = domain.createBlogRecord({ body: { publishAt: '2027-01-01T10:00:00Z' }, title: 'T', slug: 't', status: 'scheduled', defaultAuthor: 'Admin' });
  assert.equal(scheduled.publishAt, '2027-01-01T10:00:00Z');
  const draft = domain.createBlogRecord({ body: {}, title: 'D', slug: 'd', status: 'draft', defaultAuthor: 'Admin' });
  assert.equal(draft.publishAt, '');
});

test('blog domain rejects missing runtime dependencies', () => {
  assert.throws(() => createBlogDomain({ clean: () => '' }), /requires clean, safeSlug, sanitizeHtml, safeContentUrl, randomUUID and now/);
});
