'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRecordId } = require('../lib/record-id-policy.cjs');

test('record IDs accept UUIDs and existing legacy identifiers', () => {
  for (const id of [
    'a1b2c3d4-e5f6-4789-8123-abcdef012345',
    'legacy-client-logo-01',
    'record_2026_01',
    'user123'
  ]) assert.equal(parseRecordId(id), id);
});

test('record IDs decode a single safe URL-encoded segment', () => {
  assert.equal(parseRecordId('legacy-client-logo-%30%31'), 'legacy-client-logo-01');
});

test('record IDs reject malformed encoding and encoded path separators', () => {
  for (const id of ['%', '%ZZ', '%2Fetc', '%5Cwindows', '..', '%2e%2e', 'a/b', 'a\\b', 'id?x=1', 'id#fragment']) {
    assert.equal(parseRecordId(id), null, id);
  }
});

test('record IDs reject unsupported characters and excessive lengths', () => {
  assert.equal(parseRecordId('ümlaut'), null);
  assert.equal(parseRecordId('x'.repeat(129)), null);
  assert.equal(parseRecordId(''), null);
  assert.equal(parseRecordId(null), null);
});
