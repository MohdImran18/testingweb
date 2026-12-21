'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createJsonBodyReader } = require('../lib/json-body-reader.cjs');
const {
  createJsonObjectBodyReader,
  jsonBodyErrorStatus
} = require('../lib/json-object-body-reader.cjs');

const readObjectBody = createJsonObjectBodyReader(createJsonBodyReader());

async function withApi(run) {
  const server = http.createServer(async (req, res) => {
    try {
      const body = await readObjectBody(req, 64);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ body }));
    } catch (error) {
      const status = jsonBodyErrorStatus(error) || 500;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        error: status === 500 ? 'Internal server error.' : error.message
      }));
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  try {
    await run('http://127.0.0.1:' + address.port);
  } finally {
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

test('object body reader requires a JSON body reader dependency', () => {
  assert.throws(() => createJsonObjectBodyReader(), /requires a JSON body reader function/);
});

test('object body reader accepts a parsed JSON object unchanged', async () => {
  const expected = { title: 'Clearbot', published: true };
  const read = createJsonObjectBodyReader(async () => expected);
  assert.deepEqual(await read({}), expected);
});

test('object body reader preserves the configured default and per-route byte limits', async () => {
  const seenLimits = [];
  const read = createJsonObjectBodyReader(async (_req, maxBytes) => {
    seenLimits.push(maxBytes);
    return {};
  }, 8 * 1024 * 1024);
  await read({});
  await read({}, 42 * 1024 * 1024);
  assert.deepEqual(seenLimits, [8 * 1024 * 1024, 42 * 1024 * 1024]);
  assert.throws(() => createJsonObjectBodyReader(async () => ({}), -1), /defaultMaxBytes/);
});

test('object body reader rejects null, arrays and primitive JSON values with HTTP 400', async () => {
  await withApi(async base => {
    for (const body of ['null', '[]', '"text"', '42', 'true']) {
      const response = await fetch(base, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body
      });
      assert.equal(response.status, 400, body);
      assert.equal((await response.json()).error, 'Request body must be a JSON object.');
    }
  });
});

test('HTTP request body reader accepts object JSON and treats an empty body as an empty object', async () => {
  await withApi(async base => {
    const response = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Clearbot', status: 'draft' })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      body: { name: 'Clearbot', status: 'draft' }
    });

    const empty = await fetch(base, { method: 'POST' });
    assert.equal(empty.status, 200);
    assert.deepEqual(await empty.json(), { body: {} });
  });
});

test('HTTP request body reader maps malformed JSON to 400 and oversized input to 413', async () => {
  await withApi(async base => {
    const malformed = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad-json'
    });
    assert.equal(malformed.status, 400);
    assert.equal((await malformed.json()).error, 'Invalid JSON body');

    const oversized = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ value: 'x'.repeat(100) })
    });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error, 'Request body too large');
  });
});

test('request body error mapper distinguishes client errors from unexpected failures', () => {
  assert.equal(jsonBodyErrorStatus(new Error('Invalid JSON body')), 400);
  assert.equal(jsonBodyErrorStatus(new Error('Invalid Content-Length')), 400);
  assert.equal(jsonBodyErrorStatus(new Error('Request body too large')), 413);
  assert.equal(jsonBodyErrorStatus(new Error('Database unavailable')), 0);
  assert.equal(jsonBodyErrorStatus({ statusCode: 422 }), 422);
});
