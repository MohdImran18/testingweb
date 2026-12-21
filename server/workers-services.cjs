'use strict';

const encoder = new TextEncoder();
function bytesToBase64Url(bytes) { let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary).replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_'); }
function base64UrlToBytes(value) { const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/'); const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4); return Uint8Array.from(atob(padded), character => character.charCodeAt(0)); }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>\"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' })[character]); }

function createWorkerSessionService({ crypto, secret, ttlMs = 12 * 60 * 60 * 1000, now = () => Date.now() }) {
  if (!crypto?.subtle || !secret || String(secret).length < 32) throw new Error('Worker sessions require Web Crypto and a secret of at least 32 characters.');
  const keyPromise = crypto.subtle.importKey('raw', encoder.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  async function signSession(userId) { if (!userId) throw new Error('A user ID is required to create a session.'); const payload = bytesToBase64Url(encoder.encode(JSON.stringify({ sub: String(userId), exp: now() + ttlMs }))); const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await keyPromise, encoder.encode(payload))); return payload + '.' + bytesToBase64Url(signature); }
  async function verifySession(token) { try { const parts = String(token).split('.'); if (parts.length !== 2 || !parts[0] || !parts[1]) return null; const [payload, signature] = parts; const parsed = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))); if (!parsed?.sub || !Number.isFinite(parsed.exp) || parsed.exp <= now()) return null; const valid = await crypto.subtle.verify('HMAC', await keyPromise, base64UrlToBytes(signature), encoder.encode(payload)); return valid ? parsed.sub : null; } catch { return null; } }
  return { signSession, verifySession };
}

function createD1RateLimiter({ db, now = () => Date.now() }) {
  if (!db?.prepare) throw new Error('A D1-compatible database binding is required.');
  async function keyFor(scope, identity) { const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(String(scope) + ':' + String(identity || 'unknown'))); return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join(''); }
  async function consume(scope, identity, limit, windowMs) { if (!Number.isInteger(limit) || limit < 1 || !Number.isFinite(windowMs) || windowMs < 1) throw new Error('Rate limit and window must be positive values.'); const timestamp = now(); const windowStart = Math.floor(timestamp / windowMs) * windowMs; const bucketKey = await keyFor(scope, identity); const row = await db.prepare('INSERT INTO request_rate_limits (bucket_key, window_start_ms, hit_count) VALUES (?, ?, 1) ON CONFLICT (bucket_key, window_start_ms) DO UPDATE SET hit_count = request_rate_limits.hit_count + 1 RETURNING hit_count').bind(bucketKey, windowStart).first(); const count = Number(row?.hit_count); if (!Number.isFinite(count)) throw new Error('D1 rate-limit operation returned no hit count.'); return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetAt: windowStart + windowMs }; }
  async function cleanup(olderThanMs = 24 * 60 * 60 * 1000) { const result = await db.prepare('DELETE FROM request_rate_limits WHERE window_start_ms < ?').bind(now() - olderThanMs).run(); return Number(result?.meta?.changes ?? result?.changes ?? 0); }
  return { consume, cleanup };
}

function createWorkerEmailService({ sendEmail, notifyTo, from }) {
  async function sendEnquiryEmail(enquiry, channel = 'Website') { if (typeof sendEmail !== 'function') return false; if (!notifyTo || !from) throw new Error('Worker email recipient and sender must be configured.'); const fields = [['Enquiry ID', enquiry.id], ['Received via', channel], ['Customer', enquiry.fullName], ['Company', enquiry.company], ['Email', enquiry.email], ['Phone', enquiry.phone], ['Job title', enquiry.jobTitle], ['Country', enquiry.country], ['Region / City', enquiry.region], ['Industry', enquiry.industry], ['Waterbody type', enquiry.waterbodyType], ['Cleaning needs', Array.isArray(enquiry.cleaningNeeds) ? enquiry.cleaningNeeds.join(', ') : ''], ['Waterbody name', enquiry.waterbodyName], ['Area', enquiry.area ? enquiry.area + ' ' + (enquiry.areaUnit || '') : ''], ['Project timeline', enquiry.projectTimeline], ['Project details', enquiry.projectDetails], ['Any comments or suggestions', enquiry.comments], ['Interest / message', enquiry.useCase || enquiry.projectDetails || enquiry.formType || 'General enquiry'], ['Form type', enquiry.formType], ['Form ID', enquiry.formId], ['Source page', enquiry.sourcePage || 'Manual entry'], ['Received at', enquiry.createdAt], ...Object.entries(enquiry.formFields || {}).slice(0, 40).map(([key, value]) => ['Form field: ' + key, value])]; const text = fields.map(([label, value]) => label + ': ' + (value || '-')).join('\\n'); const rows = fields.map(([label, value]) => '<tr><td><strong>' + escapeHtml(label) + '</strong></td><td>' + escapeHtml(value || '-') + '</td></tr>').join(''); await sendEmail({ from, to: notifyTo, subject: 'New Clearbot enquiry: ' + (enquiry.fullName || 'New lead') + ' (' + String(enquiry.id).slice(0, 8) + ')', text, html: '<div><h2>New Clearbot enquiry</h2><table>' + rows + '</table></div>' }); return true; }
  return { sendEnquiryEmail };
}

module.exports = { createWorkerSessionService, createD1RateLimiter, createWorkerEmailService };
