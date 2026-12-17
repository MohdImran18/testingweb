"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { formString } = require("../lib/form-values.cjs");

function makeFormData(entries) {
  return new Map(Object.entries(entries));
}

test("formString trims string values", () => {
  const data = makeFormData({ fullName: "  Ada Lovelace  " });
  assert.equal(formString(data, "fullName"), "Ada Lovelace");
});

test("formString returns an empty string for missing fields", () => {
  const data = makeFormData({});
  assert.equal(formString(data, "fullName"), "");
});

test("formString never stringifies an uploaded file", () => {
  const file = { name: "logo.png", size: 1024 };
  const data = makeFormData({ fullName: file });
  assert.equal(formString(data, "fullName"), "");
});

test("formString keeps an empty string field empty", () => {
  const data = makeFormData({ comments: "   " });
  assert.equal(formString(data, "comments"), "");
});
