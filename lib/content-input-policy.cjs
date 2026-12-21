'use strict';

function isValidContentSlug(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 180 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function isValidSeoPath(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 300) return false;
  if (!value.startsWith('/') || value.startsWith('//') || /[\\?#\u0000-\u001f\u007f]/.test(value)) return false;
  let decoded;
  try { decoded = decodeURIComponent(value); } catch { return false; }
  if (decoded.includes('\\') || decoded.startsWith('//') || /[?#\u0000-\u001f\u007f]/.test(decoded)) return false;
  return decoded.split('/').every(segment => segment !== '.' && segment !== '..');
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value, allowedKeys) {
  return isPlainObject(value) && Object.keys(value).every(key => allowedKeys.includes(key));
}

function stringFieldsValid(value, limits) {
  return Object.entries(limits).every(([key, max]) =>
    value[key] === undefined || (typeof value[key] === 'string' && value[key].length <= max)
  );
}

function validDateOrEmpty(value, max = 80) {
  return typeof value === 'string' && value.length <= max &&
    (value === '' || Number.isFinite(Date.parse(value)));
}

function validHttpUrlOrEmpty(value, max = 800) {
  if (typeof value !== 'string' || value.length > max) return false;
  const candidate = value.trim();
  if (candidate === '') return true;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function validContentUrlOrEmpty(value, max = 1200) {
  if (typeof value !== 'string' || value.length > max) return false;
  const candidate = value.trim();
  if (candidate === '') return true;
  return /^https?:\/\/[^\s<>"']+$/i.test(candidate) ||
    /^\/(?!\/)[^\s<>"']*$/.test(candidate) ||
    /^[a-z0-9][a-z0-9._/-]*(?:[?#][^<>"']*)?$/i.test(candidate);
}

function validateLoginPayload(body) {
  return hasOnlyKeys(body, ['email', 'password']) &&
    typeof body.email === 'string' && body.email.length <= 254 &&
    typeof body.password === 'string' && body.password.length <= 256;
}

function validateLeadPayload(body) {
  const allowed = [
    'fullName', 'name', 'email', 'phone', 'company', 'jobTitle', 'country', 'region',
    'industry', 'waterbodyType', 'cleaningNeeds', 'waterbodyName', 'area', 'areaUnit',
    'projectTimeline', 'projectDetails', 'consent', 'useCase', 'message', 'comments',
    'sourcePage', 'formId', 'formType', 'formFields', 'source'
  ];
  const limits = {
    fullName: 120, name: 120, email: 254, phone: 40, company: 160, jobTitle: 120,
    country: 100, region: 100, industry: 120, waterbodyType: 100, waterbodyName: 200,
    area: 40, areaUnit: 40, projectTimeline: 100, projectDetails: 3000,
    useCase: 5000, message: 5000, comments: 3000, sourcePage: 300, formId: 120,
    formType: 120, source: 60
  };
  if (!hasOnlyKeys(body, allowed) || !stringFieldsValid(body, limits)) return false;
  if (body.consent !== undefined && typeof body.consent !== 'boolean') return false;
  if (body.cleaningNeeds !== undefined &&
      (!Array.isArray(body.cleaningNeeds) || body.cleaningNeeds.length > 10 ||
       body.cleaningNeeds.some(value => typeof value !== 'string' || value.length > 120))) return false;
  if (body.formFields !== undefined) {
    if (!isPlainObject(body.formFields)) return false;
    const entries = Object.entries(body.formFields);
    if (entries.length > 40 || entries.some(([key, value]) =>
      !key || key.length > 120 || typeof value !== 'string' || value.length > 2000
    )) return false;
  }
  return true;
}

function validateLeadUpdatePayload(body) {
  const allowed = [
    'fullName', 'email', 'phone', 'company', 'jobTitle', 'country', 'region', 'industry',
    'useCase', 'status', 'assignedTo', 'followUpAt', 'source', 'projectDetails', 'note', 'noteBy'
  ];
  const limits = {
    fullName: 120, email: 254, phone: 40, company: 160, jobTitle: 120, country: 100,
    region: 100, industry: 120, useCase: 5000, assignedTo: 160, followUpAt: 80,
    source: 60, projectDetails: 3000, note: 3000, noteBy: 160
  };
  if (!hasOnlyKeys(body, allowed) || !stringFieldsValid(body, limits) || Object.keys(body).length === 0) return false;
  if (body.email !== undefined && body.email !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return false;
  if (body.status !== undefined &&
      !['new', 'contacted', 'qualified', 'proposal_sent', 'negotiation', 'won', 'lost'].includes(body.status)) return false;
  if (body.followUpAt !== undefined && !validDateOrEmpty(body.followUpAt)) return false;
  return true;
}

function validateProjectPayload(body, options = {}) {
  const allowed = [
    'id', 'title', 'slug', 'location', 'category', 'summary', 'image', 'videoUrl',
    'detailUrl', 'status', 'createdAt', 'updatedAt', 'createdBy'
  ];
  const limits = {
    id: 80, title: 220, slug: 180, location: 180, category: 120, summary: 1200,
    image: 1200, videoUrl: 1200, detailUrl: 1200, createdAt: 80, updatedAt: 80, createdBy: 254
  };
  // PATCH clients send the existing record back as a whole. Extra read-only
  // fields are ignored by normalizeProjectUpdate and cannot be mass-assigned.
  if (!(options.partial ? isPlainObject(body) : hasOnlyKeys(body, allowed)) || !stringFieldsValid(body, limits)) return false;
  if (body.id !== undefined && body.id !== (options.partial ? options.recordId : '')) return false;
  if (!options.partial && (typeof body.title !== 'string' || !body.title.trim())) return false;
  if (body.title !== undefined && !body.title.trim()) return false;
  if (body.status !== undefined && !['draft', 'published'].includes(body.status)) return false;
  for (const key of ['image', 'videoUrl', 'detailUrl']) {
    if (body[key] !== undefined && !validContentUrlOrEmpty(body[key])) return false;
  }
  return true;
}

function validateBlogSeo(value) {
  if (value === undefined) return true;
  const allowed = ['title', 'description', 'keywords', 'canonical', 'robots', 'ogTitle', 'ogDescription', 'ogImage'];
  const limits = {
    title: 220, description: 500, keywords: 500, canonical: 500,
    robots: 40, ogTitle: 220, ogDescription: 500, ogImage: 800
  };
  if (!hasOnlyKeys(value, allowed) || !stringFieldsValid(value, limits)) return false;
  if (value.canonical !== undefined && !validHttpUrlOrEmpty(value.canonical, 500)) return false;
  if (value.robots !== undefined && !['', 'index,follow', 'noindex,follow', 'noindex,nofollow'].includes(value.robots)) return false;
  if (value.ogImage !== undefined && !validContentUrlOrEmpty(value.ogImage, 800)) return false;
  return true;
}

function validateBlogPayload(body, options = {}) {
  const allowed = [
    'id', 'title', 'slug', 'excerpt', 'content', 'featuredImage', 'imageAlt', 'category',
    'tags', 'author', 'status', 'publishAt', 'seo', 'createdAt', 'updatedAt'
  ];
  const limits = {
    id: 80, title: 220, slug: 180, excerpt: 500, content: 500000, featuredImage: 1200,
    imageAlt: 300, category: 100, author: 120, publishAt: 80, createdAt: 80, updatedAt: 80
  };
  // The update normalizer applies only the fields below; unrelated legacy
  // record properties sent back by the editor remain read-only.
  if (!(options.partial ? isPlainObject(body) : hasOnlyKeys(body, allowed)) || !stringFieldsValid(body, limits) || !validateBlogSeo(body.seo)) return false;
  if (body.id !== undefined && body.id !== (options.partial ? options.recordId : '')) return false;
  if (!options.partial && (typeof body.title !== 'string' || !body.title.trim())) return false;
  if (body.title !== undefined && !body.title.trim()) return false;
  if (body.status !== undefined && !['draft', 'published', 'scheduled'].includes(body.status)) return false;
  if (body.tags !== undefined &&
      (!Array.isArray(body.tags) || body.tags.length > 100 ||
       body.tags.some(tag => typeof tag !== 'string' || tag.length > 60))) return false;
  if (body.publishAt !== undefined && !validDateOrEmpty(body.publishAt)) return false;
  if (body.featuredImage !== undefined && !validContentUrlOrEmpty(body.featuredImage)) return false;
  return true;
}

function validateCategoryPayload(body) {
  return hasOnlyKeys(body, ['name', 'slug']) &&
    typeof body.name === 'string' && body.name.trim().length > 0 && body.name.length <= 100 &&
    (body.slug === undefined || (typeof body.slug === 'string' && body.slug.length <= 180));
}

function validateSeoPayload(body) {
  const allowed = ['path', 'title', 'description', 'keywords', 'canonical', 'robots', 'ogTitle', 'ogDescription', 'ogImage'];
  const limits = {
    path: 300, title: 220, description: 500, keywords: 500, canonical: 500,
    robots: 40, ogTitle: 220, ogDescription: 500, ogImage: 800
  };
  if (!hasOnlyKeys(body, allowed) || !stringFieldsValid(body, limits)) return false;
  if (typeof body.path !== 'string' || !isValidSeoPath(body.path.trim())) return false;
  if (body.canonical !== undefined && !validHttpUrlOrEmpty(body.canonical)) return false;
  if (body.robots !== undefined && !['index,follow', 'noindex,follow', 'noindex,nofollow'].includes(body.robots)) return false;
  if (body.ogImage !== undefined && !validContentUrlOrEmpty(body.ogImage, 800)) return false;
  return true;
}

function validateUserCreatePayload(body) {
  return hasOnlyKeys(body, ['name', 'email', 'password', 'role']) &&
    typeof body.name === 'string' && body.name.trim().length > 0 && body.name.length <= 140 &&
    typeof body.email === 'string' && body.email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) &&
    typeof body.password === 'string' && body.password.length >= 12 && body.password.length <= 256 &&
    (body.role === undefined || ['super_admin', 'sales', 'marketing'].includes(body.role));
}

function validateUserUpdatePayload(body) {
  if (!hasOnlyKeys(body, ['name', 'active', 'role', 'password']) || Object.keys(body).length === 0) return false;
  if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 140)) return false;
  if (body.active !== undefined && typeof body.active !== 'boolean') return false;
  if (body.role !== undefined && !['super_admin', 'sales', 'marketing'].includes(body.role)) return false;
  if (body.password !== undefined &&
      (typeof body.password !== 'string' || (body.password !== '' && (body.password.length < 12 || body.password.length > 256)))) return false;
  return true;
}

function validatePartnerPayload(body, options = {}) {
  const allowed = [
    'id', 'name', 'image', 'alt', 'priority', 'active', 'publishAt', 'unpublishAt',
    'createdAt', 'updatedAt', 'updatedBy'
  ];
  // Partner PATCH handling copies the stored record and applies only its
  // explicit editable fields, so extra server-managed fields are inert.
  if (!(options.partial ? isPlainObject(body) : hasOnlyKeys(body, allowed))) return false;
  if (body.id !== undefined && (typeof body.id !== 'string' || body.id !== (options.partial ? options.recordId : ''))) return false;
  if (!stringFieldsValid(body, {
    name: 160, image: 800, alt: 300, publishAt: 80, unpublishAt: 80,
    createdAt: 80, updatedAt: 80, updatedBy: 254
  })) return false;
  if (!options.partial && (typeof body.name !== 'string' || !body.name.trim() || typeof body.image !== 'string')) return false;
  if (body.name !== undefined && !body.name.trim()) return false;
  if (body.image !== undefined && body.image !== '' && !/^\/api\/uploads\/[a-f0-9-]{20,80}$/i.test(body.image)) return false;
  if (body.priority !== undefined && (!Number.isFinite(body.priority) || body.priority < -100000 || body.priority > 100000)) return false;
  if (body.active !== undefined && typeof body.active !== 'boolean') return false;
  if (body.publishAt !== undefined && !validDateOrEmpty(body.publishAt)) return false;
  if (body.unpublishAt !== undefined && !validDateOrEmpty(body.unpublishAt)) return false;
  return true;
}

function validateSiteImagePayload(body) {
  if (!hasOnlyKeys(body, ['id', 'url', 'videoUrl']) ||
      typeof body.id !== 'string' || body.id.trim().length < 1 || body.id.length > 240) return false;
  if (body.url === undefined && body.videoUrl === undefined) return false;
  for (const key of ['url', 'videoUrl']) {
    if (body[key] !== undefined &&
        (typeof body[key] !== 'string' ||
         (body[key] !== '' && !/^\/api\/uploads\/[a-f0-9-]{20,80}$/i.test(body[key])))) return false;
  }
  return true;
}

function validateUploadPayload(body) {
  if (!hasOnlyKeys(body, ['filename', 'dataUrl']) ||
      (body.filename !== undefined && (typeof body.filename !== 'string' || body.filename.length > 160 || /[\\/\u0000-\u001f\u007f]/.test(body.filename))) ||
      typeof body.dataUrl !== 'string' || body.dataUrl.length > 42 * 1024 * 1024) return false;
  return true;
}

module.exports = {
  isValidContentSlug, isValidSeoPath, isPlainObject, validateLoginPayload,
  validateLeadPayload, validateLeadUpdatePayload, validateProjectPayload,
  validateBlogPayload, validateCategoryPayload, validateSeoPayload,
  validateUserCreatePayload, validateUserUpdatePayload, validatePartnerPayload,
  validateSiteImagePayload, validateUploadPayload
};
