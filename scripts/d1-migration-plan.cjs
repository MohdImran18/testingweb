'use strict';

const fs = require('node:fs');
const path = require('node:path');

const KNOWN_COLLECTIONS = new Set([
  'users', 'leads', 'blogs', 'projects', 'categories', 'seo',
  'activity', 'siteImages', 'media',
]);

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function asIso(value) {
  if (!value) return new Date(0).toISOString();
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid source timestamp encountered.');
  return date.toISOString();
}

function analyzeSourceSnapshot(records, media) {
  const blockers = [];
  const warnings = [];
  const collections = {};
  const userEmails = new Map();
  const slugs = new Map();
  let adminUsers = 0;
  let preservedScryptHashes = 0;
  let recordsWithIdMismatch = 0;

  for (const row of records) {
    const collection = String(row.collection || '');
    collections[collection] = (collections[collection] || 0) + 1;
    const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? row.data : null;
    if (!row.id || !collection || !data) {
      blockers.push('A source admin_records row has a missing ID, collection, or object payload.');
      continue;
    }
    if (data.id && String(data.id) !== String(row.id)) recordsWithIdMismatch += 1;

    if (collection === 'users') {
      adminUsers += 1;
      if (typeof data.passwordHash === 'string' && data.passwordHash.startsWith('scrypt$')) preservedScryptHashes += 1;
      else blockers.push('An admin user is missing a compatible scrypt password hash.');
      if (!data.email) blockers.push('An admin user is missing an email address.');
      else {
        const email = String(data.email).trim().toLowerCase();
        if (userEmails.has(email)) blockers.push('Duplicate admin email addresses exist in the source.');
        userEmails.set(email, row.id);
      }
    }

    if (collection === 'blogs' || collection === 'projects') {
      const slug = String(data.slug || '').trim().toLowerCase();
      if (slug) {
        const key = collection + ':' + slug;
        if (slugs.has(key)) blockers.push('Duplicate content slugs exist in the source.');
        slugs.set(key, row.id);
      }
    }
  }

  if (recordsWithIdMismatch) warnings.push('Some JSON payload IDs differ from the PostgreSQL primary key; generated D1 records will retain the primary key and normalize data.id.');
  for (const collection of Object.keys(collections)) {
    if (!KNOWN_COLLECTIONS.has(collection)) warnings.push('Unmapped collection "' + collection + '" will be preserved in legacy_records.');
  }
  const mediaIds = new Set();
  for (const row of media) {
    if (!row.id) blockers.push('A source admin_media row has no ID.');
    else if (mediaIds.has(String(row.id))) blockers.push('Duplicate media IDs exist in the source.');
    mediaIds.add(String(row.id));
    if (!Number.isSafeInteger(Number(row.size_bytes)) || Number(row.size_bytes) < 0) blockers.push('A media row has an invalid byte size.');
  }
  const mediaBytes = media.reduce((sum, row) => sum + Number(row.size_bytes || 0), 0);
  if (media.length) warnings.push('Media binaries are not exported; only metadata is staged for a later R2 transfer.');
  return {
    sourceRecords: records.length,
    collections,
    adminUsers,
    preservedScryptHashes,
    mediaAssets: media.length,
    mediaBytes,
    blockers: [...new Set(blockers)],
    warnings: [...new Set(warnings)],
    readyForSqlExport: blockers.length === 0,
  };
}

function typedProjectionSql(row, data) {
  const id = String(row.id);
  const createdAt = asIso(row.created_at);
  const updatedAt = row.updated_at ? asIso(row.updated_at) : (data.updatedAt ? asIso(data.updatedAt) : null);
  const json = JSON.stringify(data);
  const insert = (table, columns, values, conflict) =>
    'INSERT INTO ' + table + ' (' + columns.join(', ') + ') VALUES (' +
    values.map(sqlString).join(', ') + ') ON CONFLICT(' + conflict + ') DO NOTHING;';

  switch (row.collection) {
    case 'users':
      if (!data.email || !data.name || !data.role || !data.passwordHash) return null;
      return insert('admin_users',
        ['id','email','name','role','active','password_hash','created_at','updated_at','data_json'],
        [id,data.email,data.name,data.role,data.active === false ? 0 : 1,data.passwordHash,data.createdAt ? asIso(data.createdAt) : createdAt,updatedAt,json],
        'id');
    case 'leads':
      return insert('leads',
        ['id','full_name','email','phone','company','status','source','assigned_to','follow_up_at','created_at','updated_at','data_json'],
        [id,data.fullName || data.name || '',data.email || '',data.phone || '',data.company || '',data.status || 'new',data.source || 'website',data.assignedTo || '',data.followUpAt ? asIso(data.followUpAt) : null,createdAt,updatedAt,json],
        'id');
    case 'blogs':
      if (!data.slug) return null;
      return insert('blogs',
        ['id','slug','title','status','published_at','created_at','updated_at','data_json'],
        [id,data.slug,data.title || '',data.status || 'draft',data.publishedAt ? asIso(data.publishedAt) : null,createdAt,updatedAt,json],
        'id');
    case 'projects':
      if (!data.slug) return null;
      return insert('projects',
        ['id','slug','title','status','created_at','updated_at','data_json'],
        [id,data.slug,data.title || '',data.status || 'draft',createdAt,updatedAt,json],
        'id');
    case 'categories':
      if (!data.slug) return null;
      return insert('categories',
        ['id','slug','name','created_at','updated_at','data_json'],
        [id,data.slug,data.name || data.title || '',createdAt,updatedAt,json],
        'id');
    case 'seo':
      if (!data.pagePath) return null;
      return insert('seo_pages',
        ['id','page_path','created_at','updated_at','data_json'],
        [id,data.pagePath,createdAt,updatedAt,json],
        'id');
    case 'siteImages':
      if (!data.slotKey) return null;
      return insert('site_images',
        ['id','slot_key','created_at','updated_at','data_json'],
        [id,data.slotKey,createdAt,updatedAt,json],
        'id');
    case 'activity':
      return insert('admin_activity',
        ['id','user_id','user_email','action','entity','entity_id','created_at','data_json'],
        [id,data.userId || null,data.userEmail || 'system',data.action || 'unknown',data.entity || 'unknown',data.entityId || '',createdAt,json],
        'id');
    default:
      return null;
  }
}

function buildMigrationSql(records, media) {
  const statements = [
    '-- Generated by scripts/d1-migration-plan.cjs.',
    '-- Contains business records and admin password hashes. Protect this file as a secret.',
    '-- Review and apply only to a disposable/local D1 database after the dry-run report is clean.',
    '-- Every source admin_records row is retained in legacy_records; typed rows are query-friendly projections.',
    'PRAGMA foreign_keys = ON;',
    'BEGIN TRANSACTION;',
  ];

  for (const row of records) {
    const data = { ...row.data, id: String(row.id) };
    statements.push(
      'INSERT INTO legacy_records (collection, id, created_at, updated_at, data_json) VALUES (' +
      [row.collection, row.id, asIso(row.created_at), row.updated_at ? asIso(row.updated_at) : null, JSON.stringify(data)]
        .map(sqlString).join(', ') +
      ') ON CONFLICT(collection, id) DO UPDATE SET created_at=excluded.created_at, updated_at=excluded.updated_at, data_json=excluded.data_json;'
    );
    const projection = typedProjectionSql(row, data);
    if (projection) statements.push(projection);
  }

  for (const row of media) {
    statements.push(
      'INSERT INTO media_assets (id, filename, mime_type, storage_key, size_bytes, created_at, data_json) VALUES (' +
      [row.id, row.filename || 'legacy-media', row.mime_type || 'application/octet-stream', 'legacy-media/' + row.id, Number(row.size_bytes || 0), asIso(row.created_at), '{}']
        .map(sqlString).join(', ') +
      ') ON CONFLICT(id) DO UPDATE SET filename=excluded.filename, mime_type=excluded.mime_type, storage_key=excluded.storage_key, size_bytes=excluded.size_bytes, created_at=excluded.created_at;'
    );
  }

  statements.push('COMMIT;');
  return statements.join('\n') + '\n';
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('Set DATABASE_URL to the source PostgreSQL connection string.');
  const outputArg = process.argv.find(arg => arg.startsWith('--write-sql='));
  const outputPath = outputArg ? path.resolve(outputArg.slice('--write-sql='.length)) : null;
  const reportOnly = process.argv.includes('--report-only');

  if (outputArg && !outputPath) throw new Error('Provide a valid path after --write-sql=');
  if (outputPath && fs.existsSync(outputPath)) throw new Error('Refusing to overwrite an existing SQL export file.');

  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 10000,
    statement_timeout: 30000,
    options: '-c default_transaction_read_only=on',
  });

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN READ ONLY');
    const recordsResult = await client.query(
      'SELECT id, collection, data, created_at, updated_at FROM admin_records ORDER BY collection, id'
    );
    const mediaResult = await client.query(
      'SELECT id, filename, mime_type, octet_length(data) AS size_bytes, created_at FROM admin_media ORDER BY id'
    );
    await client.query('COMMIT');

    const records = recordsResult.rows;
    const media = mediaResult.rows;
    const report = analyzeSourceSnapshot(records, media);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');

    if (report.blockers.length) {
      process.exitCode = 2;
      return;
    }
    if (outputPath && !reportOnly) {
      const sql = buildMigrationSql(records, media);
      fs.writeFileSync(outputPath, sql, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      process.stdout.write('SQL export written with owner-only permissions. It has NOT been applied.\n');
    } else {
      process.stdout.write('Report only: no SQL file written and no destination database changed.\n');
    }
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write('D1 migration preflight failed: ' + error.message + '\n');
    process.exitCode = 1;
  });
}

module.exports = { analyzeSourceSnapshot, buildMigrationSql };
