'use strict';

const { isPlainObject } = require('./content-input-policy.cjs');

function createJsonObjectBodyReader(readJsonBody) {
  if (typeof readJsonBody !== 'function') {
    throw new TypeError('JSON object body reader requires a JSON body reader function.');
  }

  return async function readJsonObjectBody(req, maxBytes) {
    const body = await readJsonBody(req, maxBytes);
    if (!isPlainObject(body)) {
      const error = new Error('Request body must be a JSON object.');
      error.statusCode = 400;
      throw error;
    }
    return body;
  };
}

function jsonBodyErrorStatus(error) {
  if (Number.isInteger(error?.statusCode)) return error.statusCode;
  if ([
    'Invalid JSON body',
    'Invalid Content-Length',
    'Request body must be a JSON object.'
  ].includes(error?.message)) return 400;
  if (error?.message === 'Request body too large') return 413;
  return 0;
}

module.exports = { createJsonObjectBodyReader, jsonBodyErrorStatus };
