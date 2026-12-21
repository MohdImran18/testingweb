'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const { createContentApiController } = require('../server/content-api');
const { createJsonBodyReader } = require('../lib/json-body-reader.cjs');
const { createJsonObjectBodyReader } = require('../lib/json-object-body-reader.cjs');
const { createAuthService } = require('../server/auth');
const { createAdminRequestGuard } = require('../server/admin-request-guard');
const { getAdminAccess } = require('../server/admin-access');
const { isAllowedAdminMutation } = require('../server/admin-csrf');
const { createProjectDomain } = require('../server/project-domain');
const { createBlogDomain } = require('../server/blog-domain');
const { createCategoryRecord } = require('../server/category-domain');
const { createSeoRecord } = require('../server/seo-domain');
const sanitizeBlogHtml = require('../lib/blog-sanitizer.cjs');
const { projectPublicRecord, blogPublicRecord } = require('../server/public-content');

const clean = (value, max = 1000) => String(value ?? '').trim().slice(0, max);
const safeSlug = value => clean(value, 180).toLowerCase().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const safeContentUrl = value => {
  const url = clean(value, 1200);
  if (!url) return '';
  if (/^https?:\/\/[^\s<>"']+$/i.test(url)) return url;
  if (/^\/(?!\/)[^\s<>"']*$/.test(url)) return url;
  if (/^[a-z0-9][a-z0-9._/-]*(?:[?#][^<>"']*)?$/i.test(url)) return url;
  return '';
};

function createHarness() {
  const collections = new Map();
  for (const name of ['projects', 'blogs', 'categories', 'seo', 'activity', 'users']) {
    collections.set(name, new Map());
  }
  let sequence = 0;
  const nowValue = Date.parse('2026-12-21T10:00:00.000Z');
  const now = () => nowValue;
  const storageCalls = [];
  const records = name => collections.get(name);
  const storage = {
    listRecords: async name => [...records(name).values()],
    getRecord: async (name, id) => records(name).get(id) || null,
    putRecord: async (name, record) => {
      storageCalls.push(['put', name, record.id]);
      records(name).set(record.id, record);
    },
    createRecordIfUnique: async (name, record) => {
      const uniqueKey = name === 'seo' ? 'path' : 'slug';
      const duplicate = [...records(name).values()].some(item => item[uniqueKey] === record[uniqueKey]);
      if (duplicate || records(name).has(record.id)) return { created: false };
      records(name).set(record.id, record);
      storageCalls.push(['create', name, record.id]);
      return { created: true, record };
    },
    updateRecordIfUnique: async (name, record) => {
      const uniqueKey = 'slug';
      const duplicate = [...records(name).values()].some(item => item.id !== record.id && item[uniqueKey] === record[uniqueKey]);
      if (duplicate) return { updated: false };
      records(name).set(record.id, record);
      storageCalls.push(['update', name, record.id]);
      return { updated: true, record };
    },
    deleteRecord: async (name, id) => {
      storageCalls.push(['delete', name, id]);
      records(name).delete(id);
    }
  };

  const domains = {
    project: createProjectDomain({
      clean, safeSlug, safeContentUrl,
      randomUUID: () => 'project-' + (++sequence),
      now: () => new Date(now()).toISOString()
    }),
    blog: createBlogDomain({
      clean, safeSlug, sanitizeHtml, safeContentUrl,
      randomUUID: () => 'blog-' + (++sequence),
      now: () => new Date(now()).toISOString()
    }),
    category: createCategoryRecord({
      clean, safeSlug,
      randomUUID: () => 'category-' + (++sequence),
      now: () => new Date(now()).toISOString()
    }),
    seo: createSeoRecord({
      clean, now: () => new Date(now()).toISOString()
    })
  };

  const users = [
    { id: 'super-1', email: 'super@example.test', name: 'Super', role: 'super_admin', active: true, sessionVersion: 0 },
    { id: 'sales-1', email: 'sales@example.test', name: 'Sales', role: 'sales', active: true, sessionVersion: 0 },
    { id: 'marketing-1', email: 'marketing@example.test', name: 'Marketing', role: 'marketing', active: true, sessionVersion: 0 },
    { id: 'disabled-1', email: 'disabled@example.test', name: 'Disabled', role: 'marketing', active: false, sessionVersion: 0 }
  ];
  for (const user of users) records('users').set(user.id, user);

  const json = (res, status, payload) => {
    if (res.headersSent) return;
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    });
    res.end(JSON.stringify(payload));
  };
  const auth = createAuthService({
    crypto,
    scrypt: promisify(crypto.scrypt),
    SESSION_TTL: 60_000,
    sessionSecret: 'content-api-http-integration-secret',
    json,
    getRecord: storage.getRecord,
    putRecord: storage.putRecord
  });
  const requestGuard = createAdminRequestGuard({
    isAllowedAdminMutation,
    requireUser: auth.requireUser,
    json
  });
  const readObjectBody = createJsonObjectBodyReader(createJsonBodyReader(), 8 * 1024 * 1024);
  const contentApi = createContentApiController({
    ...storage,
    readObjectBody,
    json,
    clean,
    safeSlug,
    createProjectRecord: domains.project.createProjectRecord,
    normalizeProjectUpdate: domains.project.normalizeProjectUpdate,
    createBlogRecord: domains.blog.createBlogRecord,
    normalizeBlogUpdate: domains.blog.normalizeBlogUpdate,
    categoryDomain: domains.category,
    seoDomain: domains.seo,
    projectPublicRecord,
    blogPublicRecord,
    sanitizeBlogHtml,
    logActivity: async (user, action, entity, entityId, meta = {}) => {
      await storage.putRecord('activity', {
        id: 'activity-' + (++sequence),
        userId: user?.id || null,
        userEmail: user?.email || 'system',
        action, entity, entityId, meta
      });
    },
    now
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    try {
      if (!requestGuard.checkMutation(req, res, url.pathname, req.method)) return;
      if (await contentApi.handlePublic({ method: req.method, pathname: url.pathname, url, res })) return;
      if (url.pathname.startsWith('/api/admin/')) {
        const user = await requestGuard.authenticate(req, res);
        if (!user) return;
        const access = getAdminAccess(user.role);
        if (await contentApi.handleAdmin({
          method: req.method,
          pathname: url.pathname,
          req,
          res,
          user,
          canContent: access.canContent
        })) return;
      }
      json(res, 404, { error: 'Route not found.' });
    } catch (error) {
      if (!res.headersSent) {
        json(res, 500, { error: 'Unexpected integration-test API error.' });
      }
    }
  });

  return {
    server, auth, records, storageCalls,
    seed: (name, record) => records(name).set(record.id, record),
    get: (name, id) => records(name).get(id)
  };
}

async function withHarness(run) {
  const harness = createHarness();
  await new Promise((resolve, reject) => {
    harness.server.once('error', reject);
    harness.server.listen(0, '127.0.0.1', resolve);
  });
  const base = 'http://127.0.0.1:' + harness.server.address().port;
  try {
    await run({
      base,
      harness,
      request: async (path, options = {}) => {
        const headers = new Headers(options.headers || {});
        if (options.userId) {
          const user = harness.get('users', options.userId);
          const token = harness.auth.signSession(user.id, user.sessionVersion);
          headers.set('cookie', 'cb_admin_session=' + encodeURIComponent(token));
        }
        if (options.body !== undefined) headers.set('content-type', 'application/json');
        if (options.method && !['GET', 'HEAD', 'OPTIONS'].includes(options.method.toUpperCase())) {
          headers.set('origin', base);
        }
        return fetch(base + path, {
          method: options.method || 'GET',
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body)
        });
      }
    });
  } finally {
    await new Promise((resolve, reject) => {
      harness.server.close(error => error ? reject(error) : resolve());
    });
  }
}

test('content API enforces authentication and the marketing/sales content-role boundary', async () => {
  await withHarness(async ({ request }) => {
    const unauthenticated = await request('/api/admin/projects');
    assert.equal(unauthenticated.status, 401);

    const salesRead = await request('/api/admin/projects', { userId: 'sales-1' });
    assert.equal(salesRead.status, 403);
    assert.equal((await salesRead.json()).error, 'Content management permission required.');

    const salesWrite = await request('/api/admin/projects', {
      method: 'POST', userId: 'sales-1',
      body: { id: '', title: 'Forbidden project', slug: 'forbidden-project', status: 'draft' }
    });
    assert.equal(salesWrite.status, 403);
    assert.equal(harness.storageCalls.length, 0, 'denied reads/writes must not mutate content storage');

    const disabled = await request('/api/admin/projects', { userId: 'disabled-1' });
    assert.equal(disabled.status, 401);

    const marketingRead = await request('/api/admin/projects', { userId: 'marketing-1' });
    assert.equal(marketingRead.status, 200);
    assert.deepEqual((await marketingRead.json()).projects, []);

    const superRead = await request('/api/admin/projects', { userId: 'super-1' });
    assert.equal(superRead.status, 200);
  });
});

test('project HTTP lifecycle creates, reads, updates and deletes content without overwriting server metadata', async () => {
  await withHarness(async ({ request, harness }) => {
    const created = await request('/api/admin/projects', {
      method: 'POST', userId: 'marketing-1',
      body: {
        id: '', title: 'River cleanup', slug: 'river-cleanup', location: 'India',
        category: 'Water', summary: 'A public case study', image: '/river.jpg',
        videoUrl: '', detailUrl: '/case-studies/river', status: 'published'
      }
    });
    assert.equal(created.status, 201);
    const project = (await created.json()).project;
    assert.equal(project.id, 'project-1');
    assert.equal(project.createdBy, 'marketing@example.test');

    harness.seed('projects', { ...project, internalNotes: 'keep private', privateCustomer: { name: 'Private' } });
    const read = await request('/api/admin/projects', { userId: 'marketing-1' });
    assert.equal(read.status, 200);
    assert.equal((await read.json()).projects[0].internalNotes, 'keep private');

    const updated = await request('/api/admin/projects/' + project.id, {
      method: 'PATCH', userId: 'marketing-1',
      body: { ...project, title: 'Updated project', internalNotes: 'client cannot change' }
    });
    assert.equal(updated.status, 200);
    const saved = (await updated.json()).project;
    assert.equal(saved.title, 'Updated project');
    assert.equal(saved.internalNotes, 'keep private');
    assert.equal(saved.createdBy, 'marketing@example.test');

    const removed = await request('/api/admin/projects/' + project.id, {
      method: 'DELETE', userId: 'marketing-1'
    });
    assert.equal(removed.status, 200);
    assert.equal(harness.get('projects', project.id), undefined);

    const audit = [...harness.records('activity').values()];
    assert.deepEqual(audit.map(item => item.action), ['created', 'updated', 'deleted']);
    assert.equal(audit.every(item => item.userId === 'marketing-1'), true);
  });
});

test('project duplicate slug and malformed ID return conflicts/client errors without writes', async () => {
  await withHarness(async ({ request, harness }) => {
    harness.seed('projects', { id: 'project-existing', title: 'Existing', slug: 'same-slug', status: 'draft' });
    const duplicate = await request('/api/admin/projects', {
      method: 'POST', userId: 'marketing-1',
      body: { id: '', title: 'New project', slug: 'same-slug', status: 'draft' }
    });
    assert.equal(duplicate.status, 409);
    const malformed = await request('/api/admin/projects/%2Fbad', {
      method: 'PATCH', userId: 'marketing-1', body: { title: 'Tampered' }
    });
    assert.equal(malformed.status, 400);
    assert.equal(harness.get('projects', 'project-existing').title, 'Existing');
  });
});

test('blog HTTP lifecycle sanitizes detail content and excludes future scheduled posts', async () => {
  await withHarness(async ({ request }) => {
    const created = await request('/api/admin/blogs', {
      method: 'POST', userId: 'marketing-1',
      body: {
        id: '', title: 'Waterways update', slug: 'waterways-update',
        excerpt: 'Summary', content: '<p>Safe content</p><script>alert(1)</script>',
        featuredImage: '/cover.jpg', imageAlt: 'River', category: 'News',
        tags: ['water', 'cleanup'], author: '', status: 'published', publishAt: '',
        seo: { title: 'SEO title', description: 'Description', keywords: 'water' }
      }
    });
    assert.equal(created.status, 201);
    const blog = (await created.json()).blog;
    assert.doesNotMatch(blog.content, /<script/i);

    const future = await request('/api/admin/blogs', {
      method: 'POST', userId: 'marketing-1',
      body: {
        id: '', title: 'Future article', slug: 'future-article',
        status: 'scheduled', publishAt: '2027-01-01T00:00:00.000Z',
        seo: {}
      }
    });
    assert.equal(future.status, 201);

    const publicList = await request('/api/public/blogs');
    assert.equal(publicList.status, 200);
    const items = (await publicList.json()).blogs;
    assert.deepEqual(items.map(item => item.slug), ['waterways-update']);
    assert.equal('content' in items[0], false);

    const detail = await request('/api/public/blog/waterways-update');
    assert.equal(detail.status, 200);
    const detailBlog = (await detail.json()).blog;
    assert.match(detailBlog.content, /<p>Safe content<\/p>/);
    assert.doesNotMatch(detailBlog.content, /<script/i);
    assert.equal('passwordHash' in detailBlog, false);
  });
});

test('category and SEO HTTP routes persist valid metadata and reject unsafe input', async () => {
  await withHarness(async ({ request, harness }) => {
    const category = await request('/api/admin/categories', {
      method: 'POST', userId: 'marketing-1',
      body: { name: 'Water cleanup', slug: 'water-cleanup' }
    });
    assert.equal(category.status, 201);
    const duplicateCategory = await request('/api/admin/categories', {
      method: 'POST', userId: 'marketing-1',
      body: { name: 'Another name', slug: 'water-cleanup' }
    });
    assert.equal(duplicateCategory.status, 409);

    const seo = await request('/api/admin/seo', {
      method: 'PUT', userId: 'marketing-1',
      body: {
        path: '/products', title: 'Product title',
        description: 'Product description', canonical: 'https://www.clearbot.org/products',
        robots: 'index,follow', ogTitle: 'Social title',
        ogDescription: 'Social description', ogImage: '/social.jpg'
      }
    });
    assert.equal(seo.status, 200);
    assert.equal((await seo.json()).seo.path, '/products');

    const unsafe = await request('/api/admin/seo', {
      method: 'PUT', userId: 'marketing-1',
      body: { path: '/products', canonical: 'javascript:alert(1)' }
    });
    assert.equal(unsafe.status, 400);

    const publicSeo = await request('/api/public/seo?path=%2Fproducts');
    assert.equal(publicSeo.status, 200);
    assert.equal((await publicSeo.json()).seo.canonical, 'https://www.clearbot.org/products');
    assert.equal(harness.get('seo', 'seo:/products').updatedBy, 'marketing@example.test');
  });
});

test('public project endpoint lists only published records and strips internal fields', async () => {
  await withHarness(async ({ request, harness }) => {
    harness.seed('projects', {
      id: 'project-public', title: 'Published', slug: 'published',
      status: 'published', updatedAt: '2026-12-21T09:00:00.000Z',
      internalNotes: 'secret', passwordHash: 'nope'
    });
    harness.seed('projects', {
      id: 'project-draft', title: 'Draft', slug: 'draft', status: 'draft'
    });
    const response = await request('/api/public/projects');
    assert.equal(response.status, 200);
    const projects = (await response.json()).projects;
    assert.deepEqual(projects.map(project => project.slug), ['published']);
    assert.equal('internalNotes' in projects[0], false);
    assert.equal('passwordHash' in projects[0], false);
  });
});
