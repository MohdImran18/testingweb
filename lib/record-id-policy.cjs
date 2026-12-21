'use strict';

function parseRecordId(raw) {
  if (typeof raw !== 'string' || raw.length < 1 || raw.length > 384) return null;
  let id;
  try { id = decodeURIComponent(raw); } catch { return null; }
  if (id.length < 1 || id.length > 128 || !/^[A-Za-z0-9_-]+$/.test(id)) return null;
  return id;
}

module.exports = { parseRecordId };
