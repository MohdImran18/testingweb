"use strict";

const { asRecord, asString } = require("./json-guards.cjs");

/**
 * Read the `{ seo: {...} }` block from a `GET /api/public/seo` payload.
 *
 * The API returns `{ seo: seo?.fields || null }`, so a page with no saved
 * metadata yields `{ seo: null }`. Every field is narrowed to a string: an
 * unexpected value type is dropped rather than passed into `<meta>` output.
 */
function readSeoFields(payload) {
  const seo = asRecord(asRecord(payload)?.seo);
  if (!seo) return {};
  return {
    title: asString(seo.title),
    description: asString(seo.description),
    keywords: asString(seo.keywords),
    canonical: asString(seo.canonical),
    robots: asString(seo.robots),
    ogTitle: asString(seo.ogTitle),
    ogDescription: asString(seo.ogDescription),
    ogImage: asString(seo.ogImage),
  };
}

module.exports = { readSeoFields };
