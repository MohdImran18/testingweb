'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStorage } = require('../server/storage');

function jsonStoreHarness(initial = {}) {
  let store = structuredClone({ users: [], leads: [], blogs: [], projects: [], categories: [], seo: [], activity: [], media: [], siteImages: [], ...initial });
  const fs = { writeFileSync(_path, value) { store = JSON.parse(value); } };
  const storage = createStorage({
    fs, crypto: { randomUUID: () => 'generated-id' }, pool: null, useDatabase: false,
    paths: { ENQUIRIES_FILE: '/tmp/enquiries.json', STORE_FILE: '/tmp/admin-store.json' },
    clean: value => String(value ?? '').trim(), readJsonFile: () => structuredClone(store), hashPassword: async () => 'hash'
  });
  return { storage, read: () => structuredClone(store) };
}

test('JSON storage atomically allows only one concurrent create for the same slug', async () => {
  const { storage, read } = jsonStoreHarness();
  const records = [
    { id: 'a', slug: 'same-slug', title: 'First' },
    { id: 'b', slug: 'same-slug', title: 'Second' }
  ];
  const results = await Promise.all(records.map(record => storage.createRecordIfUnique('blogs', record)));
  assert.equal(results.filter(result => result.created).length, 1);
  assert.equal(results.filter(result => !result.created).length, 1);
  assert.equal(read().blogs.length, 1);
  assert.equal(read().blogs[0].slug, 'same-slug');
});

test('JSON storage preserves existing slugs and does not mutate on conflict', async () => {
  const { storage, read } = jsonStoreHarness({ projects: [{ id: 'existing', slug: 'river-cleanup' }] });
  const result = await storage.createRecordIfUnique('projects', { id: 'new', slug: 'river-cleanup' });
  assert.deepEqual(result, { created: false, record: null });
  assert.equal(read().projects.length, 1);
  assert.equal(read().projects[0].id, 'existing');
});

test('PostgreSQL path locks a slug inside a transaction before checking and inserting', async () => {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.startsWith('SELECT 1 FROM admin_records')) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  const pool = { connect: async () => client };
  const storage = createStorage({
    fs: {}, crypto: {}, pool, useDatabase: true,
    paths: { ENQUIRIES_FILE: '/unused/enquiries.json', STORE_FILE: '/unused/admin-store.json' },
    clean: value => String(value ?? '').trim(), readJsonFile: () => [], hashPassword: async () => 'hash'
  });
  const record = { id: 'new', slug: 'river-cleanup' };
  const result = await storage.createRecordIfUnique('projects', record);
  assert.equal(result.created, true);
  assert.deepEqual(calls.map(call => call.sql), [
    'BEGIN',
    'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
    'SELECT 1 FROM admin_records WHERE collection=$1 AND data->>$2=$3 LIMIT 1',
    'INSERT INTO admin_records(id, collection, data, updated_at) VALUES($1,$2,$3::jsonb,NOW())',
    'COMMIT',
    'RELEASE'
  ]);
});
