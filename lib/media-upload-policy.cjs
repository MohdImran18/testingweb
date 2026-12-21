'use strict';

const { mediaSignatureMatches } = require('./media-signature.cjs');

const IMAGE_LIMIT = 5 * 1024 * 1024;
const VIDEO_LIMIT = 30 * 1024 * 1024;
const MEDIA_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime'
]);

function isSupportedMediaType(mimeType) {
  return MEDIA_TYPES.has(mimeType);
}

function parseMediaDataUrl(value) {
  if (typeof value !== 'string') {
    return { ok: false, status: 400, error: 'A Base64 media data URL is required.' };
  }

  // Reject oversized input before allocating a decoded Buffer.
  const match = /^data:(image\/(?:jpeg|png|webp|gif)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) {
    return { ok: false, status: 400, error: 'Supported formats: JPG, PNG, WEBP, GIF, MP4, WebM or MOV.' };
  }

  const mimeType = match[1];
  const encoded = match[2];
  const isVideo = mimeType.startsWith('video/');
  const maxSize = isVideo ? VIDEO_LIMIT : IMAGE_LIMIT;
  const maxEncodedLength = 4 * Math.ceil(maxSize / 3);
  if (encoded.length > maxEncodedLength) {
    return { ok: false, status: 413, error: isVideo ? 'Video must be 30 MB or smaller.' : 'Image must be 5 MB or smaller.' };
  }

  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > maxSize || buffer.toString('base64') !== encoded) {
    return { ok: false, status: buffer.length > maxSize ? 413 : 400, error: buffer.length > maxSize ? (isVideo ? 'Video must be 30 MB or smaller.' : 'Image must be 5 MB or smaller.') : 'The uploaded media encoding is invalid.' };
  }
  if (!mediaSignatureMatches(buffer, mimeType)) {
    return { ok: false, status: 415, error: 'The uploaded file content does not match its declared media type.' };
  }
  return { ok: true, buffer, mimeType, isVideo };
}

module.exports = { parseMediaDataUrl, isSupportedMediaType, IMAGE_LIMIT, VIDEO_LIMIT };
