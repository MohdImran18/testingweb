'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ORIGINAL_PAGES_DIR = path.join(ROOT, 'public', 'original');

function legacyPages() {
  return fs.readdirSync(ORIGINAL_PAGES_DIR)
    .filter((name) => name.toLowerCase().endsWith('.html'))
    .sort();
}

function readPage(name) {
  return fs.readFileSync(path.join(ORIGINAL_PAGES_DIR, name), 'utf8');
}

function anchorHrefs(html) {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map((match) => match[1]);
}

test('served legacy pages do not link to the staging host', () => {
  const offenders = legacyPages()
    .filter((name) => /onrender\.com/i.test(readPage(name)))
    .map((name) => name);
  assert.deepEqual(offenders, []);
});

test('internal .html links on served legacy pages resolve to a served page', () => {
  const pages = new Set(legacyPages());
  const broken = [];
  for (const name of pages) {
    for (const href of anchorHrefs(readPage(name))) {
      if (/^(?:[a-z]+:|\/\/|#)/i.test(href)) continue;
      const target = href.split('#')[0].split('?')[0].replace(/^\//, '');
      if (target && target.toLowerCase().endsWith('.html') && !pages.has(target)) {
        broken.push(`${name} -> ${href}`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test('served legacy pages contain no protocol-relative links', () => {
  const offenders = [];
  for (const name of legacyPages()) {
    for (const href of anchorHrefs(readPage(name))) {
      if (href.startsWith('//')) offenders.push(`${name} -> ${href}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('served legacy pages contain no mojibake characters', () => {
  const mojibake = /[\u00c2\u00c3\u00e2][\u0080-\u00bf\u2018\u2019\u201a\u201c\u201d\u201e\u2020\u2021\u2026\u2030\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u02c6\u02dc\u2122]/;
  const offenders = legacyPages()
    .filter((name) => mojibake.test(readPage(name)))
    .map((name) => name);
  assert.deepEqual(offenders, []);
});

test('repository root holds no duplicate legacy site artifacts', () => {
  const rootEntries = fs.readdirSync(ROOT);
  const duplicatePages = rootEntries.filter((name) => name.toLowerCase().endsWith('.html'));
  assert.deepEqual(duplicatePages, [], 'root-level HTML duplicates must not be committed');
  for (const dir of ['assets', 'sitemap.xml', 'patch-product-video.js']) {
    assert.equal(fs.existsSync(path.join(ROOT, dir)), false, `${dir} must not exist at the repository root`);
  }
});
