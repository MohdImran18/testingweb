'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createJsonBodyReader } = require('../lib/json-body-reader.cjs');

function request(headers = {}) {
  const req = new EventEmitter();
  req.headers = headers;
  req.resume = () => {};
  return req;
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('parses JSON split across multiple Buffer chunks', async () => {
  const read = createJsonBodyReader();
  const req = request();
  const result = read(req, 100);
  req.emit('data', Buffer.from('{"name":'));
  req.emit('data', Buffer.from('"Clearbot"}'));
  req.emit('end');
  assert.deepEqual(await result, { name: 'Clearbot' });
});

test('rejects declared content length above limit before reading', async () => {
  const read = createJsonBodyReader();
  const req = request({ 'content-length': '101' });
  await assert.rejects(read(req, 100), /Request body too large/);
});

test('rejects chunked body exceeding byte limit', async () => {
  const read = createJsonBodyReader();
  const req = request();
  const result = read(req, 5);
  req.emit('data', Buffer.from('123'));
  req.emit('data', Buffer.from('456'));
  await assert.rejects(result, /Request body too large/);
  req.emit('end');
});

test('rejects invalid JSON and malformed content length', async () => {
  const read = createJsonBodyReader();
  const badJson = request();
  const result = read(badJson, 100);
  badJson.emit('data', Buffer.from('{bad'));
  badJson.emit('end');
  await assert.rejects(result, /Invalid JSON body/);
  await assert.rejects(read(request({ 'content-length': 'NaN' }), 100), /Invalid Content-Length/);
});

test('rejects aborted requests and invalid configured limits', async () => {
  const read = createJsonBodyReader();
  const req = request();
  const result = read(req, 100);
  req.emit('aborted');
  await assert.rejects(result, /Request body aborted/);
  await assert.rejects(read(request(), -1), /maxBytes/);
});
