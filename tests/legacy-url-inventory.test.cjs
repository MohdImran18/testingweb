'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ORIGINAL = path.join(ROOT, 'public', 'original');
const INVENTORY = require('./e2e/urls.json');
const NEXT_CONFIG = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
const LEGACY_ROUTE = fs.readFileSync(path.join(ROOT, 'app', '[[...slug]]', 'page.tsx'), 'utf8');

test('checked-in legacy URL inventory covers every public original HTML page exactly once', () => {
  const files = fs.readdirSync(ORIGINAL).filter((name) => name.toLowerCase().endsWith('.html')).sort();
  const inventoryFiles = INVENTORY.map((entry) => entry.sourceFile).sort();

  assert.equal(INVENTORY.length, 37, 'the current baseline contains 37 public legacy HTML documents');
  assert.deepEqual(inventoryFiles, files, 'inventory and public/original directory must stay in sync');
  assert.equal(new Set(INVENTORY.map((entry) => entry.path)).size, INVENTORY.length, 'clean paths must be unique');
  assert.equal(new Set(INVENTORY.map((entry) => entry.htmlAlias)).size, INVENTORY.length, '.html aliases must be unique');
});

test('every legacy HTML alias maps to its clean route using permanent redirects', () => {
  assert.match(NEXT_CONFIG, /source:\s*['"]\/index\.html['"][\s\S]*?destination:\s*['"]\/['"][\s\S]*?permanent:\s*true/);
  assert.match(NEXT_CONFIG, /source:\s*['"]\/:slug\.html['"][\s\S]*?destination:\s*['"]\/:slug['"][\s\S]*?permanent:\s*true/);

  for (const entry of INVENTORY) {
    assert.equal(entry.htmlAlias, '/' + entry.sourceFile, entry.sourceFile + ': alias must remain the original .html URL');
    if (entry.sourceFile === 'index.html') assert.equal(entry.htmlAliasDestination, '/');
    else assert.equal(entry.htmlAliasDestination, entry.path, entry.sourceFile + ': alias destination must match clean path');
  }
});

test('legacy news URL remains an intentional redirect to the unified blog route', () => {
  const news = INVENTORY.find((entry) => entry.sourceFile === 'news.html');
  assert.ok(news, 'news.html must remain represented in the public inventory');
  assert.equal(news.path, '/news');
  assert.equal(news.expected, 'redirect');
  assert.equal(news.redirectTo, '/blog');
  assert.match(LEGACY_ROUTE, /slug\[0\]\s*===\s*['"]news['"][\s\S]*?redirect\(['"]\/blog['"]\)/);
});

test('all same-site .html links in legacy documents target an inventoried alias', () => {
  const aliases = new Set(INVENTORY.map((entry) => entry.htmlAlias));
  const broken = [];
  let checked = 0;

  for (const entry of INVENTORY) {
    const html = fs.readFileSync(path.join(ORIGINAL, entry.sourceFile), 'utf8');
    const base = new URL(entry.path, 'https://www.clearbot.org');
    for (const match of html.matchAll(/\bhref\s*=\s*(["'])(.*?)\1/gi)) {
      const rawHref = match[2].trim();
      if (!rawHref || /^(?:mailto:|tel:|javascript:|data:|blob:|#)/i.test(rawHref)) continue;
      let target;
      try { target = new URL(rawHref, base); } catch { continue; }
      if (!['clearbot.org', 'www.clearbot.org'].includes(target.hostname.toLowerCase())) continue;
      if (!/\.html$/i.test(target.pathname)) continue;
      checked += 1;
      if (!aliases.has(target.pathname)) broken.push(entry.sourceFile + ' -> ' + rawHref);
    }
  }

  assert.ok(checked > 0, 'the crawler must inspect legacy .html navigation links');
  assert.deepEqual(broken, [], 'unmapped internal .html links (checked ' + checked + '):\n' + broken.join('\n'));
});
