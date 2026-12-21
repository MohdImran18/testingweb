'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const REPO_ROOT = path.resolve(__dirname, '..');
const MIGRATION = path.join(REPO_ROOT, 'database', 'd1', 'migrations', '0001_initial.sql');

test('D1 baseline migration executes against SQLite and creates the expected schema', () => {
  const sql = fs.readFileSync(MIGRATION, 'utf8');
  const db = new DatabaseSync(':memory:');

  try {
    db.exec(sql);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all().map((row) => row.name);

    assert.deepEqual(tables, [
      'admin_activity',
      'admin_users',
      'blogs',
      'categories',
      'client_partners',
      'leads',
      'legacy_records',
      'media_assets',
      'projects',
      'request_rate_limits',
      'seo_pages',
      'site_images',
    ]);

    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((row) => row.name);
    for (const index of [
      'leads_created_at_idx',
      'leads_status_created_at_idx',
      'blogs_status_published_idx',
      'projects_status_created_idx',
      'admin_activity_created_idx',
      'request_rate_limits_window_idx',
    ]) {
      assert.ok(indexes.includes(index), `missing D1 index: ${index}`);
    }
  } finally {
    db.close();
  }
});

test('D1 baseline preserves JSON records and enforces unique admin email case-insensitively', () => {
  const sql = fs.readFileSync(MIGRATION, 'utf8');
  const db = new DatabaseSync(':memory:');

  try {
    db.exec(sql);
    const insert = db.prepare(`
      INSERT INTO admin_users (id, email, name, role, password_hash, created_at, data_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const original = JSON.stringify({ id: 'admin-1', email: 'Admin@Example.test', role: 'super_admin', passwordHash: 'scrypt$unchanged' });
    insert.run('admin-1', 'Admin@Example.test', 'Admin', 'super_admin', 'scrypt$unchanged', '2026-12-21T00:00:00.000Z', original);

    const stored = db.prepare('SELECT password_hash, data_json FROM admin_users WHERE id = ?').get('admin-1');
    assert.equal(stored.password_hash, 'scrypt$unchanged');
    assert.deepEqual(JSON.parse(stored.data_json), JSON.parse(original));

    assert.throws(() => insert.run(
      'admin-2', 'admin@example.test', 'Duplicate', 'admin', 'another-hash',
      '2026-12-21T00:00:00.000Z', JSON.stringify({ id: 'admin-2' })
    ), /UNIQUE constraint failed/i);
  } finally {
    db.close();
  }
});
