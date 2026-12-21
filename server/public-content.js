'use strict';

const PROJECT_PUBLIC_FIELDS = Object.freeze([
  'id', 'title', 'slug', 'location', 'category', 'summary',
  'image', 'videoUrl', 'detailUrl', 'status', 'createdAt', 'updatedAt',
]);
const BLOG_PUBLIC_FIELDS = Object.freeze([
  'id', 'title', 'slug', 'excerpt', 'content', 'featuredImage', 'imageAlt',
  'category', 'tags', 'author', 'status', 'publishAt', 'createdAt', 'updatedAt', 'seo',
]);
const BLOG_PUBLIC_LIST_FIELDS = Object.freeze(BLOG_PUBLIC_FIELDS.filter(field => field !== 'content'));
const BLOG_SEO_PUBLIC_FIELDS = Object.freeze([
  'title', 'description', 'keywords', 'canonical', 'robots',
  'ogTitle', 'ogDescription', 'ogImage',
]);

function pick(source, fields) {
  const output = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return output;
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(source, field)) output[field] = source[field];
  }
  return output;
}

function projectPublicRecord(project) {
  return pick(project, PROJECT_PUBLIC_FIELDS);
}

function blogPublicRecord(blog, { includeContent = false, sanitizeHtml = value => value } = {}) {
  const record = pick(blog, includeContent ? BLOG_PUBLIC_FIELDS : BLOG_PUBLIC_LIST_FIELDS);
  if (record.seo && typeof record.seo === 'object' && !Array.isArray(record.seo)) {
    record.seo = pick(record.seo, BLOG_SEO_PUBLIC_FIELDS);
  } else if (Object.prototype.hasOwnProperty.call(record, 'seo')) {
    record.seo = {};
  }
  if (includeContent && Object.prototype.hasOwnProperty.call(record, 'content')) {
    record.content = sanitizeHtml(record.content);
  }
  return record;
}

module.exports = { projectPublicRecord, blogPublicRecord };
