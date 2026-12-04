const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
let nodemailer;
try { nodemailer = require('nodemailer'); } catch { nodemailer = null; }
let Pool;
try { ({ Pool } = require('pg')); } catch { /* pg is installed by package.json */ }
const sanitizeBlogHtml = require('./lib/blog-sanitizer.cjs');
const { getClientIp, createMemoryRateLimiter, makeRateLimitKey } = require('./lib/request-guard.cjs');
const { mediaSignatureMatches } = require('./lib/media-signature.cjs');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const ENQUIRIES_FILE = path.join(DATA_DIR, 'enquiries.json');
const STORE_FILE = path.join(DATA_DIR, 'admin-store.json');
const SITE_IMAGE_MANIFEST = path.join(DATA_DIR, 'site-image-manifest.json');
const API_PORT = Number(process.env.API_PORT || 3000);
const HOST = '127.0.0.1';
const MAX_BODY = 8 * 1024 * 1024;
const SESSION_TTL = 12 * 60 * 60 * 1000;
const NOTIFY_TO = process.env.ENQUIRY_NOTIFY_TO || 'sid@clearbot.org';
const scrypt = promisify(crypto.scrypt);
const databaseUrl = process.env.DATABASE_URL || '';
const useDatabase = Boolean(databaseUrl && Pool);
const databaseSsl = (() => {
  if (process.env.DATABASE_SSL === 'false') {
    if (databaseUrl) {
      const parsed = new URL(databaseUrl);
      if (parsed.searchParams.has('sslmode') || parsed.searchParams.has('ssl')) {
        throw new Error('DATABASE_SSL=false requires an internal database URL without sslmode/ssl query parameters.');
      }
    }
    return false;
  }
  const ca = process.env.DATABASE_SSL_CA ? process.env.DATABASE_SSL_CA.replace(/\\n/g, '\n') : undefined;
  return { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false', ...(ca ? { ca } : {}) };
})();
const pool = useDatabase ? new Pool({ connectionString: databaseUrl, ssl: databaseSsl, max: 5, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000 }) : null;
const sessionSecret = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'clearbot-local-development-secret-change-before-production');
if (pool) pool.on('error', error => console.error('PostgreSQL idle client error:', error.message));
const memoryRateLimiter = createMemoryRateLimiter();
let rateLimitOperations = 0;
const mailConfigured = Boolean(nodemailer && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const transporter = mailConfigured ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: String(process.env.SMTP_SECURE || 'false') === 'true',
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
}) : null;

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(ENQUIRIES_FILE)) fs.writeFileSync(ENQUIRIES_FILE, '[]\n');
if (!fs.existsSync(STORE_FILE)) fs.writeFileSync(STORE_FILE, JSON.stringify({ users: [], leads: [], blogs: [], projects: [], categories: [], seo: [], activity: [], media: [], siteImages: [] }, null, 2));

function json(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', ...(process.env.NODE_ENV === 'production' ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}), ...extraHeaders });
  res.end(JSON.stringify(payload));
}
function clean(value, max = 1000) { return String(value ?? '').trim().slice(0, max); }
function safeSlug(value) { return clean(value, 180).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function safeContentUrl(value) {
  const url = clean(value, 1200);
  if (!url) return '';
  if (/^https?:\/\/[^\s<>"']+$/i.test(url)) return url;
  if (/^\/(?!\/)[^\s<>"']*$/.test(url)) return url;
  if (/^[a-z0-9][a-z0-9._/-]*(?:[?#][^<>"']*)?$/i.test(url)) return url;
  return '';
}
function readBody(req, maxBytes = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let body = ''; let failed = false;
    req.on('data', chunk => {
      if (failed) return;
      body += chunk;
      if (Buffer.byteLength(body) > maxBytes) {
        failed = true; reject(new Error('Request body too large')); req.resume();
      }
    });
    req.on('end', () => {
      if (failed) return;
      try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}
function readJsonFile(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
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
    const existing = await findUserByEmail(process.env.ADMIN_EMAIL.toLowerCase());
    if (!existing) {
      const user = { id: crypto.randomUUID(), email: process.env.ADMIN_EMAIL.toLowerCase(), name: process.env.ADMIN_NAME || 'Clearbot Super Admin', role: 'super_admin', active: true, passwordHash: await hashPassword(process.env.ADMIN_PASSWORD), createdAt: new Date().toISOString() };
      await putRecord('users', user);
      console.log(`Initial super admin created for ${user.email}`);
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
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(String(password), salt, 64);
  return `scrypt$${salt}$${Buffer.from(key).toString('hex')}`;
}
async function verifyPassword(password, stored) {
  try {
    const [scheme, salt, key] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !key) return false;
    const derived = Buffer.from(await scrypt(String(password), salt, 64));
    const expected = Buffer.from(key, 'hex');
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch { return false; }
}
function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + SESSION_TTL })).toString('base64url');
  const signature = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
function verifySession(token) {
  try {
    const [payload, signature] = String(token).split('.');
    const expected = crypto.createHmac('sha256', sessionSecret).update(payload).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed.exp > Date.now() ? parsed.sub : null;
  } catch { return null; }
}
function cookies(req) {
  const output = {};
  for (const item of String(req.headers.cookie || '').split(';')) {
    const index = item.indexOf('='); if (index > 0) output[item.slice(0, index).trim()] = decodeURIComponent(item.slice(index + 1).trim());
  }
  return output;
}
async function requireUser(req, res, roles = null) {
  const token = cookies(req).cb_admin_session;
  const userId = token && verifySession(token);
  if (!userId) { json(res, 401, { error: 'Please sign in to continue.' }); return null; }
  const user = await getRecord('users', userId);
  if (!user || !user.active) { json(res, 401, { error: 'Your admin session is no longer active.' }); return null; }
  if (roles && !roles.includes(user.role)) { json(res, 403, { error: 'You do not have permission to perform this action.' }); return null; }
  return user;
}
async function logActivity(user, action, entity, entityId, meta = {}) {
  const record = { id: crypto.randomUUID(), userId: user?.id || null, userEmail: user?.email || 'system', action, entity, entityId: entityId || '', meta, createdAt: new Date().toISOString() };
  await putRecord('activity', record);
}
function safeUser(user) { return { id: user.id, email: user.email, name: user.name, role: user.role, active: user.active }; }
async function consumeRateLimit(scope, identity, limit, windowMs) {
  const now = Date.now();
  const bucketKey = makeRateLimitKey(scope, identity);
  if (!useDatabase) return memoryRateLimiter.consume(bucketKey, limit, windowMs, now).allowed;

  const windowStart = Math.floor(now / windowMs) * windowMs;
  const { rows } = await pool.query(`
    INSERT INTO request_rate_limits (bucket_key, window_start_ms, hit_count)
    VALUES ($1, $2, 1)
    ON CONFLICT (bucket_key, window_start_ms)
    DO UPDATE SET hit_count = request_rate_limits.hit_count + 1
    RETURNING hit_count
  `, [bucketKey, windowStart]);

  rateLimitOperations += 1;
  if (rateLimitOperations % 250 === 0) {
    pool.query('DELETE FROM request_rate_limits WHERE window_start_ms < $1', [now - 24 * 60 * 60 * 1000])
      .catch(error => console.error('Rate-limit cleanup failed:', error.message));
  }
  return Number(rows[0]?.hit_count || 0) <= limit;
}

async function releaseRateLimit(scope, identity, windowMs) {
  const now = Date.now();
  const bucketKey = makeRateLimitKey(scope, identity);
  if (!useDatabase) return memoryRateLimiter.release(bucketKey, now);
  const windowStart = Math.floor(now / windowMs) * windowMs;
  await pool.query(
    'UPDATE request_rate_limits SET hit_count = GREATEST(hit_count - 1, 0) WHERE bucket_key = $1 AND window_start_ms = $2',
    [bucketKey, windowStart]
  );
}
function htmlEscape(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }
function sanitizeHtml(input) { return sanitizeBlogHtml(input); }

async function sendEnquiryEmail(enquiry, channel = 'Website') {
  if (!transporter) { console.warn('SMTP is not configured; enquiry saved but email notification was not sent.'); return false; }
  const fields = [
    ['Enquiry ID', enquiry.id], ['Received via', channel], ['Customer', enquiry.fullName], ['Company', enquiry.company],
    ['Email', enquiry.email], ['Phone', enquiry.phone], ['Job title', enquiry.jobTitle],
    ['Country', enquiry.country], ['Region / City', enquiry.region], ['Industry', enquiry.industry],
    ['Waterbody type', enquiry.waterbodyType], ['Cleaning needs', Array.isArray(enquiry.cleaningNeeds) ? enquiry.cleaningNeeds.join(', ') : ''],
    ['Waterbody name', enquiry.waterbodyName], ['Area', enquiry.area ? `${enquiry.area} ${enquiry.areaUnit || ''}` : ''],
    ['Project timeline', enquiry.projectTimeline], ['Project details', enquiry.projectDetails], ['Any comments or suggestions', enquiry.comments],
    ['Interest / message', enquiry.useCase || enquiry.projectDetails || enquiry.formType || 'General enquiry'],
    ['Form type', enquiry.formType], ['Form ID', enquiry.formId],
    ['Source page', enquiry.sourcePage || 'Manual entry'], ['Received at', enquiry.createdAt],
    ...Object.entries(enquiry.formFields || {}).slice(0, 40).map(([key, value]) => [`Form field: ${key}`, value]),
  ];
  const text = fields.map(([label, value]) => `${label}: ${value || '-'}`).join('\n');
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: NOTIFY_TO,
    subject: `New Clearbot enquiry: ${enquiry.fullName || 'New lead'} (${String(enquiry.id).slice(0, 8)})`,
    text,
    html: `<div style="font-family:Arial,sans-serif;max-width:680px"><h2 style="color:#07566b">New Clearbot enquiry</h2><table cellpadding="9" cellspacing="0" style="border-collapse:collapse;width:100%">${fields.map(([label,value]) => `<tr><td style="background:#f2f7f8;border-bottom:1px solid #dae7e9;font-weight:bold;width:150px">${htmlEscape(label)}</td><td style="border-bottom:1px solid #dae7e9">${htmlEscape(value || '-')}</td></tr>`).join('')}</table><p style="color:#667">Open the Clearbot Admin Panel to manage this lead.</p></div>`,
  });
  return true;
}
function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `cb_admin_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}${secure}`);
}
function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `cb_admin_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}
function leadFromPayload(body, source = 'website') {
  const cleanFields = body.formFields && typeof body.formFields === 'object' && !Array.isArray(body.formFields)
    ? Object.fromEntries(Object.entries(body.formFields).slice(0, 40).map(([key, value]) => [clean(key, 120), clean(value, 2000)])) : {};
  return {
    id: crypto.randomUUID(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    fullName: clean(body.fullName || body.name, 120), email: clean(body.email, 254).toLowerCase(),
    phone: clean(body.phone, 40), company: clean(body.company, 160), jobTitle: clean(body.jobTitle, 120),
    country: clean(body.country, 100), region: clean(body.region, 100), industry: clean(body.industry, 120),
    waterbodyType: clean(body.waterbodyType, 100), cleaningNeeds: Array.isArray(body.cleaningNeeds) ? body.cleaningNeeds.map(v => clean(v,120)).slice(0,10) : [],
    waterbodyName: clean(body.waterbodyName, 200), area: clean(body.area, 40), areaUnit: clean(body.areaUnit, 40),
    projectTimeline: clean(body.projectTimeline, 100), projectDetails: clean(body.projectDetails, 3000),
    consent: body.consent === true, useCase: clean(body.useCase || body.message, 5000), comments: clean(body.comments, 3000),
    sourcePage: clean(body.sourcePage, 300), formId: clean(body.formId, 120), formType: clean(body.formType, 120) || 'website-enquiry',
    formFields: cleanFields, source, status: 'new', assignedTo: '', followUpAt: '', notes: [], emailNotification: 'pending'
  };
}
function normalizeLeadUpdate(body, current) {
  const allowed = ['fullName','email','phone','company','jobTitle','country','region','industry','useCase','status','assignedTo','followUpAt','source','projectDetails'];
  const updated = { ...current, updatedAt: new Date().toISOString() };
  for (const key of allowed) if (body[key] !== undefined) updated[key] = clean(body[key], key === 'useCase' || key === 'projectDetails' ? 5000 : 1000);
  if (body.note && clean(body.note, 3000)) updated.notes = [...(Array.isArray(updated.notes) ? updated.notes : []), { id: crypto.randomUUID(), text: clean(body.note, 3000), createdAt: new Date().toISOString(), by: clean(body.noteBy, 160) }];
  return updated;
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method;

  if (method === 'GET' && pathname === '/api/health') return json(res, 200, { status: 'ok', service: 'Clearbot website API', storage: useDatabase ? 'postgresql' : 'local-json', emailConfigured: Boolean(transporter) });

  if (method === 'POST' && pathname === '/api/enquiries') {
    try {
      const clientIp = getClientIp(req.headers, req.socket?.remoteAddress);
      if (!(await consumeRateLimit('enquiry-ip', clientIp, 10, 60 * 60 * 1000))) {
        return json(res, 429, { error: 'Too many enquiries from this connection. Please try again later.' }, { 'Retry-After': '3600' });
      }
      const body = await readBody(req);
      const enquiry = leadFromPayload(body, 'website');
      if (!enquiry.fullName || !enquiry.email || !enquiry.phone) return json(res, 400, { error: 'Please complete your name, email and phone number.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enquiry.email)) return json(res, 400, { error: 'Please enter a valid email address.' });
      if (enquiry.phone.replace(/\D/g, '').length < 6) return json(res, 400, { error: 'Please enter a valid phone number.' });
      if (!(await consumeRateLimit('enquiry-identity', `${enquiry.email}:${clientIp}`, 3, 60 * 60 * 1000))) {
        return json(res, 429, { error: 'Too many enquiries for this email address. Please try again later.' }, { 'Retry-After': '3600' });
      }
      await saveLeadRecord(enquiry);
      sendEnquiryEmail(enquiry, 'Website form').then(async sent => {
        const updated = await getRecord('leads', enquiry.id);
        if (updated) { updated.emailNotification = sent ? 'sent' : 'not_configured'; await saveLeadRecord(updated); }
      }).catch(async error => {
        console.error('Enquiry notification failed:', error.message);
        const updated = await getRecord('leads', enquiry.id);
        if (updated) { updated.emailNotification = 'failed'; await saveLeadRecord(updated); }
      });
      return json(res, 201, { message: 'Thank you. Your enquiry has been received.', enquiryId: enquiry.id });
    } catch (error) { return json(res, error.message === 'Invalid JSON body' ? 400 : error.message === 'Request body too large' ? 413 : 500, { error: error.message || 'Unable to process enquiry.' }); }
  }

  if (method === 'POST' && pathname === '/api/admin/auth/login') {
    try {
      if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) return json(res, 503, { error: 'Admin authentication is not configured. Set SESSION_SECRET in the service environment.' });
      const body = await readBody(req); const email = clean(body.email, 254).toLowerCase(); const password = String(body.password || '');
      const ip = getClientIp(req.headers, req.socket?.remoteAddress);
      const [ipAllowed, accountAllowed] = await Promise.all([
        consumeRateLimit('login-ip', ip, 12, 15 * 60 * 1000),
        consumeRateLimit('login-identity', `${email}:${ip}`, 8, 15 * 60 * 1000),
      ]);
      if (!ipAllowed || !accountAllowed) return json(res, 429, { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' }, { 'Retry-After': '900' });
      const user = await findUserByEmail(email);
      if (!user || !user.active || !(await verifyPassword(password, user.passwordHash))) return json(res, 401, { error: 'Email or password is incorrect.' });
      // Successful logins must not consume the failed-attempt lockout budget.
      await Promise.all([
        releaseRateLimit('login-ip', ip, 15 * 60 * 1000),
        releaseRateLimit('login-identity', `${email}:${ip}`, 15 * 60 * 1000),
      ]);
      setSessionCookie(res, signSession(user.id));
      await logActivity(user, 'login', 'auth', user.id);
      return json(res, 200, { user: safeUser(user) });
    } catch (error) { return json(res, 500, { error: error.message || 'Unable to sign in.' }); }
  }
  if (method === 'GET' && pathname === '/api/admin/auth/me') {
    const user = await requireUser(req, res); if (!user) return;
    return json(res, 200, { user: safeUser(user) });
  }
  if (method === 'POST' && pathname === '/api/admin/auth/logout') {
    const userId = verifySession(cookies(req).cb_admin_session || ''); const user = userId ? await getRecord('users', userId) : null;
    if (user) await logActivity(user, 'logout', 'auth', user.id);
    clearSessionCookie(res); return json(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/public/projects') {
    const projects = (await listRecords('projects'))
      .filter(p => p.status === 'published')
      .sort((a,b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    return json(res, 200, { projects: projects.map(({ internalNotes, ...item }) => item) });
  }
  if (method === 'GET' && pathname === '/api/public/blogs') {
    const blogs = (await listRecords('blogs')).filter(b => b.status === 'published' || (b.status === 'scheduled' && b.publishAt && new Date(b.publishAt).getTime() <= Date.now())).sort((a,b) => String(b.publishAt || b.updatedAt).localeCompare(String(a.publishAt || a.updatedAt)));
    return json(res, 200, { blogs: blogs.map(({ content, ...item }) => item) });
  }
  if (method === 'GET' && pathname.startsWith('/api/public/blog/')) {
    const slug = decodeURIComponent(pathname.slice('/api/public/blog/'.length));
    const blog = (await listRecords('blogs')).find(b => b.slug === slug && (b.status === 'published' || (b.status === 'scheduled' && b.publishAt && new Date(b.publishAt).getTime() <= Date.now())));
    return blog ? json(res, 200, { blog: { ...blog, content: sanitizeBlogHtml(blog.content) } }) : json(res, 404, { error: 'Blog not found.' });
  }
  if (method === 'GET' && pathname === '/api/public/client-partners') {
    const now = Date.now();
    const partners = (await listRecords('clientPartners'))
      .filter(item => {
        if (item.active !== true || !item.image) return false;
        const start = item.publishAt ? new Date(item.publishAt).getTime() : 0;
        const end = item.unpublishAt ? new Date(item.unpublishAt).getTime() : Infinity;
        return Number.isFinite(start) && start <= now && end > now;
      })
      .sort((a, b) => {
        const order = Number(a.priority || 0) - Number(b.priority || 0);
        return order || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      })
      .map(({ id, name, image, alt, priority }) => ({ id, name, image, alt, priority }));
    return json(res, 200, { partners });
  }
  if (method === 'GET' && pathname === '/api/public/site-images') {
    const manifest = readJsonFile(SITE_IMAGE_MANIFEST, []);
    const overrides = await listRecords('siteImages');
    const images = manifest.map((item) => {
      const saved = overrides.find((entry) => entry.id === item.id) || {};
      return { id: item.id, url: saved.url || '', videoUrl: saved.videoUrl || '' };
    });
    return json(res, 200, { images });
  }
  if (method === 'GET' && pathname === '/api/public/seo') {
    const pagePath = clean(url.searchParams.get('path') || '/', 300);
    const seo = (await listRecords('seo')).find(item => item.path === pagePath);
    return json(res, 200, { seo: seo?.fields || null });
  }
  if (method === 'GET' && pathname.startsWith('/api/uploads/')) {
    const id = clean(pathname.slice('/api/uploads/'.length), 80);
    if (useDatabase) {
      const { rows } = await pool.query('SELECT filename,mime_type,data FROM admin_media WHERE id=$1', [id]);
      if (!rows[0]) return json(res, 404, { error: 'Image not found.' });
      res.writeHead(200, { 'Content-Type': rows[0].mime_type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
      return res.end(rows[0].data);
    }
    const media = await getRecord('media', id);
    if (!media) return json(res, 404, { error: 'Image not found.' });
    const buffer = Buffer.from(media.data, 'base64');
    res.writeHead(200, { 'Content-Type': media.mimeType, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    return res.end(buffer);
  }

  if (pathname.startsWith('/api/admin/')) {
    const user = await requireUser(req, res); if (!user) return;
    const canLeads = ['super_admin','sales'].includes(user.role);
    const canContent = ['super_admin','marketing'].includes(user.role);
    const isSuper = user.role === 'super_admin';

    if (pathname === '/api/admin/client-partners' && method === 'GET') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      return json(res, 200, { partners: await listRecords('clientPartners') });
    }

    if (pathname === '/api/admin/client-partners' && method === 'POST') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const body = await readBody(req);
      const name = clean(body.name, 160);
      const image = clean(body.image, 800);
      const alt = clean(body.alt || name, 300);
      const priority = Number(body.priority ?? 0);
      const publishAt = clean(body.publishAt, 80);
      const unpublishAt = clean(body.unpublishAt, 80);
      const validImage = value => /^\/api\/uploads\/[a-f0-9-]{20,80}$/i.test(value);
      const validDate = value => !value || Number.isFinite(new Date(value).getTime());

      if (!name || !validImage(image)) {
        return json(res, 400, { error: 'Partner name and uploaded logo are required.' });
      }
      if (!Number.isFinite(priority) || !validDate(publishAt) || !validDate(unpublishAt)) {
        return json(res, 400, { error: 'Invalid priority or schedule date.' });
      }
      if (publishAt && unpublishAt && new Date(unpublishAt) <= new Date(publishAt)) {
        return json(res, 400, { error: 'Unpublish date must be after publish date.' });
      }

      const now = new Date().toISOString();
      const partner = {
        id: crypto.randomUUID(), name, image, alt, priority,
        active: body.active !== false, publishAt, unpublishAt,
        createdAt: now, updatedAt: now, updatedBy: user.email
      };
      await putRecord('clientPartners', partner);
      await logActivity(user, 'created', 'client_partner', partner.id, { name });
      return json(res, 201, { partner });
    }

    const clientPartnerMatch = pathname.match(/^\/api\/admin\/client-partners\/([^/]+)$/);
    if (clientPartnerMatch && ['PATCH', 'DELETE'].includes(method)) {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const id = decodeURIComponent(clientPartnerMatch[1]);
      const current = await getRecord('clientPartners', id);
      if (!current) return json(res, 404, { error: 'Partner not found.' });

      if (method === 'DELETE') {
        await deleteRecord('clientPartners', id);
        await logActivity(user, 'deleted', 'client_partner', id, { name: current.name });
        return json(res, 200, { ok: true });
      }

      const body = await readBody(req);
      const updated = { ...current, updatedAt: new Date().toISOString(), updatedBy: user.email };
      if (body.name !== undefined) updated.name = clean(body.name, 160);
      if (body.alt !== undefined) updated.alt = clean(body.alt, 300);
      if (body.image !== undefined) {
        const image = clean(body.image, 800);
        if (!/^\/api\/uploads\/[a-f0-9-]{20,80}$/i.test(image)) {
          return json(res, 400, { error: 'Choose a logo uploaded to the media library.' });
        }
        updated.image = image;
      }
      if (body.active !== undefined) updated.active = body.active === true;
      if (body.priority !== undefined) {
        const priority = Number(body.priority);
        if (!Number.isFinite(priority)) return json(res, 400, { error: 'Invalid priority.' });
        updated.priority = priority;
      }
      if (body.publishAt !== undefined) updated.publishAt = clean(body.publishAt, 80);
      if (body.unpublishAt !== undefined) updated.unpublishAt = clean(body.unpublishAt, 80);

      const validDate = value => !value || Number.isFinite(new Date(value).getTime());
      if (!validDate(updated.publishAt) || !validDate(updated.unpublishAt)) {
        return json(res, 400, { error: 'Invalid schedule date.' });
      }
      if (updated.publishAt && updated.unpublishAt && new Date(updated.unpublishAt) <= new Date(updated.publishAt)) {
        return json(res, 400, { error: 'Unpublish date must be after publish date.' });
      }
      if (!updated.name || !updated.image) {
        return json(res, 400, { error: 'Partner name and logo are required.' });
      }

      await putRecord('clientPartners', updated);
      await logActivity(user, 'updated', 'client_partner', id, { name: updated.name });
      return json(res, 200, { partner: updated });
    }
    if (method === 'POST' && pathname === '/api/admin/client-partners/import-originals') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      if (!useDatabase) return json(res, 409, { error: 'Original logo import requires PostgreSQL storage. No records were changed.' });

      const originals = [
        { id: 'legacy-client-logo-01', name: 'Client Partner 1', filename: '13-01-01.png', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/68930ea746cc496e4f63efb3_13-01-01.png' },
        { id: 'legacy-client-logo-02', name: 'Client Partner 2', filename: '1.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191a1c1100344b38e82df2_1.svg' },
        { id: 'legacy-client-logo-03', name: 'Client Partner 3', filename: '2.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191c57ce9037c17715931d_2.svg' },
        { id: 'legacy-client-logo-04', name: 'Client Partner 4', filename: '3.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191c628ddd5db18269b23c_3.svg' },
        { id: 'legacy-client-logo-05', name: 'Client Partner 5', filename: '4.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191c728a76da7c1f663b60_4.svg' },
        { id: 'legacy-client-logo-06', name: 'Client Partner 6', filename: '5.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191c84c9229c2a57926d74_5.svg' },
        { id: 'legacy-client-logo-07', name: 'Gaya', filename: 'Gaya.png', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/695362245b5f2edd6cb3aef1_Gaya.png' },
        { id: 'legacy-client-logo-08', name: 'SVM', filename: 'SVM.png', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/695363207de4841a1d799d03_SVM.png' },
        { id: 'legacy-client-logo-09', name: 'Willowood', filename: 'Willowood.png', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/695cd9408d0d5707e2b2ff41_Willowood.png' },
        { id: 'legacy-client-logo-10', name: 'Client Partner 10', filename: '6.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191cb98abeb6c6f909bc68_6.svg' },
        { id: 'legacy-client-logo-11', name: 'Client Partner 11', filename: '7.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191cc70d9854c8638b8a5e_7.svg' },
        { id: 'legacy-client-logo-12', name: 'Client Partner 12', filename: '8.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191cd2cdfb4b348383b82f_8.svg' },
        { id: 'legacy-client-logo-13', name: 'Client Partner 13', filename: '9.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191cdcce9037c17716116c_9.svg' },
        { id: 'legacy-client-logo-14', name: 'Client Partner 14', filename: '11.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191cf18ddd5db18269b23c_11.svg' },
        { id: 'legacy-client-logo-15', name: 'Client Partner 15', filename: '12.svg', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/67191d046614055a61d969d7_12.svg' },
        { id: 'legacy-client-logo-16', name: 'Amrut', filename: 'Amrut.png', url: 'https://cdn.prod.website-files.com/61a489c699dcac373eae3b8b/69536288fc2a278fa09785b9_Amrut.png' }
      ];

      const imported = [];
      const skipped = [];
      const failed = [];

      for (let index = 0; index < originals.length; index++) {
        const item = originals[index];
        let mediaId = null;

        try {
          if (await getRecord('clientPartners', item.id)) {
            skipped.push(item.id);
            continue;
          }

          const response = await fetch(item.url, {
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
            headers: { Accept: 'image/png,image/svg+xml' }
          });

          if (!response.ok) throw new Error(`CDN returned HTTP ${response.status}`);

          const mime = (response.headers.get('content-type') || '')
            .split(';')[0].trim().toLowerCase();

          if (!['image/png', 'image/svg+xml'].includes(mime)) {
            throw new Error(`Unsupported image type: ${mime || 'unknown'}`);
          }

          const contentLength = Number(response.headers.get('content-length') || 0);
          if (contentLength > 2 * 1024 * 1024) throw new Error('Logo exceeds 2 MB');

          const buffer = Buffer.from(await response.arrayBuffer());
          if (!buffer.length || buffer.length > 2 * 1024 * 1024) {
            throw new Error('Invalid or oversized logo');
          }

          mediaId = crypto.randomUUID();

          await pool.query(
            'INSERT INTO admin_media(id,filename,mime_type,data) VALUES($1,$2,$3,$4)',
            [mediaId, item.filename, mime, buffer]
          );

          const now = new Date().toISOString();
          const partner = {
            id: item.id,
            name: item.name,
            image: '/api/uploads/' + mediaId,
            alt: item.name,
            active: true,
            priority: (index + 1) * 10,
            publishAt: '',
            unpublishAt: '',
            createdAt: now,
            updatedAt: now,
            origin: 'legacy-homepage',
            updatedBy: user.email
          };

          const inserted = await pool.query(
            'INSERT INTO admin_records(id,collection,data,updated_at) VALUES($1,$2,$3::jsonb,NOW()) ON CONFLICT(id) DO NOTHING RETURNING id',
            [partner.id, 'clientPartners', JSON.stringify(partner)]
          );

          if (!inserted.rowCount) {
            await pool.query('DELETE FROM admin_media WHERE id=$1', [mediaId]);
            skipped.push(item.id);
            continue;
          }

          imported.push(item.id);
        } catch (error) {
          if (mediaId) {
            try { await pool.query('DELETE FROM admin_media WHERE id=$1', [mediaId]); } catch {}
          }
          failed.push({
            id: item.id,
            error: String(error?.message || error).slice(0, 180)
          });
        }
      }

      return json(res, 200, {
        imported: imported.length,
        skipped: skipped.length,
        failed: failed.length,
        errors: failed
      });
    }
    if (method === 'GET' && pathname === '/api/admin/site-images') {
      if (!canContent) return json(res,403,{error:'Content management permission required.'});
      const manifest = readJsonFile(SITE_IMAGE_MANIFEST, []);
      const overrides = await listRecords('siteImages');
      return json(res,200,{ images: manifest.map(item => { const saved = overrides.find(entry => entry.id === item.id) || {}; return { ...item, url: saved.url || '', videoUrl: saved.videoUrl || '' }; }) });
    }
    if (method === 'PUT' && pathname === '/api/admin/site-images') {
      if (!canContent) return json(res,403,{error:'Content management permission required.'});
      const body = await readBody(req);
      const id = clean(body.id,240);
      const manifest = readJsonFile(SITE_IMAGE_MANIFEST, []);
      if (!manifest.some(item => item.id === id)) return json(res,404,{error:'Image slot not found.'});

      const hasUrl = Object.prototype.hasOwnProperty.call(body, 'url');
      const hasVideo = Object.prototype.hasOwnProperty.call(body, 'videoUrl');
      if (!hasUrl && !hasVideo) return json(res,400,{error:'No media field supplied.'});

      const urlValue = hasUrl ? clean(body.url,800) : undefined;
      const videoValue = hasVideo ? clean(body.videoUrl,800) : undefined;
      const validUpload = value => !value || /^\/api\/uploads\/[a-f0-9-]{20,80}$/i.test(value);
      if (hasUrl && !validUpload(urlValue)) return json(res,400,{error:'Choose an image uploaded to the media library.'});
      if (hasVideo && !validUpload(videoValue)) return json(res,400,{error:'Choose a video uploaded to the media library.'});

      const existing = await getRecord('siteImages', id);
      const record = { ...(existing || {}), id, updatedAt: new Date().toISOString(), updatedBy: user.email };
      if (hasUrl) record.url = urlValue;
      if (hasVideo) record.videoUrl = videoValue;
      if (!record.url && !record.videoUrl) await deleteRecord('siteImages',id);
      else await putRecord('siteImages',record);

      await logActivity(user, (hasVideo ? videoValue : urlValue) ? 'updated' : 'reset', 'site_image', id);
      return json(res,200,{ok:true,id,url:record.url || '',videoUrl:record.videoUrl || ''});
    }
    if (method === 'GET' && pathname === '/api/admin/settings') {
      return json(res, 200, { notifyTo: NOTIFY_TO, emailConfigured: Boolean(transporter), database: useDatabase ? 'PostgreSQL' : 'Local JSON (development only)', roles: ['super_admin','sales','marketing'] });
    }
    if (method === 'GET' && pathname === '/api/admin/dashboard') {
      const [leads, blogs] = await Promise.all([listRecords('leads'), listRecords('blogs')]);
      const counts = {}; for (const lead of leads) counts[lead.status || 'new'] = (counts[lead.status || 'new'] || 0) + 1;
      const today = new Date().toISOString().slice(0,10);
      return json(res, 200, { totalLeads: leads.length, newToday: leads.filter(l => String(l.createdAt || '').slice(0,10) === today).length, statuses: counts, totalBlogs: blogs.length, publishedBlogs: blogs.filter(b => b.status === 'published').length, drafts: blogs.filter(b => b.status === 'draft').length, recentLeads: canLeads ? leads.slice(0,8).map(({ notes, formFields, ...item }) => item) : [] });
    }
    if (pathname === '/api/admin/leads' && method === 'GET') {
      if (!canLeads) return json(res, 403, { error: 'Lead management permission required.' });
      let leads = await listRecords('leads');
      const status = clean(url.searchParams.get('status'), 50); const q = clean(url.searchParams.get('q'), 150).toLowerCase();
      if (status && status !== 'all') leads = leads.filter(l => l.status === status);
      if (q) leads = leads.filter(l => [l.fullName,l.email,l.company,l.country,l.phone].some(v => String(v || '').toLowerCase().includes(q)));
      return json(res, 200, { total: leads.length, leads });
    }
    if (pathname === '/api/admin/leads' && method === 'POST') {
      if (!canLeads) return json(res, 403, { error: 'Lead management permission required.' });
      const body = await readBody(req); const lead = leadFromPayload(body, clean(body.source, 60) || 'manual');
      if (!lead.fullName || !lead.email || !lead.phone) return json(res, 400, { error: 'Name, email and phone are required.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return json(res, 400, { error: 'Enter a valid email address.' });
      lead.emailNotification = 'pending';
      await saveLeadRecord(lead); await logActivity(user, 'created', 'lead', lead.id, { source: lead.source });
      sendEnquiryEmail(lead, 'Manual enquiry').then(async sent => { const v=await getRecord('leads',lead.id); if(v){v.emailNotification=sent?'sent':'not_configured'; await saveLeadRecord(v);} }).catch(async e=>{console.error('Manual enquiry email failed:',e.message); const v=await getRecord('leads',lead.id); if(v){v.emailNotification='failed'; await saveLeadRecord(v);} });
      return json(res, 201, { lead });
    }
    const leadMatch = pathname.match(/^\/api\/admin\/leads\/([^/]+)$/);
    if (leadMatch && method === 'PATCH') {
      if (!canLeads) return json(res, 403, { error: 'Lead management permission required.' });
      const id = decodeURIComponent(leadMatch[1]); const current = await getRecord('leads', id);
      if (!current) return json(res, 404, { error: 'Lead not found.' });
      const body = await readBody(req); const updated = normalizeLeadUpdate(body, current);
      await saveLeadRecord(updated); await logActivity(user, 'updated', 'lead', id, { status: updated.status });
      return json(res, 200, { lead: updated });
    }
    if (pathname === '/api/admin/projects' && method === 'GET') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      return json(res, 200, { projects: await listRecords('projects') });
    }
    if (pathname === '/api/admin/projects' && method === 'POST') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const body = await readBody(req);
      const title = clean(body.title, 220);
      const slug = safeSlug(body.slug || title);
      if (!title || !slug) return json(res, 400, { error: 'Project title is required.' });
      if ((await listRecords('projects')).some(p => p.slug === slug)) return json(res, 409, { error: 'This project URL already exists. Choose another slug.' });
      const status = body.status === 'published' ? 'published' : 'draft';
      const project = {
        id: crypto.randomUUID(), title, slug,
        location: clean(body.location, 180), category: clean(body.category, 120),
        summary: clean(body.summary, 1200), image: safeContentUrl(body.image),
        videoUrl: safeContentUrl(body.videoUrl), detailUrl: safeContentUrl(body.detailUrl),
        status, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        createdBy: user.email
      };
      await putRecord('projects', project);
      await logActivity(user, 'created', 'project', project.id, { title, status });
      return json(res, 201, { project });
    }
    const projectMatch = pathname.match(/^\/api\/admin\/projects\/([^/]+)$/);
    if (projectMatch && ['PATCH', 'DELETE'].includes(method)) {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const id = decodeURIComponent(projectMatch[1]);
      const current = await getRecord('projects', id);
      if (!current) return json(res, 404, { error: 'Project not found.' });
      if (method === 'DELETE') {
        await deleteRecord('projects', id);
        await logActivity(user, 'deleted', 'project', id, { title: current.title });
        return json(res, 200, { ok: true });
      }
      const body = await readBody(req);
      const updated = { ...current, updatedAt: new Date().toISOString() };
      for (const key of ['title','location','category','summary','image','videoUrl','detailUrl']) {
        if (body[key] !== undefined) updated[key] = ['image','videoUrl','detailUrl'].includes(key) ? safeContentUrl(body[key]) : clean(body[key], 1200);
      }
      if (body.slug !== undefined) {
        const slug = safeSlug(body.slug);
        if (!slug) return json(res, 400, { error: 'Project URL slug is required.' });
        if ((await listRecords('projects')).some(p => p.id !== id && p.slug === slug)) return json(res, 409, { error: 'This project URL already exists.' });
        updated.slug = slug;
      }
      if (body.status !== undefined) updated.status = body.status === 'published' ? 'published' : 'draft';
      await putRecord('projects', updated);
      await logActivity(user, 'updated', 'project', id, { title: updated.title, status: updated.status });
      return json(res, 200, { project: updated });
    }
    if (pathname === '/api/admin/blogs' && method === 'GET') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const blogs = await listRecords('blogs'); return json(res, 200, { blogs });
    }
    if (pathname === '/api/admin/blogs' && method === 'POST') {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const body = await readBody(req); const title = clean(body.title, 220); const slug = safeSlug(body.slug || title);
      if (!title || !slug) return json(res, 400, { error: 'Blog title is required.' });
      if ((await listRecords('blogs')).some(b => b.slug === slug)) return json(res, 409, { error: 'This blog URL already exists. Choose another slug.' });
      const status = ['draft','published','scheduled'].includes(body.status) ? body.status : 'draft';
      const blog = { id: crypto.randomUUID(), title, slug, excerpt: clean(body.excerpt, 500), content: sanitizeHtml(body.content), featuredImage: safeContentUrl(body.featuredImage), imageAlt: clean(body.imageAlt, 300), category: clean(body.category, 100), tags: Array.isArray(body.tags) ? body.tags.map(v=>clean(v,60)).slice(0,20) : [], author: clean(body.author,120) || user.name, status, publishAt: clean(body.publishAt,80) || (status === 'published' ? new Date().toISOString() : ''), seo: body.seo && typeof body.seo === 'object' ? body.seo : {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      await putRecord('blogs', blog); await logActivity(user, 'created', 'blog', blog.id, { title }); return json(res, 201, { blog });
    }
    const blogMatch = pathname.match(/^\/api\/admin\/blogs\/([^/]+)$/);
    if (blogMatch && ['PATCH','DELETE'].includes(method)) {
      if (!canContent) return json(res, 403, { error: 'Content management permission required.' });
      const id = decodeURIComponent(blogMatch[1]); const current = await getRecord('blogs', id); if (!current) return json(res, 404, { error: 'Blog not found.' });
      if (method === 'DELETE') { await deleteRecord('blogs', id); await logActivity(user, 'deleted', 'blog', id, { title: current.title }); return json(res, 200, { ok: true }); }
      const body = await readBody(req); const updated = { ...current, updatedAt: new Date().toISOString() };
      for (const key of ['title','excerpt','content','featuredImage','imageAlt','category','author','publishAt']) if (body[key] !== undefined) updated[key] = key === 'content' ? sanitizeHtml(body[key]) : key === 'featuredImage' ? safeContentUrl(body[key]) : clean(body[key], 2000);
      if (body.slug !== undefined) { const slug = safeSlug(body.slug); if ((await listRecords('blogs')).some(b=>b.id!==id && b.slug===slug)) return json(res,409,{error:'This blog URL already exists.'}); updated.slug=slug; }
      if (Array.isArray(body.tags)) updated.tags=body.tags.map(v=>clean(v,60)).slice(0,20);
      if (body.seo && typeof body.seo === 'object') updated.seo=body.seo;
      if (['draft','published','scheduled'].includes(body.status)) { updated.status=body.status; if (body.status==='published' && current.status!=='published') updated.publishAt=new Date().toISOString(); }
      await putRecord('blogs', updated); await logActivity(user, 'updated', 'blog', id, { status: updated.status }); return json(res,200,{blog:updated});
    }
    if (pathname === '/api/admin/categories' && method === 'GET') {
      if (!canContent) return json(res,403,{error:'Content management permission required.'}); return json(res,200,{categories:await listRecords('categories')});
    }
    if (pathname === '/api/admin/categories' && method === 'POST') {
      if (!canContent) return json(res,403,{error:'Content management permission required.'}); const body=await readBody(req); const name=clean(body.name,100); const slug=safeSlug(body.slug||name); if(!name) return json(res,400,{error:'Category name is required.'}); if((await listRecords('categories')).some(c=>c.slug===slug)) return json(res,409,{error:'Category already exists.'}); const category={id:crypto.randomUUID(),name,slug,createdAt:new Date().toISOString()}; await putRecord('categories',category); await logActivity(user,'created','category',category.id); return json(res,201,{category});
    }
    if (pathname === '/api/admin/seo' && method === 'GET') {
      if (!canContent) return json(res,403,{error:'SEO management permission required.'}); return json(res,200,{pages:await listRecords('seo')});
    }
    if (pathname === '/api/admin/seo' && method === 'PUT') {
      if (!canContent) return json(res,403,{error:'SEO management permission required.'}); const body=await readBody(req); const pagePath=clean(body.path,300); if(!pagePath.startsWith('/')) return json(res,400,{error:'Page path must start with /.'});
      const id=`seo:${pagePath}`; const record={id,path:pagePath,fields:{title:clean(body.title,220),description:clean(body.description,500),keywords:clean(body.keywords,500),canonical:clean(body.canonical,500),robots:clean(body.robots,40)||'index,follow',ogTitle:clean(body.ogTitle,220),ogDescription:clean(body.ogDescription,500),ogImage:clean(body.ogImage,800)},updatedAt:new Date().toISOString(),updatedBy:user.email};
      await putRecord('seo',record); await logActivity(user,'updated','seo',pagePath); return json(res,200,{seo:record});
    }
    if (pathname === '/api/admin/users' && method === 'GET') {
      if (!isSuper) return json(res,403,{error:'Super Admin permission required.'}); const users=await listRecords('users'); return json(res,200,{users:users.map(safeUser)});
    }
    if (pathname === '/api/admin/users' && method === 'POST') {
      if (!isSuper) return json(res,403,{error:'Super Admin permission required.'}); const body=await readBody(req); const email=clean(body.email,254).toLowerCase(); const name=clean(body.name,140); const password=String(body.password||''); const role=['super_admin','sales','marketing'].includes(body.role)?body.role:'sales';
      if(!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length<12) return json(res,400,{error:'Enter a name, valid email and password of at least 12 characters.'});
      if(await findUserByEmail(email)) return json(res,409,{error:'A user with this email already exists.'});
      const newUser={id:crypto.randomUUID(),email,name,role,active:true,passwordHash:await hashPassword(password),createdAt:new Date().toISOString()}; await putRecord('users',newUser); await logActivity(user,'created','user',newUser.id,{email,role}); return json(res,201,{user:safeUser(newUser)});
    }
    const userMatch=pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
    if(userMatch && method==='PATCH') {
      if(!isSuper) return json(res,403,{error:'Super Admin permission required.'}); const id=decodeURIComponent(userMatch[1]); const existing=await getRecord('users',id); if(!existing) return json(res,404,{error:'User not found.'}); const body=await readBody(req); if(id===user.id && body.active===false) return json(res,400,{error:'You cannot disable your own account.'}); const updated={...existing};
      if(body.name!==undefined) updated.name=clean(body.name,140); if(body.active!==undefined) updated.active=Boolean(body.active); if(['super_admin','sales','marketing'].includes(body.role)) updated.role=body.role; if(body.password){if(String(body.password).length<12) return json(res,400,{error:'Password must be at least 12 characters.'}); updated.passwordHash=await hashPassword(body.password);} await putRecord('users',updated); await logActivity(user,'updated','user',id); return json(res,200,{user:safeUser(updated)});
    }
    if (method === 'GET' && pathname === '/api/admin/activity') {
      if (!isSuper) return json(res,403,{error:'Super Admin permission required.'}); return json(res,200,{activity:(await listRecords('activity')).slice(0,100)});
    }
    if (method === 'POST' && pathname === '/api/admin/uploads') {
      if (!canContent) return json(res,403,{error:'Content management permission required.'});
      const body = await readBody(req, 42 * 1024 * 1024);
      const match = String(body.dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp|gif)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) return json(res,400,{error:'Supported formats: JPG, PNG, WEBP, GIF, MP4, WebM or MOV.'});
      const buffer = Buffer.from(match[2],'base64');
      if (!mediaSignatureMatches(buffer, match[1])) return json(res,415,{error:'The uploaded file content does not match its declared media type.'});
      const isVideo = match[1].startsWith('video/');
      const maxSize = isVideo ? 30 * 1024 * 1024 : 5 * 1024 * 1024;
      if (buffer.length > maxSize) return json(res,413,{error:isVideo ? 'Video must be 30 MB or smaller.' : 'Image must be 5 MB or smaller.'});
      const id = crypto.randomUUID();
      const filename = clean(body.filename,160) || (isVideo ? 'product-video' : 'blog-image');
      if (useDatabase) await pool.query('INSERT INTO admin_media(id,filename,mime_type,data) VALUES($1,$2,$3,$4)',[id,filename,match[1],buffer]);
      else await putRecord('media',{id,filename,mimeType:match[1],data:buffer.toString('base64'),createdAt:new Date().toISOString()});
      return json(res,201,{url:`/api/uploads/${id}`,id});
    }
    return json(res,404,{error:'Admin API route not found.'});
  }
  return json(res,404,{error:'API route not found.'});
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      await storageReady;
      await handleApi(req, res, url);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res,405,{error:'Method not allowed'});
    let pathname; try { pathname=decodeURIComponent(url.pathname); } catch { return json(res,400,{error:'Invalid URL'}); }
    if(pathname==='/') pathname='/index.html';
    const filePath=path.resolve(ROOT,'.'+pathname);
    if(!filePath.startsWith(ROOT+path.sep) && filePath!==ROOT) return json(res,403,{error:'Forbidden'});
    fs.stat(filePath,(err,stat)=>{
      if(err||!stat.isFile()) return json(res,404,{error:'Page not found'});
      const ext=path.extname(filePath).toLowerCase(); const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.xml':'application/xml; charset=utf-8'};
      res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()',...(process.env.NODE_ENV==='production'?{'Strict-Transport-Security':'max-age=31536000'}:{})}); if(req.method==='HEAD') return res.end(); fs.createReadStream(filePath).pipe(res);
    });
  } catch(error) {
    console.error('API error:',error);
    if(!res.headersSent) json(res,500,{error:'Internal server error. Please try again.'});
  }
});
const storageReady = initStorage().then(async () => {
  if (!useDatabase && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    if (String(process.env.ADMIN_PASSWORD).length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
    const existing = await findUserByEmail(process.env.ADMIN_EMAIL.toLowerCase());
    if (!existing) {
      const user={id:crypto.randomUUID(),email:process.env.ADMIN_EMAIL.toLowerCase(),name:process.env.ADMIN_NAME||'Clearbot Super Admin',role:'super_admin',active:true,passwordHash:await hashPassword(process.env.ADMIN_PASSWORD),createdAt:new Date().toISOString()};
      await putRecord('users',user); console.log(`Initial local super admin created for ${user.email}`);
    }
  }
}).catch(error => { console.error('Storage initialization failed:',error); throw error; });

storageReady.then(() => {
  server.listen(API_PORT, HOST, () => console.log(`Clearbot API listening on http://${HOST}:${API_PORT}\nAPI health: http://${HOST}:${API_PORT}/api/health\nStorage: ${useDatabase ? 'PostgreSQL' : 'local JSON'}; SMTP configured: ${Boolean(transporter)}`));
}).catch(error => {
  console.error('Fatal startup error:', error.message);
  process.exit(1);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down Clearbot API.`);
  server.close(async () => {
    try { if (pool) await pool.end(); }
    catch (error) { console.error('Database shutdown error:', error.message); }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
