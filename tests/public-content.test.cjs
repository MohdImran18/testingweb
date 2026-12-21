'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { projectPublicRecord, blogPublicRecord } = require('../server/public-content');

test('public project response uses an allowlist and excludes internal metadata', () => {
  const result = projectPublicRecord({
    id: 'project-1', title: 'River cleanup', slug: 'river-cleanup',
    location: 'India', category: 'Water', summary: 'Cleanup project',
    image: '/api/uploads/image-1', videoUrl: '', detailUrl: '/projects/river-cleanup',
    status: 'published', createdAt: '2026-01-01', updatedAt: '2026-01-02',
    internalNotes: 'private', passwordHash: 'secret', createdBy: 'admin@example.com',
    sessionVersion: 7, privateCustomerData: { email: 'private@example.com' },
  });
  assert.deepEqual(Object.keys(result), [
    'id', 'title', 'slug', 'location', 'category', 'summary',
    'image', 'videoUrl', 'detailUrl', 'status', 'createdAt', 'updatedAt',
  ]);
  assert.equal('internalNotes' in result, false);
  assert.equal('passwordHash' in result, false);
  assert.equal('privateCustomerData' in result, false);
});

test('public blog list omits body content and unknown/private fields', () => {
  const result = blogPublicRecord({
    id: 'blog-1', title: 'Waterways', slug: 'waterways', excerpt: 'Summary',
    content: '<p>Full article</p>', featuredImage: '/api/uploads/image-2',
    imageAlt: 'River', category: 'News', tags: ['water'], author: 'Editor',
    status: 'published', publishAt: '2026-01-01', createdAt: '2026-01-01',
    updatedAt: '2026-01-02', seo: { title: 'SEO title', ogImage: '/og.png', privateToken: 'secret' },
    internalNotes: 'private', passwordHash: 'secret', moderationNotes: 'private',
  });
  assert.equal('content' in result, false);
  assert.equal('internalNotes' in result, false);
  assert.equal('passwordHash' in result, false);
  assert.deepEqual(result.seo, { title: 'SEO title', ogImage: '/og.png' });
});

test('public blog detail includes sanitized content and only public SEO fields', () => {
  const result = blogPublicRecord({
    id: 'blog-2', title: 'Clean rivers', slug: 'clean-rivers',
    content: '<script>alert(1)</script><p>Safe</p>',
    seo: { description: 'Description', robots: 'index,follow', internalFlag: true },
    internalNotes: 'private', privateKey: 'secret',
  }, { includeContent: true, sanitizeHtml: value => value.replace(/<script>[\\s\\S]*?<\\/script>/gi, '') });
  assert.equal(result.content, '<p>Safe</p>');
  assert.deepEqual(result.seo, { description: 'Description', robots: 'index,follow' });
  assert.equal('internalNotes' in result, false);
  assert.equal('privateKey' in result, false);
});

test('invalid records and non-object SEO metadata fail closed', () => {
  assert.deepEqual(projectPublicRecord(null), {});
  assert.deepEqual(blogPublicRecord({ id: 'x', seo: 'private' }).seo, {});
  assert.deepEqual(blogPublicRecord({ id: 'x', seo: ['private'] }).seo, {});
});
