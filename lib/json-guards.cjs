"use strict";

/**
 * Narrowing helpers for untrusted JSON payloads (API responses, manifests).
 *
 * `Response.json()` and `JSON.parse()` are both typed as `any`. These guards
 * give callers a typed way to read a field without disabling type checking, so
 * the API boundary stays explicit instead of leaking `any` through the UI.
 */

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value) {
  return isRecord(value) ? value : null;
}

function asString(value) {
  return typeof value === "string" ? value : undefined;
}

function asStringArray(value) {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item) => typeof item === "string");
}

function asNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asBoolean(value) {
  return typeof value === "boolean" ? value : undefined;
}

function asArray(value) {
  return Array.isArray(value) ? value : undefined;
}

/** Read a nested record property, returning null when any step is not an object. */
function childRecord(value, key) {
  const record = asRecord(value);
  if (!record) return null;
  return asRecord(record[key]);
}

/** Read a nested string property, returning undefined when absent or non-string. */
function childString(value, key) {
  const record = asRecord(value);
  if (!record) return undefined;
  return asString(record[key]);
}

module.exports = {
  isRecord,
  asRecord,
  asString,
  asStringArray,
  asNumber,
  asBoolean,
  asArray,
  childRecord,
  childString,
};
