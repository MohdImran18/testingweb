'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..');
const ORIGINAL_DIR = path.join(REPO_ROOT, 'public', 'original');
const CATCH_ALL_ROUTE = path.join(REPO_ROOT, 'app', '[[...slug]]', 'page.tsx');

function htmlFiles(directory) {
  return fs.readdirSync(directory)
    .filter((name) => name.endsWith('.html'))
    .sort();
}

test('legacy route source directory exists and contains the expected page inventory', () => {
  assert.ok(fs.existsSync(ORIGINAL_DIR), 'public/original must exist');
  const pages = htmlFiles(ORIGINAL_DIR);
  assert.ok(pages.length >= 37, `expected at least 37 legacy HTML pages, found ${pages.length}`);

  for (const required of [
    'index.html',
    'about.html',
    'products.html',
    'services.html',
    'projects.html',
    'contact.html',
    'class-1.html',
    'class-2.html',
    'class-3.html',
    'alligator.html',
    'blog.html',
    'news.html',
  ]) {
    assert.ok(pages.includes(required), `missing legacy page: ${required}`);
  }
});

test('every legacy HTML page has a document shell, title and non-empty body', () => {
  const pages = htmlFiles(ORIGINAL_DIR);
  assert.ok(pages.length > 0, 'legacy page inventory must not be empty');

  for (const page of pages) {
    const file = path.join(ORIGINAL_DIR, page);
    const html = fs.readFileSync(file, 'utf8');
    assert.match(html, /<!doctype\s+html|<html\b/i, `${page}: missing HTML document shell`);
    assert.match(html, /<title\b[^>]*>[\s\S]*?<\/title>/i, `${page}: missing title`);
    assert.match(html, /<body\b[^>]*>[\s\S]*?<\/body>/i, `${page}: missing body`);
    assert.ok(html.length > 500, `${page}: unexpectedly small HTML document`);
  }
});

test('catch-all route reads legacy pages from the public original directory safely', () => {
  const route = fs.readFileSync(CATCH_ALL_ROUTE, 'utf8');
  assert.match(route, /path\.join\(process\.cwd\(\),\s*'public',\s*'original'\)/);
  assert.match(route, /path\.basename\(file\)/);
  assert.match(route, /fs\.readFile\(path\.join\(ROOT,\s*safe\)/);
});

test('all project case studies preserve the enquiry form and project media section', () => {
  const pages = htmlFiles(ORIGINAL_DIR).filter((name) => name.startsWith('project-'));
  assert.equal(pages.length, 10, 'expected all ten project case-study pages');

  for (const page of pages) {
    const html = fs.readFileSync(path.join(ORIGINAL_DIR, page), 'utf8');
    assert.match(html, /id=["']cb-project-enquiry-form["']/i, `${page}: project enquiry form missing`);
    assert.match(html, /cb-project-video/i, `${page}: project video section missing`);
    assert.match(html, /name=["']email["']/i, `${page}: enquiry email field missing`);
    assert.match(html, /name=["']phone["']/i, `${page}: enquiry phone field missing`);
  }
});

test('homepage preserves the authored introduction video and media-features sections', () => {
  const html = fs.readFileSync(path.join(ORIGINAL_DIR, 'index.html'), 'utf8');
  assert.match(html, /id=["']intro-video["']/i);
  assert.match(html, /id=["']media-features["']/i);
});

test('legacy news alias remains a redirect target to the blog route', () => {
  const route = fs.readFileSync(CATCH_ALL_ROUTE, 'utf8');
  assert.match(route, /slug\[0\]\s*===\s*['"]news\.html['"][\s\S]*?redirect\(['"]\/blog['"]\)/);
});

test('assessment route remains an App Router page', () => {
  const assessmentRoute = path.join(REPO_ROOT, 'app', 'assessment', 'page.tsx');
  assert.ok(fs.existsSync(assessmentRoute), 'assessment page route must remain present');
});

test('legacy enquiry handler posts to the same-origin API and handles failures', () => {
  const component = fs.readFileSync(path.join(REPO_ROOT, 'components', 'LegacyDocument.tsx'), 'utf8');
  assert.match(component, /fetch\(["']\/api\/enquiries["']/);
  assert.match(component, /method:\s*["']POST["']/);
  assert.match(component, /credentials:\s*["']same-origin["']/);
  assert.match(component, /if\s*\(!response\.ok\)\s*throw/);
});
test('legacy HTML links to local .html pages resolve to an existing route file', () => {
  const pages = htmlFiles(ORIGINAL_DIR);
  const knownPages = new Set(pages);
  const broken = [];

  for (const page of pages) {
    const html = fs.readFileSync(path.join(ORIGINAL_DIR, page), 'utf8');
    for (const match of html.matchAll(/\bhref\s*=\s*(["'])(.*?)\1/gi)) {
      const href = match[2].trim();
      if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) continue;

      let pathname;
      try { pathname = decodeURIComponent(href.split(/[?#]/, 1)[0]); }
      catch { continue; }
      if (!/\.html$/i.test(pathname)) continue;

      const target = path.basename(pathname);
      if (!knownPages.has(target)) broken.push(`${page} -> ${href}`);
    }
  }

  assert.deepEqual(broken, [], `broken local HTML page links:\\n${broken.join('\n')}`);
});

test('legacy and published blog routes retain SEO metadata fallbacks and social metadata', () => {
  const route = fs.readFileSync(CATCH_ALL_ROUTE, 'utf8');

  assert.match(route, /api\/public\/seo\?path=/, 'route must request path-specific SEO data');
  assert.match(route, /seo\?\.title\s*\|\|[\s\S]*?legacy\?\.title/, 'page title must fall back to legacy HTML metadata');
  assert.match(route, /seo\?\.description\s*\|\|[\s\S]*?legacy\?\.description/, 'description must fall back to legacy HTML metadata');
  assert.match(route, /alternates:\s*canonical\s*\?\s*\{\s*canonical\s*\}/, 'canonical URL metadata must be retained');
  assert.match(route, /robots:\s*\{\s*index:\s*!noindex,\s*follow:\s*!nofollow\s*\}/, 'SEO robots directives must be respected');
  assert.match(route, /openGraph:\s*\{[\s\S]*?title:\s*ogTitle,[\s\S]*?description:\s*ogDescription,[\s\S]*?images:/, 'Open Graph title, description and image metadata must be provided');
  assert.match(route, /blog\?\.seo\?\.title\s*\|\|\s*blog\?\.title/, 'published blog pages must use blog SEO/title fallbacks');
});
