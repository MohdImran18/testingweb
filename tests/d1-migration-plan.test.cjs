'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeSourceSnapshot, buildMigrationSql } = require('../scripts/d1-migration-plan.cjs');

function user(id, email, passwordHash = 'scrypt$salt$hash') {
  return {
    id,
    collection: 'users',
    data: { id, email, name: 'Admin', role: 'super_admin', active: true, passwordHash },
    created_at: '2026-12-20T10:00:00.000Z',
    updated_at: '2026-12-20T10:00:00.000Z',
  };
}

test('migration preflight counts records without exposing payload values', () => {
  const report = analyzeSourceSnapshot([
    user('admin-1', 'owner@example.test'),
    { id: 'lead-1', collection: 'leads', data: { id: 'lead-1', fullName: 'Private Person' }, created_at: '2026-12-20T10:00:00Z' },
  ], [{ id: 'media-1', size_bytes: 2048 }]);

  assert.equal(report.sourceRecords, 2);
  assert.equal(report.adminUsers, 1);
  assert.equal(report.preservedScryptHashes, 1);
  assert.equal(report.mediaAssets, 1);
  assert.equal(report.mediaBytes, 2048);
  assert.equal(report.readyForSqlExport, true);
  assert.equal(JSON.stringify(report).includes('Private Person'), false);
  assert.equal(JSON.stringify(report).includes('owner@example.test'), false);
});

test('migration preflight blocks duplicate admin emails and incompatible password hashes', () => {
  const report = analyzeSourceSnapshot([
    user('admin-1', 'owner@example.test'),
    user('admin-2', 'OWNER@example.test', 'bcrypt$not-compatible'),
  ], []);

  assert.equal(report.readyForSqlExport, false);
  assert.ok(report.blockers.some(item => item.includes('Duplicate admin email')));
  assert.ok(report.blockers.some(item => item.includes('scrypt password hash')));
});

test('migration preflight warns when a collection has no typed mapping', () => {
  const report = analyzeSourceSnapshot([
    { id: 'record-1', collection: 'unmapped-domain', data: { id: 'record-1' }, created_at: '2026-12-20T10:00:00Z' },
  ], []);

  assert.equal(report.readyForSqlExport, true);
  assert.ok(report.warnings.some(item => item.includes('legacy_records')));
});

test('generated SQL preserves primary IDs and scrypt hashes in JSON staging rows', () => {
  const records = [user('admin-1', 'owner@example.test')];
  const sql = buildMigrationSql(records, [{ id: 'media-1', filename: 'hero.png', mime_type: 'image/png', size_bytes: 512, created_at: '2026-12-20T10:00:00Z' }]);

  assert.match(sql, /INSERT INTO legacy_records/);
  assert.match(sql, /admin-1/);
  assert.match(sql, /scrypt\$salt\$hash/);
  assert.match(sql, /INSERT INTO media_assets/);
  assert.match(sql, /legacy-media\/media-1/);
  assert.match(sql, /BEGIN TRANSACTION/);
  assert.match(sql, /COMMIT/);
  assert.doesNotMatch(sql, /Private Person/);
});

test('generated SQL escapes single quotes in source data', () => {
  const sql = buildMigrationSql([
    { id: 'lead-1', collection: 'leads', data: { id: 'lead-1', company: "O'Brien Ltd" }, created_at: '2026-12-20T10:00:00Z' },
  ], []);

  assert.match(sql, /O''Brien Ltd/);
});


test('generated migration SQL executes and passes in-memory SQLite integrity verification', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { verifySqlExport } = require('../scripts/verify-d1-migration.cjs');
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearbot-d1-test-'));
  const exportPath = path.join(tempDir, 'staging.sql');

  try {
    const records = [
      user('admin-1', 'owner@example.test'),
      { id: 'lead-1', collection: 'leads', data: { id: 'lead-1', company: "O'Brien Ltd" }, created_at: '2026-12-20T10:00:00Z' },
      { id: 'legacy-1', collection: 'custom-settings', data: { id: 'legacy-1', flag: true }, created_at: '2026-12-20T10:00:00Z' },
    ];
    const media = [{ id: 'media-1', filename: 'hero.png', mime_type: 'image/png', size_bytes: 512, created_at: '2026-12-20T10:00:00Z' }];
    fs.writeFileSync(exportPath, buildMigrationSql(records, media), { mode: 0o600 });

    const report = verifySqlExport(exportPath);
    assert.deepEqual(report, {
      stagingRecords: 3,
      mediaMetadataRows: 1,
      adminUsers: 1,
      compatibleScryptHashes: 1,
      invalidJsonRows: 0,
      invalidAdminPayloads: 0,
      duplicateAdminEmails: 0,
      verified: true,
    });
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
