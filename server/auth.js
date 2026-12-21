'use strict';

/** Authentication, session and authorization services. */
function createAuthService({ crypto, scrypt, SESSION_TTL, sessionSecret, json, getRecord, putRecord }) {
  async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const key = await scrypt(String(password), salt, 64);
    return `scrypt$${salt}$${Buffer.from(key).toString('hex')}`;
  }
  async function verifyPassword(password, stored) {
    try {
      const parts = String(stored).split('
    } catch { return false; }
  }
  function signSession(userId, sessionVersion = 0) {
    const payload = Buffer.from(JSON.stringify({
      sub: userId,
      sv: Number.isSafeInteger(sessionVersion) && sessionVersion >= 0 ? sessionVersion : 0,
      exp: Date.now() + SESSION_TTL
    })).toString('base64url');
    const signature = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
  }
  function verifySessionDetails(token) {
    try {
      const parts = String(token).split('.');
      if (parts.length !== 2) return null;
      const [payload, signature] = parts;
      if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
      const payloadBytes = Buffer.from(payload, 'base64url');
      const actual = Buffer.from(signature, 'base64url');
      // Node's Base64URL decoder accepts some non-canonical trailing-bit variants.
      // Require a unique textual encoding before verifying or parsing signed claims.
      if (payloadBytes.toString('base64url') !== payload || actual.toString('base64url') !== signature) return null;
      const expected = crypto.createHmac('sha256', sessionSecret).update(payload).digest();
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
      const parsed = JSON.parse(payloadBytes.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      if (typeof parsed.sub !== 'string' || !parsed.sub || !Number.isSafeInteger(parsed.sv) || parsed.sv < 0 || !Number.isSafeInteger(parsed.exp)) return null;
      return parsed.exp > Date.now() ? { userId: parsed.sub, sessionVersion: parsed.sv } : null;
    } catch { return null; }
  }
  function verifySession(token) {
    return verifySessionDetails(token)?.userId || null;
  }
  function cookies(req) {
    const output = {};
    for (const item of String(req.headers.cookie || '').split(';')) {
      const index = item.indexOf('=');
      if (index <= 0) continue;
      const name = item.slice(0, index).trim();
      const rawValue = item.slice(index + 1).trim();
      // A malformed percent-escape in an unrelated cookie must not crash
      // authentication for the entire request.
      try { output[name] = decodeURIComponent(rawValue); }
      catch { output[name] = rawValue; }
    }
    return output;
  }
  async function requireUser(req, res, roles = null) {
    const token = cookies(req).cb_admin_session;
    const session = token && verifySessionDetails(token);
    if (!session) { json(res, 401, { error: 'Please sign in to continue.' }); return null; }
    const user = await getRecord('users', session.userId);
    const currentSessionVersion = Number.isSafeInteger(user?.sessionVersion) && user.sessionVersion >= 0 ? user.sessionVersion : 0;
    if (!user || !user.active || session.sessionVersion !== currentSessionVersion) { json(res, 401, { error: 'Your admin session is no longer active.' }); return null; }
    if (roles && !roles.includes(user.role)) { json(res, 403, { error: 'You do not have permission to perform this action.' }); return null; }
    return user;
  }
  async function logActivity(user, action, entity, entityId, meta = {}) {
    const record = { id: crypto.randomUUID(), userId: user?.id || null, userEmail: user?.email || 'system', action, entity, entityId: entityId || '', meta, createdAt: new Date().toISOString() };
    await putRecord('activity', record);
  }
  function safeUser(user) { return { id: user.id, email: user.email, name: user.name, role: user.role, active: user.active }; }
  function setSessionCookie(res, token) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `cb_admin_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}${secure}`);
  }
  function clearSessionCookie(res) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `cb_admin_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }
  return {
    hashPassword, verifyPassword, signSession, verifySession, verifySessionDetails, cookies,
    requireUser, logActivity, safeUser, setSessionCookie, clearSessionCookie,
  };
}

module.exports = { createAuthService };
);
      if (parts.length !== 3) return false;
      const [scheme, salt, key] = parts;
      if (scheme !== 'scrypt' || !/^[a-f0-9]{32}$/i.test(salt) || !/^[a-f0-9]{128}$/i.test(key)) return false;
      const derived = Buffer.from(await scrypt(String(password), salt, 64));
      const expected = Buffer.from(key, 'hex');
      return expected.length === 64 && derived.length === 64 && crypto.timingSafeEqual(expected, derived);
    } catch { return false; }
  }
  function signSession(userId, sessionVersion = 0) {
    const payload = Buffer.from(JSON.stringify({
      sub: userId,
      sv: Number.isSafeInteger(sessionVersion) && sessionVersion >= 0 ? sessionVersion : 0,
      exp: Date.now() + SESSION_TTL
    })).toString('base64url');
    const signature = crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url');
    return `${payload}.${signature}`;
  }
  function verifySessionDetails(token) {
    try {
      const parts = String(token).split('.');
      if (parts.length !== 2) return null;
      const [payload, signature] = parts;
      if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
      const payloadBytes = Buffer.from(payload, 'base64url');
      const actual = Buffer.from(signature, 'base64url');
      // Node's Base64URL decoder accepts some non-canonical trailing-bit variants.
      // Require a unique textual encoding before verifying or parsing signed claims.
      if (payloadBytes.toString('base64url') !== payload || actual.toString('base64url') !== signature) return null;
      const expected = crypto.createHmac('sha256', sessionSecret).update(payload).digest();
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
      const parsed = JSON.parse(payloadBytes.toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      if (typeof parsed.sub !== 'string' || !parsed.sub || !Number.isSafeInteger(parsed.sv) || parsed.sv < 0 || !Number.isSafeInteger(parsed.exp)) return null;
      return parsed.exp > Date.now() ? { userId: parsed.sub, sessionVersion: parsed.sv } : null;
    } catch { return null; }
  }
  function verifySession(token) {
    return verifySessionDetails(token)?.userId || null;
  }
  function cookies(req) {
    const output = {};
    for (const item of String(req.headers.cookie || '').split(';')) {
      const index = item.indexOf('=');
      if (index <= 0) continue;
      const name = item.slice(0, index).trim();
      const rawValue = item.slice(index + 1).trim();
      // A malformed percent-escape in an unrelated cookie must not crash
      // authentication for the entire request.
      try { output[name] = decodeURIComponent(rawValue); }
      catch { output[name] = rawValue; }
    }
    return output;
  }
  async function requireUser(req, res, roles = null) {
    const token = cookies(req).cb_admin_session;
    const session = token && verifySessionDetails(token);
    if (!session) { json(res, 401, { error: 'Please sign in to continue.' }); return null; }
    const user = await getRecord('users', session.userId);
    const currentSessionVersion = Number.isSafeInteger(user?.sessionVersion) && user.sessionVersion >= 0 ? user.sessionVersion : 0;
    if (!user || !user.active || session.sessionVersion !== currentSessionVersion) { json(res, 401, { error: 'Your admin session is no longer active.' }); return null; }
    if (roles && !roles.includes(user.role)) { json(res, 403, { error: 'You do not have permission to perform this action.' }); return null; }
    return user;
  }
  async function logActivity(user, action, entity, entityId, meta = {}) {
    const record = { id: crypto.randomUUID(), userId: user?.id || null, userEmail: user?.email || 'system', action, entity, entityId: entityId || '', meta, createdAt: new Date().toISOString() };
    await putRecord('activity', record);
  }
  function safeUser(user) { return { id: user.id, email: user.email, name: user.name, role: user.role, active: user.active }; }
  function setSessionCookie(res, token) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `cb_admin_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}${secure}`);
  }
  function clearSessionCookie(res) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `cb_admin_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }
  return {
    hashPassword, verifyPassword, signSession, verifySession, verifySessionDetails, cookies,
    requireUser, logActivity, safeUser, setSessionCookie, clearSessionCookie,
  };
}

module.exports = { createAuthService };
