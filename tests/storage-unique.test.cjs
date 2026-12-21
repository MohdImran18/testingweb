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

test('JSON storage rejects a slug update that conflicts with another record', async () => {
  const { storage, read } = jsonStoreHarness({ blogs: [
    { id: 'one', slug: 'first-post' },
    { id: 'two', slug: 'second-post' }
  ] });
  const result = await storage.updateRecordIfUnique('blogs', { id: 'one', slug: 'second-post', title: 'Changed' });
  assert.deepEqual(result, { updated: false, record: null });
  assert.equal(read().blogs.find(item => item.id === 'one').slug, 'first-post');
});

test('JSON storage allows a record to retain its own slug while updating other fields', async () => {
  const { storage, read } = jsonStoreHarness({ projects: [{ id: 'one', slug: 'river-cleanup', title: 'Old' }] });
  const updated = { id: 'one', slug: 'river-cleanup', title: 'New' };
  const result = await storage.updateRecordIfUnique('projects', updated);
  assert.equal(result.updated, true);
  assert.equal(read().projects[0].title, 'New');
});

test('PostgreSQL slug update locks the target slug and excludes the current record', async () => {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.startsWith('SELECT 1 FROM admin_records')) return { rowCount: 0, rows: [] };
      if (sql.startsWith('UPDATE admin_records')) return { rowCount: 1, rows: [{ id: 'one' }] };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  const storage = createStorage({
    fs: {}, crypto: {}, pool: { connect: async () => client }, useDatabase: true,
    paths: { ENQUIRIES_FILE: '/unused/enquiries.json', STORE_FILE: '/unused/admin-store.json' },
    clean: value => String(value ?? '').trim(), readJsonFile: () => [], hashPassword: async () => 'hash'
  });
  const record = { id: 'one', slug: 'new-slug' };
  const result = await storage.updateRecordIfUnique('blogs', record);
  assert.equal(result.updated, true);
  assert.deepEqual(calls.map(call => call.sql), [
    'BEGIN',
    'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
    'SELECT 1 FROM admin_records WHERE collection=$1 AND data->>$2=$3 AND id<>$4 LIMIT 1',
    'UPDATE admin_records SET data=$3::jsonb, updated_at=NOW() WHERE collection=$1 AND id=$2 RETURNING id',
    'COMMIT',
    'RELEASE'
  ]);
});

test('JSON storage atomically rejects concurrent admin users with case-insensitive duplicate emails', async () => {
  const { storage, read } = jsonStoreHarness();
  const users = [
    { id: 'user-a', email: 'Admin@Example.com', name: 'Admin A' },
    { id: 'user-b', email: 'admin@example.com', name: 'Admin B' }
  ];
  const results = await Promise.all(users.map(user => storage.createUserIfEmailUnique(user)));
  assert.equal(results.filter(result => result.created).length, 1);
  assert.equal(results.filter(result => !result.created).length, 1);
  assert.equal(read().users.length, 1);
  assert.equal(read().users[0].email, 'admin@example.com');
});

test('JSON storage allows distinct admin email addresses and normalizes whitespace/case', async () => {
  const { storage, read } = jsonStoreHarness();
  const first = await storage.createUserIfEmailUnique({ id: 'one', email: '  Sales@Example.com ' });
  const second = await storage.createUserIfEmailUnique({ id: 'two', email: 'marketing@example.com' });
  assert.equal(first.created, true);
  assert.equal(second.created, true);
  assert.deepEqual(read().users.map(user => user.email).sort(), ['marketing@example.com', 'sales@example.com']);
});

test('PostgreSQL user creation locks normalized email and inserts into users collection', async () => {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.startsWith('SELECT 1 FROM admin_records')) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  const storage = createStorage({
    fs: {}, crypto: {}, pool: { connect: async () => client }, useDatabase: true,
    paths: { ENQUIRIES_FILE: '/unused/enquiries.json', STORE_FILE: '/unused/admin-store.json' },
    clean: value => String(value ?? '').trim(), readJsonFile: () => [], hashPassword: async () => 'hash'
  });
  const result = await storage.createUserIfEmailUnique({ id: 'one', email: ' Admin@Example.com ' });
  assert.equal(result.created, true);
  assert.equal(result.user.email, 'admin@example.com');
  assert.deepEqual(calls.map(call => call.sql), [
    'BEGIN',
    "SELECT pg_advisory_xact_lock(hashtext('users'), hashtext('security-write'))",
    "SELECT 1 FROM admin_records WHERE collection='users' AND lower(btrim(data->>'email'))=$1 LIMIT 1",
    "INSERT INTO admin_records(id, collection, data, updated_at) VALUES($1,'users',$2::jsonb,NOW())",
    'COMMIT',
    'RELEASE'
  ]);
  assert.deepEqual(calls[2].params, ['admin@example.com']);
});


test('JSON user updates prevent disabling or demoting the last active Super Admin', async () => {
  const { storage, read } = jsonStoreHarness({ users: [
    { id: 'root', email: 'root@example.com', role: 'super_admin', active: true, sessionVersion: 4 }
  ] });
  const disabled = await storage.updateUserSafely('root', { active: false });
  assert.equal(disabled.reason, 'last_super_admin');
  const demoted = await storage.updateUserSafely('root', { role: 'sales' });
  assert.equal(demoted.reason, 'last_super_admin');
  assert.equal(read().users[0].active, true);
  assert.equal(read().users[0].role, 'super_admin');
});

test('JSON user updates serialize concurrent changes and preserve one active Super Admin', async () => {
  const { storage, read } = jsonStoreHarness({ users: [
    { id: 'root-a', role: 'super_admin', active: true, sessionVersion: 0 },
    { id: 'root-b', role: 'super_admin', active: true, sessionVersion: 0 }
  ] });
  const results = await Promise.all([
    storage.updateUserSafely('root-a', { active: false }),
    storage.updateUserSafely('root-b', { role: 'sales' })
  ]);
  assert.equal(results.filter(result => result.updated).length, 1);
  assert.equal(read().users.filter(user => user.active && user.role === 'super_admin').length, 1);
});

test('JSON user security updates increment session version while profile edits do not', async () => {
  const { storage, read } = jsonStoreHarness({ users: [
    { id: 'user-a', role: 'sales', active: true, name: 'Old', sessionVersion: 3 }
  ] });
  await storage.updateUserSafely('user-a', { name: 'New' });
  assert.equal(read().users[0].sessionVersion, 3);
  await storage.updateUserSafely('user-a', { role: 'marketing' });
  assert.equal(read().users[0].sessionVersion, 4);
});
