'use strict';

function isValidContentSlug(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 180 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function isValidSeoPath(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 300) return false;
  if (!value.startsWith('/') || value.startsWith('//') || /[\\?#\u0000-\u001f\u007f]/.test(value)) return false;
  let decoded;
  try { decoded = decodeURIComponent(value); } catch { return false; }
  if (decoded.includes('\\') || decoded.startsWith('//') || /[?#\u0000-\u001f\u007f]/.test(decoded)) return false;
  const segments = decoded.split('/');
  return segments.every(segment => segment !== '.' && segment !== '..');
}

module.exports = { isValidContentSlug, isValidSeoPath };
