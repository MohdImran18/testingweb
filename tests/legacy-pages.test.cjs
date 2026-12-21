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

function walkFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    return entry.isDirectory() ? walkFiles(fullPath) : [fullPath];
  });
}

test('legacy HTML and public CSS local asset references resolve to files in public', () => {
  const publicRoot = path.join(REPO_ROOT, 'public');
  const assetExtensions = new Set([
    '.css', '.js', '.mjs', '.png', '.jpg', '.jpeg', '.webp', '.gif',
    '.svg', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.mp4',
    '.webm', '.pdf', '.avif',
  ]);
  const missing = [];

  function checkReference(reference, sourceFile) {
    const raw = reference.trim().replace(/^['"]|['"]$/g, '');
    if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw)) return;

    const pathname = raw.split(/[?#]/, 1)[0];
    if (!pathname) return;
    let decoded;
    try { decoded = decodeURIComponent(pathname); }
    catch { decoded = pathname; }

    const extension = path.posix.extname(decoded).toLowerCase();
    if (!assetExtensions.has(extension)) return;

    // Legacy documents are rendered on flat App Router paths, so their relative
    // "assets/..." URLs resolve from the site root just like "/assets/...".
    const publicRelative = path.posix.normalize(decoded.replace(/^\/+/, '').replace(/^\.\//, ''));
    const target = path.join(publicRoot, ...publicRelative.split('/'));
    if (!target.startsWith(publicRoot + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      missing.push(`${path.relative(REPO_ROOT, sourceFile)} -> ${raw}`);
    }
  }

  const htmlFilesOnDisk = walkFiles(ORIGINAL_DIR).filter((file) => file.toLowerCase().endsWith('.html'));
  for (const file of htmlFilesOnDisk) {
    const html = fs.readFileSync(file, 'utf8');
    for (const match of html.matchAll(/(?:\bsrc|\bhref|\bposter|\bdata-src|\bdata-background|\bsrcset)\s*=\s*(["'])(.*?)\1/gi)) {
      const value = match[2];
      if (match[0].toLowerCase().includes('srcset')) {
        for (const candidate of value.split(',')) checkReference(candidate.trim().split(/\s+/)[0], file);
      } else {
        checkReference(value, file);
      }
    }
    for (const match of html.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
      checkReference(match[2], file);
    }
  }

  const cssFiles = walkFiles(publicRoot).filter((file) => file.toLowerCase().endsWith('.css'));
  for (const file of cssFiles) {
    const css = fs.readFileSync(file, 'utf8');
    for (const match of css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) checkReference(match[2], file);
    for (const match of css.matchAll(/@import\s+(?:url\()?\s*(["'])(.*?)\1/gi)) checkReference(match[2], file);
  }

  assert.deepEqual(missing, [], `missing local static assets:\\n${missing.join('\\n')}`);
});

test('robots and generated sitemap retain the intended public SEO routes', () => {
  const robots = fs.readFileSync(path.join(REPO_ROOT, 'app', 'robots.ts'), 'utf8');
  const sitemap = fs.readFileSync(path.join(REPO_ROOT, 'app', 'sitemap.ts'), 'utf8');

  assert.match(robots, /allow:\s*['"]\/['"]/);
  assert.match(robots, /disallow:\s*\[['"]\/admin['"],\s*['"]\/api\//);
  assert.match(robots, /sitemap:\s*`\$\{base\.replace\(\/\\\$\/,\s*['"]['"]\)\}\/sitemap\.xml`/);
  assert.match(sitemap, /public['"],\s*['"]original['"]/);
  assert.match(sitemap, /news\.html/);
  assert.match(sitemap, /api\/public\/blogs/);
  assert.match(sitemap, /encodeURIComponent\(blog\.slug\)/);
  assert.match(sitemap, /https:\/\/www\.clearbot\.org/);
});

test('legacy renderer retains same-origin stylesheet links and product images use public asset URLs', () => {
  const route = fs.readFileSync(CATCH_ALL_ROUTE, 'utf8');
  const products = fs.readFileSync(path.join(ORIGINAL_DIR, 'products.html'), 'utf8');

  assert.match(route, /rel\.includes\(['"]stylesheet['"]\)/, 'local and external stylesheet links must be preserved');
  assert.match(route, /filter\(\(href\): href is string => typeof href === ['"]string['"]\)/);
  assert.match(products, /src=['"]\/original\/assets\/unified-products\//, 'product listing images must use their actual public URL');
  assert.doesNotMatch(products, /src=['"]assets\/unified-products\//, 'broken relative product image URLs must not return');
});
