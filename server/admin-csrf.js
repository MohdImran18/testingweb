'use strict';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isAllowedAdminMutation({ method, pathname, headers = {} }) {
  if (!String(pathname || '').startsWith('/api/admin/')) return true;
  if (SAFE_METHODS.has(String(method || '').toUpperCase())) return true;

  const fetchSite = String(headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') return false;

  const originHeader = headers.origin;
  const refererHeader = headers.referer;
  const source = originHeader || refererHeader;

  // Non-browser clients commonly omit both headers. Keep those integrations
  // working; browsers send Origin on unsafe same-origin fetches and forms.
  if (!source) return true;

  try {
    const sourceUrl = new URL(source);
    const hostHeader = String(headers.host || '').trim();
    if (!hostHeader || !['http:', 'https:'].includes(sourceUrl.protocol)) return false;
    if (sourceUrl.username || sourceUrl.password) return false;
    return sourceUrl.host.toLowerCase() === hostHeader.toLowerCase();
  } catch {
    return false;
  }
}

module.exports = { isAllowedAdminMutation };
