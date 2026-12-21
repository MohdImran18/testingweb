'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isPlainObject, validateLoginPayload, validateLeadPayload, validateLeadUpdatePayload,
  validateProjectPayload, validateBlogPayload, validateCategoryPayload, validateSeoPayload,
  validateUserCreatePayload, validateUserUpdatePayload, validatePartnerPayload,
  validateSiteImagePayload, validateUploadPayload
} = require('../lib/content-input-policy.cjs');

test('JSON body guard accepts plain objects only', () => {
  assert.equal(isPlainObject({ name: 'Clearbot' }), true);
  assert.equal(isPlainObject(Object.create(null)), true);
  for (const value of [null, [], 'text', 12, true]) assert.equal(isPlainObject(value), false);
});

test('login and enquiry validators preserve the existing website form contract', () => {
  assert.equal(validateLoginPayload({ email: 'admin@example.com', password: 'correct horse battery staple' }), true);
  assert.equal(validateLoginPayload({ email: 'admin@example.com', password: 1 }), false);
  const enquiry = {
    fullName: 'A User', email: 'user@example.com', phone: '+91 9999999999',
    useCase: 'Website contact enquiry', comments: 'Please contact me.',
    source: 'website', sourcePage: '/contact', formType: 'blog-contact',
    formFields: {
      'Full Name': 'A User', 'Business Email': 'user@example.com',
      'Phone Number': '+91 9999999999', 'Comments / Suggestions': ''
    }
  };
  assert.equal(validateLeadPayload(enquiry), true);
  assert.equal(validateLeadPayload({ ...enquiry, formFields: { nested: { x: 1 } } }), false);
  assert.equal(validateLeadPayload({ ...enquiry, consent: 'yes' }), false);
  assert.equal(validateLeadPayload(null), false);
});

test('lead updates reject unsupported status values and malformed dates', () => {
  assert.equal(validateLeadUpdatePayload({ status: 'contacted', followUpAt: '2026-12-21' }), true);
  assert.equal(validateLeadUpdatePayload({ status: 'administrator' }), false);
  assert.equal(validateLeadUpdatePayload({ followUpAt: 'not-a-date' }), false);
  assert.equal(validateLeadUpdatePayload({ notes: [] }), false);
});

test('project payload validates types, status and record identity', () => {
  const project = {
    id: '', title: 'River cleanup', slug: 'river-cleanup', location: 'Manila',
    category: 'Waste recovery', summary: 'A project',
    image: '/api/uploads/12345678-1234-1234-1234-123456789012',
    videoUrl: '', detailUrl: '/case-study.html', status: 'published'
  };
  assert.equal(validateProjectPayload(project), true);
  assert.equal(validateProjectPayload({ ...project, summary: { unsafe: true } }), false);
  assert.equal(validateProjectPayload({ ...project, status: 'scheduled' }), false);
  assert.equal(validateProjectPayload({ ...project, unexpected: 'extra' }), false);
  assert.equal(validateProjectPayload({ id: 'other', title: 'Update' }, { partial: true, recordId: 'project-1' }), false);
  assert.equal(validateProjectPayload({ id: 'project-1', status: 'draft' }, { partial: true, recordId: 'project-1' }), true);
  assert.equal(validateProjectPayload({ id: 'project-1', status: 'draft', internalNotes: 'server-managed' }, { partial: true, recordId: 'project-1' }), true);
});

test('blog payload restricts nested SEO keys and field types', () => {
  const blog = {
    id: '', title: 'Waterways', slug: 'waterways', excerpt: 'Update', content: '<p>Article</p>',
    featuredImage: '/cover.jpg', imageAlt: 'Cover', category: 'News', tags: ['water', 'cleanup'],
    author: 'Editor', status: 'draft', publishAt: '',
    seo: { title: 'Meta title', description: 'Meta description', keywords: 'waterways', canonical: 'https://www.clearbot.org/blog/waterways', robots: 'index,follow', ogTitle: 'Social title', ogDescription: 'Social description', ogImage: '/social.jpg' }
  };
  assert.equal(validateBlogPayload(blog), true);
  assert.equal(validateBlogPayload({ ...blog, seo: { title: 'Meta', injected: { admin: true } } }), false);
  assert.equal(validateBlogPayload({ ...blog, seo: ['not', 'an object'] }), false);
  assert.equal(validateBlogPayload({ ...blog, seo: { title: 'Meta', canonical: 'javascript:alert(1)' } }), false);
  assert.equal(validateBlogPayload({ ...blog, seo: { title: 'Meta', robots: 'index,all' } }), false);
  assert.equal(validateBlogPayload({ ...blog, tags: ['ok', 9] }), false);
  assert.equal(validateBlogPayload({ ...blog, status: 'queued' }), false);
  assert.equal(validateBlogPayload({ ...blog, id: 'other' }), false);
  assert.equal(validateBlogPayload({ id: 'blog-1', title: 'Updated' }, { partial: true, recordId: 'blog-1' }), true);
  assert.equal(validateBlogPayload({ id: 'blog-1', title: 'Updated', legacyReadOnly: { keep: true } }, { partial: true, recordId: 'blog-1' }), true);
});

test('category and SEO payloads reject malformed metadata', () => {
  assert.equal(validateCategoryPayload({ name: 'Water cleanup' }), true);
  assert.equal(validateCategoryPayload({ name: { value: 'bad' } }), false);
  assert.equal(validateSeoPayload({
    path: '/products', title: 'Title', description: 'Description', keywords: 'water',
    canonical: 'https://www.clearbot.org/products', robots: 'index,follow',
    ogTitle: '', ogDescription: '', ogImage: '/social.jpg'
  }), true);
  assert.equal(validateSeoPayload({ path: '/products', canonical: 'javascript:alert(1)' }), false);
  assert.equal(validateSeoPayload({ path: '/products', robots: 'index,all' }), false);
  assert.equal(validateSeoPayload({ path: '/products', unexpected: 'value' }), false);
});

test('user payloads enforce role, password and active-state types', () => {
  assert.equal(validateUserCreatePayload({ name: 'Editor', email: 'editor@example.com', password: 'long-enough-password', role: 'marketing' }), true);
  assert.equal(validateUserCreatePayload({ name: 'Editor', email: 'editor@example.com', password: 'short', role: 'marketing' }), false);
  assert.equal(validateUserCreatePayload({ name: 'Editor', email: 'editor@example.com', password: 'long-enough-password', role: 'root' }), false);
  assert.equal(validateUserUpdatePayload({ active: false }), true);
  assert.equal(validateUserUpdatePayload({ active: 'false' }), false);
  assert.equal(validateUserUpdatePayload({ role: 'root' }), false);
  assert.equal(validateUserUpdatePayload({ password: 'tiny' }), false);
  assert.equal(validateUserUpdatePayload({ id: 'tampered' }), false);
});

test('partner, site-image and upload payloads enforce typed fields', () => {
  const uploadId = '12345678-1234-1234-1234-123456789012';
  assert.equal(validatePartnerPayload({
    id: '', name: 'Partner', image: '/api/uploads/' + uploadId, alt: 'Logo',
    priority: 10, active: true, publishAt: '', unpublishAt: ''
  }), true);
  assert.equal(validatePartnerPayload({ name: 'Partner', image: '/api/uploads/' + uploadId, priority: '10' }), false);
  assert.equal(validatePartnerPayload({ id: 'wrong', active: false }, { partial: true, recordId: 'right' }), false);
  assert.equal(validatePartnerPayload({ id: 'right', active: false, origin: 'legacy-homepage' }, { partial: true, recordId: 'right' }), true);
  assert.equal(validateSiteImagePayload({ id: 'hero', url: '/api/uploads/' + uploadId }), true);
  assert.equal(validateSiteImagePayload({ id: 'hero', url: 'https://attacker.test/image.png' }), false);
  assert.equal(validateSiteImagePayload({ id: 'hero', videoUrl: 123 }), false);
  assert.equal(validateUploadPayload({ filename: 'hero.png', dataUrl: 'data:image/png;base64,AAAA' }), true);
  assert.equal(validateUploadPayload({ filename: [], dataUrl: 'data:image/png;base64,AAAA' }), false);
});
