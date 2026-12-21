'use strict';

const { validateSiteImagePayload } = require('../../lib/content-input-policy.cjs');

/**
 * Site-image API controller. Dependencies are injected so route behavior can be
 * tested without booting the HTTP server or connecting to PostgreSQL.
 */
function createSiteImageController({
  manifestPath,
  readJsonFile,
  listRecords,
  getRecord,
  putRecord,
  deleteRecord,
  readBody,
  clean,
  json,
  logActivity,
}) {
  async function getPublic(res) {
    const manifest = readJsonFile(manifestPath, []);
    const overrides = await listRecords('siteImages');
    const images = manifest.map((item) => {
      const saved = overrides.find((entry) => entry.id === item.id) || {};
      return { id: item.id, url: saved.url || '', videoUrl: saved.videoUrl || '' };
    });
    return json(res, 200, { images });
  }

  async function handleAdmin({ method, req, res, user, canContent }) {
    if (!canContent) return json(res, 403, { error: 'Content management permission required.' });

    if (method === 'GET') {
      const manifest = readJsonFile(manifestPath, []);
      const overrides = await listRecords('siteImages');
      return json(res, 200, {
        images: manifest.map((item) => {
          const saved = overrides.find((entry) => entry.id === item.id) || {};
          return { ...item, url: saved.url || '', videoUrl: saved.videoUrl || '' };
        }),
      });
    }

    if (method !== 'PUT') return json(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, PUT' });

    const body = await readBody(req);
    if (!validateSiteImagePayload(body)) return json(res, 400, { error: 'Provide a valid site-image slot ID and uploaded media reference.' });
    const id = clean(body.id, 240);
    const manifest = readJsonFile(manifestPath, []);
    if (!manifest.some((item) => item.id === id)) return json(res, 404, { error: 'Image slot not found.' });

    const hasUrl = Object.prototype.hasOwnProperty.call(body, 'url');
    const hasVideo = Object.prototype.hasOwnProperty.call(body, 'videoUrl');
    if (!hasUrl && !hasVideo) return json(res, 400, { error: 'No media field supplied.' });

    const urlValue = hasUrl ? clean(body.url, 800) : undefined;
    const videoValue = hasVideo ? clean(body.videoUrl, 800) : undefined;
    const validUpload = (value) => !value || /^\/api\/uploads\/[a-f0-9-]{20,80}$/i.test(value);
    if (hasUrl && !validUpload(urlValue)) return json(res, 400, { error: 'Choose an image uploaded to the media library.' });
    if (hasVideo && !validUpload(videoValue)) return json(res, 400, { error: 'Choose a video uploaded to the media library.' });

    const existing = await getRecord('siteImages', id);
    const record = { ...(existing || {}), id, updatedAt: new Date().toISOString(), updatedBy: user.email };
    if (hasUrl) record.url = urlValue;
    if (hasVideo) record.videoUrl = videoValue;
    if (!record.url && !record.videoUrl) await deleteRecord('siteImages', id);
    else await putRecord('siteImages', record);

    await logActivity(user, (hasVideo ? videoValue : urlValue) ? 'updated' : 'reset', 'site_image', id);
    return json(res, 200, { ok: true, id, url: record.url || '', videoUrl: record.videoUrl || '' });
  }

  return { getPublic, handleAdmin };
}

module.exports = { createSiteImageController };
