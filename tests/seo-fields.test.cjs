"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readSeoFields } = require("../lib/seo-fields.cjs");

test("readSeoFields reads the documented /api/public/seo response", () => {
  const payload = {
    seo: { title: "Clear Robotics", description: "Cleaner waterways", robots: "index,follow" },
  };
  assert.deepEqual(readSeoFields(payload), {
    title: "Clear Robotics",
    description: "Cleaner waterways",
    keywords: undefined,
    canonical: undefined,
    robots: "index,follow",
    ogTitle: undefined,
    ogDescription: undefined,
    ogImage: undefined,
  });
});

test("readSeoFields treats the API's null seo block as no metadata", () => {
  assert.deepEqual(readSeoFields({ seo: null }), {});
});

test("readSeoFields tolerates a missing or malformed payload", () => {
  assert.deepEqual(readSeoFields(undefined), {});
  assert.deepEqual(readSeoFields(null), {});
  assert.deepEqual(readSeoFields("not-json"), {});
  assert.deepEqual(readSeoFields({ seo: ["title"] }), {});
});

test("readSeoFields drops non-string metadata values", () => {
  const fields = readSeoFields({
    seo: { title: 42, description: "ok", canonical: { href: "/" } },
  });
  assert.equal(fields.title, undefined);
  assert.equal(fields.description, "ok");
  assert.equal(fields.canonical, undefined);
});
