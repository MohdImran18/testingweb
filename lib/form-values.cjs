"use strict";

/**
 * Helpers for reading values out of `FormData`.
 *
 * `FormData.get()` returns `string | File | null`. Coercing that with `String()`
 * silently produces `"[object Object]"` for an uploaded file, so the value is
 * narrowed instead.
 */

/** Read a form field as a trimmed string, or an empty string when absent. */
function formString(data, name) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

module.exports = { formString };
