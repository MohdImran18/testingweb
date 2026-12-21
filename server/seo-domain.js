'use strict';

function createSeoRecord({ clean, now }) {
  if (typeof clean !== 'function' || typeof now !== 'function') {
    throw new TypeError('SEO domain requires clean and now functions.');
  }
  return function buildSeoRecord({ body, pagePath, updatedBy }) {
    return {
      id: `seo:${pagePath}`,
      path: pagePath,
      fields: {
        title: clean(body.title, 220),
        description: clean(body.description, 500),
        keywords: clean(body.keywords, 500),
        canonical: clean(body.canonical, 500),
        robots: clean(body.robots, 40) || 'index,follow',
        ogTitle: clean(body.ogTitle, 220),
        ogDescription: clean(body.ogDescription, 500),
        ogImage: clean(body.ogImage, 800)
      },
      updatedAt: now(),
      updatedBy
    };
  };
}

module.exports = { createSeoRecord };
