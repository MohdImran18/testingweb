'use strict';

/**
 * Persistence adapter for Clearbot admin records.
 * Dependencies are injected so storage can be tested independently and
 * the HTTP entrypoint does not own database implementation details.
 */
function createStorage({ fs, crypto, pool, useDatabase, paths, clean, readJsonFile, hashPassword }) {
  const { ENQUIRIES_FILE, STORE_FILE } = paths;
  function readFallbackStore() { return readJsonFile(STORE_FILE, { users: [], leads: [], blogs: [], projects: [], categories: [], seo: [], activity: [], media: [], siteImages: [] }); }
  function writeFallbackStore(store) { fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2) + '\n'); }

  async function initStorage() {
    if (process.env.NODE_ENV === 'production') {
      if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
        throw new Error('Production startup blocked: SESSION_SECRET must contain at least 32 characters.');
      }
      if (!useDatabase && process.env.ALLOW_JSON_STORE_IN_PRODUCTION !== 'true') {
        throw new Error('Production startup blocked: configure DATABASE_URL for persistent PostgreSQL storage.');
      }
    }
    if (!useDatabase) {
      const legacy = readJsonFile(ENQUIRIES_FILE, []);
      if (Array.isArray(legacy)) {
        const known = new Set((await listRecords('leads')).map(item => item.id));
        for (const item of legacy) { const id = clean(item.id, 80) || crypto.randomUUID(); if (!known.has(id)) await putRecord('leads', { ...item, id, source: item.source || 'website', status: item.status || 'new' }); }
      }
      console.log('Admin storage: local JSON fallback (configure DATABASE_URL for persistent production storage).');
      return;
    }
    await pool.query(`CREATE TABLE IF NOT EXISTS admin_records (
      id TEXT PRIMARY KEY, collection TEXT NOT NULL, data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await pool.query('CREATE INDEX IF NOT EXISTS admin_records_collection_idx ON admin_records(collection, created_at DESC)');
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS admin_users_email_idx ON admin_records ((lower(data->>'email'))) WHERE collection = 'users'`);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS admin_blogs_slug_idx ON admin_records ((data->>'slug')) WHERE collection = 'blogs'`);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS admin_projects_slug_idx ON admin_records ((data->>'slug')) WHERE collection = 'projects'`);
    await pool.query(`CREATE TABLE IF NOT EXISTS admin_media (
      id TEXT PRIMARY KEY, filename TEXT NOT NULL, mime_type TEXT NOT NULL, data BYTEA NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS request_rate_limits (
      bucket_key TEXT NOT NULL,
      window_start_ms BIGINT NOT NULL,
      hit_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (bucket_key, window_start_ms)
    )`);
    // Preserve and migrate any enquiries already collected in the local JSON file.
    const legacy = readJsonFile(ENQUIRIES_FILE, []);
    if (Array.isArray(legacy)) {
      for (const item of legacy) {
        const id = clean(item.id, 80) || crypto.randomUUID();
        await pool.query(`INSERT INTO admin_records(id, collection, data) VALUES($1, 'leads', $2::jsonb) ON CONFLICT(id) DO NOTHING`, [id, JSON.stringify({ ...item, id, source: item.source || 'website', status: item.status || 'new' })]);
      }
    }
    // If a local development store is deliberately copied to production during migration, preserve its records too.
    const localStore = readJsonFile(STORE_FILE, {});
    for (const collection of ['leads','blogs','projects','categories','seo','activity','users','siteImages']) {
      for (const item of (Array.isArray(localStore[collection]) ? localStore[collection] : [])) {
        if (!item?.id) continue;
        await pool.query('INSERT INTO admin_records(id, collection, data) VALUES($1,$2,$3::jsonb) ON CONFLICT(id) DO NOTHING', [item.id, collection, JSON.stringify(item)]);
      }
    }
    for (const item of (Array.isArray(localStore.media) ? localStore.media : [])) {
      if (!item?.id || !item?.data) continue;
      await pool.query('INSERT INTO admin_media(id,filename,mime_type,data) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO NOTHING', [item.id, item.filename || 'blog-image', item.mimeType || 'image/jpeg', Buffer.from(item.data, 'base64')]);
    }
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
      if (String(process.env.ADMIN_PASSWORD).length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
      const email = String(process.env.ADMIN_EMAIL).trim().toLowerCase();
      const existing = await findUserByEmail(email);
      if (!existing) {
        const user = { id: crypto.randomUUID(), email, name: process.env.ADMIN_NAME || 'Clearbot Super Admin', role: 'super_admin', active: true, passwordHash: await hashPassword(process.env.ADMIN_PASSWORD), createdAt: new Date().toISOString() };
        const seeded = await createUserIfEmailUnique(user);
        if (seeded.created) console.log(`Initial super admin created for ${user.email}`);
      }
    }
    console.log('Admin storage: PostgreSQL connected and schema ready.');
  }

  async function listRecords(collection) {
    if (useDatabase) {
      const { rows } = await pool.query('SELECT data FROM admin_records WHERE collection=$1 ORDER BY created_at DESC', [collection]);
      return rows.map(r => r.data);
    }
    const store = readFallbackStore();
    return Array.isArray(store[collection]) ? store[collection] : [];
  }
  async function getRecord(collection, id) {
    if (useDatabase) {
      const { rows } = await pool.query('SELECT data FROM admin_records WHERE collection=$1 AND id=$2 LIMIT 1', [collection, id]);
      return rows[0]?.data || null;
    }
    return (await listRecords(collection)).find(item => item.id === id) || null;
  }
  async function putRecord(collection, record) {
    if (useDatabase) {
      await pool.query(`INSERT INTO admin_records(id, collection, data, updated_at) VALUES($1,$2,$3::jsonb,NOW())
        ON CONFLICT(id) DO UPDATE SET collection=EXCLUDED.collection, data=EXCLUDED.data, updated_at=NOW()`, [record.id, collection, JSON.stringify(record)]);
      return record;
    }
    const store = readFallbackStore();
    store[collection] = Array.isArray(store[collection]) ? store[collection] : [];
    const index = store[collection].findIndex(item => item.id === record.id);
    if (index >= 0) store[collection][index] = record; else store[collection].unshift(record);
    writeFallbackStore(store);
    return record;
  }
  // Serialize JSON-store creates per collection. PostgreSQL uses a transaction-scoped
  // advisory lock so the uniqueness check and insert are atomic across API instances.
  const collectionLocks = new Map();
  async function withCollectionLock(key, work) {
    const previous = collectionLocks.get(key) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    collectionLocks.set(key, current);
    await previous;
    try { return await work(); }
    finally {
      release();
      if (collectionLocks.get(key) === current) collectionLocks.delete(key);
    }
  }

  async function createRecordIfUnique(collection, record, field = 'slug') {
    if (!collection || !record?.id || !['slug'].includes(field) || !record[field]) {
      throw new TypeError('Unique record creation requires a collection, record ID and non-empty slug.');
    }
    if (useDatabase) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [collection, `${field}:${record[field]}`]);
        const existing = await client.query(
          'SELECT 1 FROM admin_records WHERE collection=$1 AND data->>$2=$3 LIMIT 1',
          [collection, field, record[field]]
        );
        if (existing.rowCount) {
          await client.query('ROLLBACK');
          return { created: false, record: null };
        }
        await client.query(
          'INSERT INTO admin_records(id, collection, data, updated_at) VALUES($1,$2,$3::jsonb,NOW())',
          [record.id, collection, JSON.stringify(record)]
        );
        await client.query('COMMIT');
        return { created: true, record };
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* preserve the original error */ }
        if (error.code === '23505') return { created: false, record: null };
        throw error;
      } finally { client.release(); }
    }
    return withCollectionLock(collection, async () => {
      const store = readFallbackStore();
      store[collection] = Array.isArray(store[collection]) ? store[collection] : [];
      if (store[collection].some(item => item?.[field] === record[field])) return { created: false, record: null };
      store[collection].unshift(record);
      writeFallbackStore(store);
      return { created: true, record };
    });
  }

  async function updateRecordIfUnique(collection, record, field = 'slug') {
    if (!collection || !record?.id || !['slug'].includes(field) || !record[field]) {
      throw new TypeError('Unique record update requires a collection, record ID and non-empty slug.');
    }
    if (useDatabase) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [collection, `${field}:${record[field]}`]);
        const existing = await client.query(
          'SELECT 1 FROM admin_records WHERE collection=$1 AND data->>$2=$3 AND id<>$4 LIMIT 1',
          [collection, field, record[field], record.id]
        );
        if (existing.rowCount) {
          await client.query('ROLLBACK');
          return { updated: false, record: null };
        }
        const result = await client.query(
          'UPDATE admin_records SET data=$3::jsonb, updated_at=NOW() WHERE collection=$1 AND id=$2 RETURNING id',
          [collection, record.id, JSON.stringify(record)]
        );
        if (!result.rowCount) {
          await client.query('ROLLBACK');
          return { updated: false, record: null };
        }
        await client.query('COMMIT');
        return { updated: true, record };
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* preserve the original error */ }
        if (error.code === '23505') return { updated: false, record: null };
        throw error;
      } finally { client.release(); }
    }
    return withCollectionLock(collection, async () => {
      const store = readFallbackStore();
      store[collection] = Array.isArray(store[collection]) ? store[collection] : [];
      if (store[collection].some(item => item?.id !== record.id && item?.[field] === record[field])) return { updated: false, record: null };
      const index = store[collection].findIndex(item => item?.id === record.id);
      if (index < 0) return { updated: false, record: null };
      store[collection][index] = record;
      writeFallbackStore(store);
      return { updated: true, record };
    });
  }

  async function createUserIfEmailUnique(user) {
    const email = String(user?.email || '').trim().toLowerCase();
    if (!user?.id || !email) throw new TypeError('User creation requires an ID and email address.');
    const normalizedUser = { ...user, email };
    if (useDatabase) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('users'), hashtext('security-write'))");
        const existing = await client.query(
          "SELECT 1 FROM admin_records WHERE collection='users' AND lower(btrim(data->>'email'))=$1 LIMIT 1",
          [email]
        );
        if (existing.rowCount) {
          await client.query('ROLLBACK');
          return { created: false, user: null };
        }
        await client.query(
          "INSERT INTO admin_records(id, collection, data, updated_at) VALUES($1,'users',$2::jsonb,NOW())",
          [normalizedUser.id, JSON.stringify(normalizedUser)]
        );
        await client.query('COMMIT');
        return { created: true, user: normalizedUser };
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
        if (error.code === '23505') return { created: false, user: null };
        throw error;
      } finally { client.release(); }
    }
    return withCollectionLock('users', async () => {
      const store = readFallbackStore();
      store.users = Array.isArray(store.users) ? store.users : [];
      if (store.users.some(item => String(item?.email || '').trim().toLowerCase() === email)) {
        return { created: false, user: null };
      }
      store.users.unshift(normalizedUser);
      writeFallbackStore(store);
      return { created: true, user: normalizedUser };
    });
  }

  async function updateUserSafely(id, changes) {
    if (!id || !changes || typeof changes !== 'object') throw new TypeError('User update requires an ID and changes.');
    if (useDatabase) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query("SELECT pg_advisory_xact_lock(hashtext('users'), hashtext('security-write'))");
        const rows = await client.query("SELECT id, data FROM admin_records WHERE collection='users' FOR UPDATE");
        const currentRow = rows.rows.find(row => row.id === id);
        if (!currentRow) {
          await client.query('ROLLBACK');
          return { updated: false, reason: 'not_found', user: null };
        }
        const current = currentRow.data;
        const updated = { ...current, ...changes };
        const securityChanged = updated.active !== current.active || updated.role !== current.role || updated.passwordHash !== current.passwordHash;
        if (current.active === true && current.role === 'super_admin'
          && (updated.active !== true || updated.role !== 'super_admin')) {
          const activeAdmins = rows.rows.filter(row => row.data?.active === true && row.data?.role === 'super_admin').length;
          if (activeAdmins <= 1) {
            await client.query('ROLLBACK');
            return { updated: false, reason: 'last_super_admin', user: null };
          }
        }
        if (securityChanged) updated.sessionVersion = (Number.isSafeInteger(current.sessionVersion) && current.sessionVersion >= 0 ? current.sessionVersion : 0) + 1;
        const result = await client.query(
          "UPDATE admin_records SET data=$3::jsonb, updated_at=NOW() WHERE collection='users' AND id=$1 RETURNING id",
          [id, 'users', JSON.stringify(updated)]
        );
        if (!result.rowCount) {
          await client.query('ROLLBACK');
          return { updated: false, reason: 'not_found', user: null };
        }
        await client.query('COMMIT');
        return { updated: true, user: updated };
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch { /* preserve original error */ }
        throw error;
      } finally { client.release(); }
    }
    return withCollectionLock('users', async () => {
      const store = readFallbackStore();
      store.users = Array.isArray(store.users) ? store.users : [];
      const index = store.users.findIndex(item => item?.id === id);
      if (index < 0) return { updated: false, reason: 'not_found', user: null };
      const current = store.users[index];
      const updated = { ...current, ...changes };
      if (current.active === true && current.role === 'super_admin'
        && (updated.active !== true || updated.role !== 'super_admin')) {
        const activeAdmins = store.users.filter(item => item?.active === true && item?.role === 'super_admin').length;
        if (activeAdmins <= 1) return { updated: false, reason: 'last_super_admin', user: null };
      }
      const securityChanged = updated.active !== current.active || updated.role !== current.role || updated.passwordHash !== current.passwordHash;
      if (securityChanged) updated.sessionVersion = (Number.isSafeInteger(current.sessionVersion) && current.sessionVersion >= 0 ? current.sessionVersion : 0) + 1;
      store.users[index] = updated;
      writeFallbackStore(store);
      return { updated: true, user: updated };
    });
  }

  async function saveLeadRecord(lead) {
    await putRecord('leads', lead);
    // Keep the original enquiries.json export in sync during local development.
    // The Admin store remains the primary source; database deployments use PostgreSQL.
    if (!useDatabase) {
      const existing = readJsonFile(ENQUIRIES_FILE, []);
      const records = Array.isArray(existing) ? existing : [];
      const index = records.findIndex(item => item && item.id === lead.id);
      if (index >= 0) records[index] = lead;
      else records.unshift(lead);
      fs.writeFileSync(ENQUIRIES_FILE, JSON.stringify(records, null, 2) + '\n');
    }
    return lead;
  }
  async function deleteRecord(collection, id) {
    if (useDatabase) { await pool.query('DELETE FROM admin_records WHERE collection=$1 AND id=$2', [collection, id]); return; }
    const store = readFallbackStore();
    store[collection] = (store[collection] || []).filter(item => item.id !== id);
    writeFallbackStore(store);
  }
  async function findUserByEmail(email) {
    return (await listRecords('users')).find(user => user.email.toLowerCase() === email.toLowerCase()) || null;
  }
  return {
    readFallbackStore, writeFallbackStore, initStorage, listRecords, getRecord,
    putRecord, createRecordIfUnique, updateRecordIfUnique, createUserIfEmailUnique, updateUserSafely, saveLeadRecord, deleteRecord, findUserByEmail,
  };
}

module.exports = { createStorage };
