'use strict';

function createCategoryRecord({ clean, safeSlug, randomUUID, now }) {
  if (![clean, safeSlug, randomUUID, now].every(value => typeof value === 'function')) {
    throw new TypeError('Category domain requires clean, safeSlug, randomUUID and now functions.');
  }
  return function buildCategoryRecord({ body, name, slug }) {
    return { id: randomUUID(), name: clean(name, 100), slug: safeSlug(slug), createdAt: now() };
  };
}

module.exports = { createCategoryRecord };
