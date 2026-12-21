'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSiteImageController } = require('../server/routes/site-images');

function makeController() {
  const records = new Map();
  const responses = [];
  const calls = [];
  const controller = createSiteImageController({
    manifestPath: '/manifest.json',
    readJsonFile: () => [{ id: 'hero', title: 'Hero image' }],
    listRecords: async collection => {
      calls.push(['list', collection]);
      return [...records.values()];
    },
    getRecord: async (collection, id) => records.get(id) || null,
    putRecord: async (collection, record) => { calls.push(['put', collection, record.id]); records.set(record.id, record); },
    deleteRecord: async (collection, id) => { calls.push(['delete', collection, id]); records.delete(id); },
    readBody: async req => req.body || {},
    clean: value => String(value ?? '').trim(),
    json: (_res, status, payload, headers) => { responses.push({ status, payload, headers }); return responses.at(-1); },
    logActivity: async (...args) => calls.push(['activity', ...args.slice(1, 4)]),
  });
  return { controller, records, responses, calls };
}

test('site image admin controller denies users without content capability before reading or writing', async () => {
  const { controller, responses, calls } = makeController();
  const result = await controller.handleAdmin({
    method: 'GET', req: {}, res: {}, user: { email: 'sales@example.com' }, canContent: false,
  });
  assert.equal(result.status, 403);
  assert.equal(responses.at(-1).payload.error, 'Content management permission required.');
  assert.deepEqual(calls, []);
});

test('site image admin controller permits content users to read configured slots', async () => {
  const { controller, responses } = makeController();
  await controller.handleAdmin({
    method: 'GET', req: {}, res: {}, user: { email: 'marketing@example.com' }, canContent: true,
  });
  assert.equal(responses.at(-1).status, 200);
  assert.deepEqual(responses.at(-1).payload.images, [
    { id: 'hero', title: 'Hero image', url: '', videoUrl: '' },
  ]);
});

test('site image admin controller validates methods and restricts mutations to uploaded media', async () => {
  const { controller, responses, calls } = makeController();
  await controller.handleAdmin({
    method: 'POST', req: {}, res: {}, user: { email: 'marketing@example.com' }, canContent: true,
  });
  assert.equal(responses.at(-1).status, 405);
  assert.equal(responses.at(-1).headers.Allow, 'GET, PUT');

  await controller.handleAdmin({
    method: 'PUT',
    req: { body: { id: 'hero', url: 'https://attacker.example/image.png' } },
    res: {}, user: { email: 'marketing@example.com' }, canContent: true,
  });
  assert.equal(responses.at(-1).status, 400);
  assert.equal(calls.some(call => call[0] === 'put'), false);
});

test('site image admin controller persists only approved upload references for content users', async () => {
  const { controller, records, responses, calls } = makeController();
  const mediaUrl = '/api/uploads/12345678-1234-1234-1234-123456789012';
  await controller.handleAdmin({
    method: 'PUT',
    req: { body: { id: 'hero', url: mediaUrl } },
    res: {}, user: { email: 'marketing@example.com' }, canContent: true,
  });
  assert.equal(responses.at(-1).status, 200);
  assert.equal(records.get('hero').url, mediaUrl);
  assert.equal(records.get('hero').updatedBy, 'marketing@example.com');
  assert.equal(calls.some(call => call[0] === 'activity'), true);
});
