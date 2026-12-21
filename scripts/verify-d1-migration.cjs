'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');
const BASELINE = path.join(ROOT, 'database', 'd1', 'migrations', '0001_initial.sql');

function verifySqlExport(sqlPath) {
  if (!sqlPath) throw new Error('Provide a generated SQL export path.');
  const absolute = path.resolve(sqlPath);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
    throw new Error('SQL export file does not exist.');
  }

  const sql = fs.readFileSync(absolute, 'utf8');
  if (!sql.includes('INSERT INTO legacy_records') && !sql.includes('INSERT INTO media_assets')) {
    throw new Error('The file does not look like a generated D1 staging export.');
  }

  const db = new DatabaseSync(':memory:');
  try {
    db.exec(fs.readFileSync(BASELINE, 'utf8'));
    db.exec(sql);

    const legacyCount = db.prepare('SELECT COUNT(*) AS count FROM legacy_records').get().count;
    const mediaCount = db.prepare('SELECT COUNT(*) AS count FROM media_assets').get().count;
    const invalidJson = db.prepare(
      'SELECT COUNT(*) AS count FROM legacy_records WHERE json_valid(data_json) = 0'
    ).get().count;
    const users = db.prepare(
      "SELECT id, data_json FROM legacy_records WHERE collection = 'users' ORDER BY id"
    ).all();
    const typedRows = {};
    for (const table of ['admin_users','leads','blogs','projects','categories','seo_pages','site_images','admin_activity']) {
      typedRows[table] = db.prepare('SELECT COUNT(*) AS count FROM ' + table).get().count;
    }

    let scryptHashes = 0;
    let invalidUserPayloads = 0;
    for (const row of users) {
      let data;
      try { data = JSON.parse(row.data_json); } catch { data = null; }
      if (!data || String(data.id) !== String(row.id) || !data.email) {
        invalidUserPayloads += 1;
        continue;
      }
      if (typeof data.passwordHash === 'string' && data.passwordHash.startsWith('scrypt$')) {
        scryptHashes += 1;
      } else {
        invalidUserPayloads += 1;
      }
    }

    const duplicateAdminEmails = db.prepare(`
      SELECT COUNT(*) AS count FROM (
        SELECT lower(json_extract(data_json, '$.email')) AS email
        FROM legacy_records WHERE collection = 'users'
        GROUP BY lower(json_extract(data_json, '$.email'))
        HAVING COUNT(*) > 1
      )
    `).get().count;

    const report = {
      stagingRecords: legacyCount,
      mediaMetadataRows: mediaCount,
      adminUsers: users.length,
      typedRows,
      compatibleScryptHashes: scryptHashes,
      invalidJsonRows: invalidJson,
      invalidAdminPayloads: invalidUserPayloads,
      duplicateAdminEmails: duplicateAdminEmails,
      verified: invalidJson === 0 && invalidUserPayloads === 0 &&
        duplicateAdminEmails === 0 && scryptHashes === users.length,
    };

    if (!report.verified) {
      const error = new Error('D1 staging export failed integrity checks.');
      error.report = report;
      throw error;
    }
    return report;
  } finally {
    db.close();
  }
}

if (require.main === module) {
  try {
    const report = verifySqlExport(process.argv[2]);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } catch (error) {
    if (error.report) process.stderr.write(JSON.stringify(error.report, null, 2) + '\n');
    process.stderr.write('D1 staging verification failed: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = { verifySqlExport };
