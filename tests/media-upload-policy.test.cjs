'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMediaDataUrl, isSupportedMediaType } = require('../lib/media-upload-policy.cjs');

const png = Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00]);
const dataUrl = (mime, buffer) => `data:${mime};base64,${buffer.toString('base64')}`;

test('accepts valid supported image and video signatures', () => {
  assert.equal(parseMediaDataUrl(dataUrl('image/png', png)).ok, true);
  const mp4 = Buffer.alloc(16);
  mp4.write('ftyp', 4, 'ascii');
  mp4.write('isom', 8, 'ascii');
  assert.equal(parseMediaDataUrl(dataUrl('video/mp4', mp4)).ok, true);
});

test('rejects missing, non-string, malformed and unsupported data URLs', () => {
  for (const value of [undefined, null, {}, 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,@@@']) {
    assert.equal(parseMediaDataUrl(value).ok, false);
  }
});

test('rejects non-canonical base64 and content that does not match MIME', () => {
  assert.equal(parseMediaDataUrl(dataUrl('image/jpeg', png)).status, 415);
  assert.equal(parseMediaDataUrl('data:image/png;base64,AAAA====').ok, false);
});

test('rejects payloads exceeding the image limit before decoding', () => {
  const oversized = 'A'.repeat(4 * Math.ceil((5 * 1024 * 1024) / 3) + 4);
  assert.equal(parseMediaDataUrl(`data:image/png;base64,${oversized}`).status, 413);
});

test('only the explicit media allowlist is accepted for serving', () => {
  for (const type of ['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']) {
    assert.equal(isSupportedMediaType(type), true);
  }
  for (const type of ['image/svg+xml','text/html','application/javascript','application/octet-stream','']) {
    assert.equal(isSupportedMediaType(type), false);
  }
});
