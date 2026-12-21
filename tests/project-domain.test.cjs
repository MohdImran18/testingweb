'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createProjectDomain } = require('../server/project-domain');

let nextId = 0;
const timestamp = '2026-12-21T11:00:00.000Z';
const domain = createProjectDomain({
  clean: (value, max = 1000) => String(value ?? '').trim().slice(0, max),
  safeSlug: value => String(value ?? '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  safeContentUrl: value => value ? String(value).trim() : '',
  randomUUID: () => `project-test-${++nextId}`,
  now: () => timestamp
});

test('project creation maps bounded content, URLs, status and audit metadata', () => {
  const project = domain.createProjectRecord({
    body: { location: '  Manila ', category: 'River cleanup', summary: 'x'.repeat(1300), image: '/image.jpg', videoUrl: 'https://video.test/v', detailUrl: '/case-study' },
    title: 'River Project', slug: 'river-project', status: 'published', createdBy: 'admin@example.test'
  });
  assert.equal(project.id, 'project-test-1');
  assert.equal(project.title, 'River Project');
  assert.equal(project.slug, 'river-project');
  assert.equal(project.location, 'Manila');
  assert.equal(project.summary.length, 1200);
  assert.equal(project.image, '/image.jpg');
  assert.equal(project.status, 'published');
  assert.equal(project.createdAt, timestamp);
  assert.equal(project.updatedAt, timestamp);
  assert.equal(project.createdBy, 'admin@example.test');
});

test('project update only maps supported fields and preserves unrelated metadata', () => {
  const current = { id: 'p-1', title: 'Old', slug: 'old', status: 'draft', createdBy: 'admin', createdAt: 'yesterday', privateMeta: { keep: true } };
  const updated = domain.normalizeProjectUpdate({
    title: 'New', slug: 'New Project', status: 'published', image: '/new.jpg',
    id: 'tamper', createdBy: 'attacker', privateMeta: { overwrite: true }
  }, current);
  assert.equal(updated.id, 'p-1');
  assert.equal(updated.createdBy, 'admin');
  assert.equal(updated.createdAt, 'yesterday');
  assert.deepEqual(updated.privateMeta, { keep: true });
  assert.equal(updated.title, 'New');
  assert.equal(updated.slug, 'new-project');
  assert.equal(updated.status, 'published');
  assert.equal(updated.image, '/new.jpg');
});

test('project update preserves existing slug when omitted and maps unknown status to draft', () => {
  const updated = domain.normalizeProjectUpdate({ status: 'unexpected' }, { id: 'p-2', slug: 'existing', status: 'published' });
  assert.equal(updated.slug, 'existing');
  assert.equal(updated.status, 'draft');
});

test('project domain rejects missing runtime dependencies', () => {
  assert.throws(() => createProjectDomain({ clean: () => '' }), /requires clean, safeSlug, safeContentUrl, randomUUID and now/);
});
