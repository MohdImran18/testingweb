'use strict';

const {
  isValidContentSlug,
  isValidSeoPath,
  validateProjectPayload,
  validateBlogPayload,
  validateCategoryPayload,
  validateSeoPayload
} = require('../lib/content-input-policy.cjs');
const { parseRecordId } = require('../lib/record-id-policy.cjs');

function createContentApiController({
  listRecords,
  getRecord,
  putRecord,
  createRecordIfUnique,
  updateRecordIfUnique,
  deleteRecord,
  readObjectBody,
  json,
  clean,
  safeSlug,
  createProjectRecord,
  normalizeProjectUpdate,
  createBlogRecord,
  normalizeBlogUpdate,
  categoryDomain,
  seoDomain,
  projectPublicRecord,
  blogPublicRecord,
  sanitizeBlogHtml,
  logActivity,
  now = () => Date.now()
}) {
  const requiredFunctions = {
    listRecords, getRecord, putRecord, createRecordIfUnique, updateRecordIfUnique,
    deleteRecord, readObjectBody, json, clean, safeSlug, createProjectRecord,
    normalizeProjectUpdate, createBlogRecord, normalizeBlogUpdate, categoryDomain,
    seoDomain, projectPublicRecord, blogPublicRecord, sanitizeBlogHtml, logActivity, now
  };
  for (const [name, value] of Object.entries(requiredFunctions)) {
    if (typeof value !== 'function') {
      throw new TypeError('Content API controller requires ' + name + ' to be a function.');
    }
  }

  async function handlePublic({ method, pathname, url, res }) {
    if (method !== 'GET') return false;

    if (pathname === '/api/public/projects') {
      const projects = (await listRecords('projects'))
        .filter(project => project.status === 'published')
        .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
      json(res, 200, { projects: projects.map(projectPublicRecord) });
      return true;
    }

    if (pathname === '/api/public/blogs') {
      const timestamp = now();
      const blogs = (await listRecords('blogs'))
        .filter(blog => blog.status === 'published' ||
          (blog.status === 'scheduled' && blog.publishAt && new Date(blog.publishAt).getTime() <= timestamp))
        .sort((a, b) => String(b.publishAt || b.updatedAt).localeCompare(String(a.publishAt || a.updatedAt)));
      json(res, 200, { blogs: blogs.map(blog => blogPublicRecord(blog)) });
      return true;
    }

    if (pathname.startsWith('/api/public/blog/')) {
      let slug;
      try {
        slug = decodeURIComponent(pathname.slice('/api/public/blog/'.length));
      } catch {
        json(res, 400, { error: 'Invalid blog URL.' });
        return true;
      }
      const timestamp = now();
      const blog = (await listRecords('blogs')).find(item =>
        item.slug === slug && (item.status === 'published' ||
          (item.status === 'scheduled' && item.publishAt && new Date(item.publishAt).getTime() <= timestamp))
      );
      if (!blog) {
        json(res, 404, { error: 'Blog not found.' });
      } else {
        json(res, 200, {
          blog: blogPublicRecord(blog, { includeContent: true, sanitizeHtml: sanitizeBlogHtml })
        });
      }
      return true;
    }

    if (pathname === '/api/public/seo') {
      const pagePath = clean(url.searchParams.get('path') || '/', 300);
      const seo = (await listRecords('seo')).find(item => item.path === pagePath);
      json(res, 200, { seo: seo?.fields || null });
      return true;
    }

    return false;
  }

  async function handleAdmin({ method, pathname, req, res, user, canContent }) {
    if (pathname === '/api/admin/projects' && method === 'GET') {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      json(res, 200, { projects: await listRecords('projects') });
      return true;
    }

    if (pathname === '/api/admin/projects' && method === 'POST') {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      const body = await readObjectBody(req);
      if (!validateProjectPayload(body)) {
        json(res, 400, { error: 'Project fields contain unsupported or invalid values.' });
        return true;
      }
      const title = clean(body.title, 220);
      const slug = safeSlug(body.slug || title);
      if (!title || !isValidContentSlug(slug)) {
        json(res, 400, { error: 'Enter a project title and a valid URL slug.' });
        return true;
      }
      if ((await listRecords('projects')).some(project => project.slug === slug)) {
        json(res, 409, { error: 'This project URL already exists. Choose another slug.' });
        return true;
      }
      const status = body.status === 'published' ? 'published' : 'draft';
      const project = createProjectRecord({ body, title, slug, status, createdBy: user.email });
      const created = await createRecordIfUnique('projects', project);
      if (!created.created) {
        json(res, 409, { error: 'This project URL already exists. Choose another slug.' });
        return true;
      }
      await logActivity(user, 'created', 'project', project.id, { title, status });
      json(res, 201, { project });
      return true;
    }

    const projectMatch = pathname.match(/^\/api\/admin\/projects\/([^/]+)$/);
    if (projectMatch && ['PATCH', 'DELETE'].includes(method)) {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      const id = parseRecordId(projectMatch[1]);
      if (!id) {
        json(res, 400, { error: 'Invalid project ID.' });
        return true;
      }
      const current = await getRecord('projects', id);
      if (!current) {
        json(res, 404, { error: 'Project not found.' });
        return true;
      }
      if (method === 'DELETE') {
        await deleteRecord('projects', id);
        await logActivity(user, 'deleted', 'project', id, { title: current.title });
        json(res, 200, { ok: true });
        return true;
      }

      const body = await readObjectBody(req);
      if (!validateProjectPayload(body, { partial: true, recordId: id })) {
        json(res, 400, { error: 'Project update contains unsupported or invalid fields.' });
        return true;
      }
      const updated = normalizeProjectUpdate(body, current);
      if (body.slug !== undefined) {
        if (!isValidContentSlug(updated.slug)) {
          json(res, 400, { error: 'Enter a valid project URL slug.' });
          return true;
        }
        if ((await listRecords('projects')).some(project => project.id !== id && project.slug === updated.slug)) {
          json(res, 409, { error: 'This project URL already exists.' });
          return true;
        }
        const saved = await updateRecordIfUnique('projects', updated);
        if (!saved.updated) {
          json(res, 409, { error: 'This project URL already exists.' });
          return true;
        }
      } else {
        await putRecord('projects', updated);
      }
      await logActivity(user, 'updated', 'project', id, { title: updated.title, status: updated.status });
      json(res, 200, { project: updated });
      return true;
    }

    if (pathname === '/api/admin/blogs' && method === 'GET') {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      json(res, 200, { blogs: await listRecords('blogs') });
      return true;
    }

    if (pathname === '/api/admin/blogs' && method === 'POST') {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      const body = await readObjectBody(req);
      if (!validateBlogPayload(body)) {
        json(res, 400, { error: 'Blog fields or nested SEO metadata contain unsupported or invalid values.' });
        return true;
      }
      const title = clean(body.title, 220);
      const slug = safeSlug(body.slug || title);
      if (!title || !isValidContentSlug(slug)) {
        json(res, 400, { error: 'Enter a blog title and a valid URL slug.' });
        return true;
      }
      if ((await listRecords('blogs')).some(blog => blog.slug === slug)) {
        json(res, 409, { error: 'This blog URL already exists. Choose another slug.' });
        return true;
      }
      const status = ['draft', 'published', 'scheduled'].includes(body.status) ? body.status : 'draft';
      const blog = createBlogRecord({ body, title, slug, status, defaultAuthor: user.name });
      const created = await createRecordIfUnique('blogs', blog);
      if (!created.created) {
        json(res, 409, { error: 'This blog URL already exists. Choose another slug.' });
        return true;
      }
      await logActivity(user, 'created', 'blog', blog.id, { title });
      json(res, 201, { blog });
      return true;
    }

    const blogMatch = pathname.match(/^\/api\/admin\/blogs\/([^/]+)$/);
    if (blogMatch && ['PATCH', 'DELETE'].includes(method)) {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      const id = parseRecordId(blogMatch[1]);
      if (!id) {
        json(res, 400, { error: 'Invalid blog ID.' });
        return true;
      }
      const current = await getRecord('blogs', id);
      if (!current) {
        json(res, 404, { error: 'Blog not found.' });
        return true;
      }
      if (method === 'DELETE') {
        await deleteRecord('blogs', id);
        await logActivity(user, 'deleted', 'blog', id, { title: current.title });
        json(res, 200, { ok: true });
        return true;
      }

      const body = await readObjectBody(req);
      if (!validateBlogPayload(body, { partial: true, recordId: id })) {
        json(res, 400, { error: 'Blog update contains unsupported or invalid fields.' });
        return true;
      }
      const updated = normalizeBlogUpdate(body, current);
      if (body.slug !== undefined &&
          (!isValidContentSlug(updated.slug) || (await listRecords('blogs')).some(blog => blog.id !== id && blog.slug === updated.slug))) {
        json(res, 409, { error: 'This blog URL already exists or is invalid.' });
        return true;
      }
      if (body.slug !== undefined) {
        const saved = await updateRecordIfUnique('blogs', updated);
        if (!saved.updated) {
          json(res, 409, { error: 'This blog URL already exists or is invalid.' });
          return true;
        }
      } else {
        await putRecord('blogs', updated);
      }
      await logActivity(user, 'updated', 'blog', id, { status: updated.status });
      json(res, 200, { blog: updated });
      return true;
    }

    if (pathname === '/api/admin/categories' && method === 'GET') {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      json(res, 200, { categories: await listRecords('categories') });
      return true;
    }

    if (pathname === '/api/admin/categories' && method === 'POST') {
      if (!canContent) {
        json(res, 403, { error: 'Content management permission required.' });
        return true;
      }
      const body = await readObjectBody(req);
      if (!validateCategoryPayload(body)) {
        json(res, 400, { error: 'Enter a valid category name and optional slug.' });
        return true;
      }
      const name = clean(body.name, 100);
      const slug = safeSlug(body.slug || name);
      if (!name || !isValidContentSlug(slug)) {
        json(res, 400, { error: 'Enter a valid category name and URL slug.' });
        return true;
      }
      if ((await listRecords('categories')).some(category => category.slug === slug)) {
        json(res, 409, { error: 'Category already exists.' });
        return true;
      }
      const category = categoryDomain({ body, name, slug });
      const created = await createRecordIfUnique('categories', category);
      if (!created.created) {
        json(res, 409, { error: 'Category already exists.' });
        return true;
      }
      await logActivity(user, 'created', 'category', category.id);
      json(res, 201, { category });
      return true;
    }

    if (pathname === '/api/admin/seo' && method === 'GET') {
      if (!canContent) {
        json(res, 403, { error: 'SEO management permission required.' });
        return true;
      }
      json(res, 200, { pages: await listRecords('seo') });
      return true;
    }

    if (pathname === '/api/admin/seo' && method === 'PUT') {
      if (!canContent) {
        json(res, 403, { error: 'SEO management permission required.' });
        return true;
      }
      const body = await readObjectBody(req);
      if (!validateSeoPayload(body)) {
        json(res, 400, { error: 'SEO fields, canonical URL, robots directive or social image are invalid.' });
        return true;
      }
      const pagePath = clean(body.path, 300);
      if (!isValidSeoPath(pagePath)) {
        json(res, 400, { error: 'Enter a valid site-relative page path without query strings or fragments.' });
        return true;
      }
      const record = seoDomain({ body, pagePath, updatedBy: user.email });
      await putRecord('seo', record);
      await logActivity(user, 'updated', 'seo', pagePath);
      json(res, 200, { seo: record });
      return true;
    }

    return false;
  }

  return Object.freeze({ handlePublic, handleAdmin });
}

module.exports = { createContentApiController };
