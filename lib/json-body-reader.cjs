'use strict';

function createJsonBodyReader() {
  return function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
      if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
        reject(new TypeError('maxBytes must be a non-negative safe integer'));
        return;
      }

      const declaredLength = req.headers?.['content-length'];
      if (declaredLength !== undefined) {
        const parsedLength = Number(declaredLength);
        if (!Number.isSafeInteger(parsedLength) || parsedLength < 0) {
          reject(new Error('Invalid Content-Length'));
          req.resume?.();
          return;
        }
        if (parsedLength > maxBytes) {
          reject(new Error('Request body too large'));
          req.resume?.();
          return;
        }
      }

      const chunks = [];
      let receivedBytes = 0;
      let settled = false;

      const cleanup = () => {
        req.removeListener('data', onData);
        req.removeListener('end', onEnd);
        req.removeListener('error', onError);
        req.removeListener('aborted', onAborted);
      };
      const fail = error => {
        if (settled) return;
        settled = true;
        cleanup();
        // Keep a terminal error listener while the oversized/aborted request is drained.
        req.on('error', () => {});
        reject(error);
      };
      const onData = chunk => {
        if (settled) return;
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        receivedBytes += buffer.length;
        if (receivedBytes > maxBytes) {
          fail(new Error('Request body too large'));
          req.resume?.();
          return;
        }
        chunks.push(buffer);
      };
      const onEnd = () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          const body = Buffer.concat(chunks, receivedBytes).toString('utf8');
          resolve(JSON.parse(body || '{}'));
        } catch {
          reject(new Error('Invalid JSON body'));
        }
      };
      const onError = error => fail(error);
      const onAborted = () => fail(new Error('Request body aborted'));

      req.on('data', onData);
      req.on('end', onEnd);
      req.on('error', onError);
      req.on('aborted', onAborted);
    });
  };
}

module.exports = { createJsonBodyReader };
