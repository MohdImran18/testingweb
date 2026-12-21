'use strict';

/** Project field mapping with runtime-specific helpers injected by the API. */
function createProjectDomain({ clean, safeSlug, safeContentUrl, randomUUID, now }) {
  if (![clean, safeSlug, safeContentUrl, randomUUID, now].every(value => typeof value === 'function')) {
    throw new TypeError('Project domain requires clean, safeSlug, safeContentUrl, randomUUID and now functions.');
  }

  function createProjectRecord({ body, title, slug, status, createdBy }) {
    const timestamp = now();
    return {
      id: randomUUID(), title, slug,
      location: clean(body.location, 180), category: clean(body.category, 120),
      summary: clean(body.summary, 1200), image: safeContentUrl(body.image),
      videoUrl: safeContentUrl(body.videoUrl), detailUrl: safeContentUrl(body.detailUrl),
      status, createdAt: timestamp, updatedAt: timestamp, createdBy
    };
  }

  function normalizeProjectUpdate(body, current) {
    const updated = { ...current, updatedAt: now() };
    for (const key of ['title', 'location', 'category', 'summary', 'image', 'videoUrl', 'detailUrl']) {
      if (body[key] !== undefined) {
        updated[key] = ['image', 'videoUrl', 'detailUrl'].includes(key)
          ? safeContentUrl(body[key])
          : clean(body[key], 1200);
      }
    }
    if (body.slug !== undefined) updated.slug = safeSlug(body.slug);
    if (body.status !== undefined) updated.status = body.status === 'published' ? 'published' : 'draft';
    return updated;
  }

  return { createProjectRecord, normalizeProjectUpdate };
}

module.exports = { createProjectDomain };
