"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  isRecord,
  asRecord,
  asString,
  asStringArray,
  asNumber,
  asBoolean,
  asArray,
  childRecord,
  childString,
} = require("../lib/json-guards.cjs");

test("isRecord accepts plain objects and rejects arrays and primitives", () => {
  assert.equal(isRecord({}), true);
  assert.equal(isRecord({ a: 1 }), true);
  assert.equal(isRecord([]), false);
  assert.equal(isRecord(null), false);
  assert.equal(isRecord(undefined), false);
  assert.equal(isRecord("text"), false);
  assert.equal(isRecord(42), false);
});

test("asRecord narrows unknown values to a record or null", () => {
  assert.deepEqual(asRecord({ a: 1 }), { a: 1 });
  assert.equal(asRecord([1, 2]), null);
  assert.equal(asRecord("text"), null);
  assert.equal(asRecord(null), null);
});

test("asString only returns strings", () => {
  assert.equal(asString("title"), "title");
  assert.equal(asString(""), "");
  assert.equal(asString(undefined), undefined);
  assert.equal(asString(null), undefined);
  assert.equal(asString(7), undefined);
  assert.equal(asString({}), undefined);
});

test("asStringArray keeps only string entries and rejects non-arrays", () => {
  assert.deepEqual(asStringArray(["a", "b"]), ["a", "b"]);
  assert.deepEqual(asStringArray(["a", 1, null, "b"]), ["a", "b"]);
  assert.deepEqual(asStringArray([]), []);
  assert.equal(asStringArray("a,b"), undefined);
  assert.equal(asStringArray({ 0: "a" }), undefined);
  assert.equal(asStringArray(undefined), undefined);
});

test("asNumber rejects NaN, Infinity and non-numbers", () => {
  assert.equal(asNumber(3), 3);
  assert.equal(asNumber(0), 0);
  assert.equal(asNumber(Number.NaN), undefined);
  assert.equal(asNumber(Number.POSITIVE_INFINITY), undefined);
  assert.equal(asNumber("3"), undefined);
});

test("asBoolean only returns booleans", () => {
  assert.equal(asBoolean(true), true);
  assert.equal(asBoolean(false), false);
  assert.equal(asBoolean("true"), undefined);
  assert.equal(asBoolean(1), undefined);
});

test("asArray returns arrays and rejects other values", () => {
  assert.deepEqual(asArray([1, 2]), [1, 2]);
  assert.equal(asArray({ length: 0 }), undefined);
  assert.equal(asArray(undefined), undefined);
});

test("childRecord reads nested records and tolerates missing intermediates", () => {
  assert.deepEqual(childRecord({ seo: { title: "t" } }, "seo"), { title: "t" });
  assert.equal(childRecord({ seo: "not-an-object" }, "seo"), null);
  assert.equal(childRecord(null, "seo"), null);
  assert.equal(childRecord(undefined, "seo"), null);
  assert.equal(childRecord(["seo"], "seo"), null);
});

test("childString reads nested strings and rejects non-string leaves", () => {
  assert.equal(childString({ seo: { title: "t" } }, "seo"), undefined);
  assert.equal(childString({ title: "t" }, "title"), "t");
  assert.equal(childString({ title: 5 }, "title"), undefined);
  assert.equal(childString(null, "title"), undefined);
});

test("API payload parsing survives a hostile response body", () => {
  const payload = JSON.parse('{"blogs":[{"slug":"a","title":5},{"slug":"b"},"junk",null]}');
  const items = asRecord(payload)?.blogs;
  assert.ok(Array.isArray(items));
  const slugs = items.flatMap((item) => {
    const slug = childString(item, "slug");
    return slug ? [slug] : [];
  });
  assert.deepEqual(slugs, ["a", "b"]);
});
