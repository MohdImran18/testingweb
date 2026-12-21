'use strict';

/** Blog content mapping with runtime-specific sanitization helpers injected by the API. */
function createBlogDomain({ clean, safeSlug, sanitizeHtml, safeContentUrl, randomUUID, now }) {
  if (![clean, safeSlug, sanitizeHtml, safeContentUrl, randomUUID, now].every(value => typeof value === 'function')) {
    throw new TypeError('Blog domain requires clean, safeSlug, sanitizeHtml, safeContentUrl, randomUUID and now functions.');
  }

  function createBlogRecord({ body, title, slug, status, defaultAuthor }) {
    const timestamp = now();
    return {
      id: randomUUID(), title, slug,
      excerpt: clean(body.excerpt, 500), content: sanitizeHtml(body.content),
      featuredImage: safeContentUrl(body.featuredImage), imageAlt: clean(body.imageAlt, 300),
      category: clean(body.category, 100),
      tags: Array.isArray(body.tags) ? body.tags.map(value => clean(value, 60)).slice(0, 20) : [],
      author: clean(body.author, 120) || defaultAuthor,
      status,
      publishAt: clean(body.publishAt, 80) || (status === 'published' ? timestamp : ''),
      seo: body.seo && typeof body.seo === 'object' ? body.seo : {},
      createdAt: timestamp, updatedAt: timestamp
    };
  }

  function normalizeBlogUpdate(body, current) {
    const updated = { ...current, updatedAt: now() };
    for (const key of ['title', 'excerpt', 'content', 'featuredImage', 'imageAlt', 'category', 'author', 'publishAt']) {
      if (body[key] !== undefined) {
        updated[key] = key === 'content' ? sanitizeHtml(body[key])
          : key === 'featuredImage' ? safeContentUrl(body[key])
          : clean(body[key], 2000);
      }
    }
    if (body.slug !== undefined) updated.slug = safeSlug(body.slug);
    if (Array.isArray(body.tags)) updated.tags = body.tags.map(value => clean(value, 60)).slice(0, 20);
    if (body.seo && typeof body.seo === 'object' && !Array.isArray(body.seo)) updated.seo = body.seo;
    if (['draft', 'published', 'scheduled'].includes(body.status)) {
      updated.status = body.status;
      if (body.status === 'published' && current.status !== 'published') updated.publishAt = now();
    }
    return updated;
  }

  return { createBlogRecord, normalizeBlogUpdate };
}

module.exports = { createBlogDomain };
