# Work Package #12 — Asset and SEO Route Audit

Audit date: 2026-12-21  
Branch: `chore/clearbot-modernization-backlog`

## Legacy asset-reference findings

The 37 HTML files under `public/original/` were inspected for local `src`, `href`, `poster`, lazy-load attributes, `srcset`, and CSS `url(...)` references. The public CSS files were also checked for local URL and import references.

### Confirmed issues and fixes

1. **Products listing image URLs**
   - `public/original/products.html` referenced nine product image instances using relative paths under `assets/unified-products/`.
   - The actual files are stored under `public/original/assets/unified-products/`, not `public/assets/unified-products/`.
   - On the flat App Router page URL, those relative references resolve to the wrong public path.
   - Updated the nine references to absolute `/original/assets/unified-products/...` URLs.
   - Added regression assertions and a local static-asset existence scan to prevent recurrence.

2. **Local legacy stylesheet was dropped by the renderer**
   - The catch-all page loader extracted `<link>` href values but retained only external HTTP(S) links.
   - The legacy HTML uses the same-origin stylesheet `/original/clearbot-design-system.css`, so it was omitted before `LegacyDocument` rendered the stylesheets.
   - Updated extraction to retain actual `rel="stylesheet"` links, both same-origin and external, while excluding unrelated link relations such as icons and preconnects.
   - Added a source regression assertion for stylesheet retention.

3. **Brochure reference**
   - Homepage references `/downloads/Brochure_Clear Robotics_India_2026.pdf`.
   - Confirmed the exact file exists at `public/downloads/Brochure_Clear Robotics_India_2026.pdf`; this is not a missing asset.

### CSS scan

- `public/original/clearbot-design-system.css` currently contains no CSS `url(...)` or `@import` references.
- The asset regression test scans CSS under `public/` and inline HTML CSS URLs, and checks local static files against the public directory.

## Sitemap and robots findings

- `app/sitemap.ts` is the generated App Router sitemap source. It discovers HTML files under `public/original/`, excludes the `news.html` redirect alias, emits clean extensionless paths, and appends published blog slugs returned by `/api/public/blogs`.
- `app/robots.ts` allows public crawling, disallows `/admin` and `/api/`, and points crawlers to `/sitemap.xml` using `NEXT_PUBLIC_SITE_URL` or the canonical default `https://www.clearbot.org`.
- The root `sitemap.xml` and `public/original/sitemap.xml` are byte-identical legacy XML copies. The root-level file is outside Next.js's `public/` static directory; the App Router sitemap route is the intended `/sitemap.xml` endpoint. The nested copy is under `/original/sitemap.xml` and is not referenced by robots.
- No sitemap file was deleted in this audit. Confirm the generated endpoint in a preview deployment before removing either legacy copy.
- Blog entries depend on the local API endpoint `http://127.0.0.1:3000/api/public/blogs`; if the API is unavailable, the function currently omits dynamic blog entries. Verify this dependency in the target hosting architecture before cutover.

## Regression coverage added

- Local static asset references in all legacy HTML and public CSS must resolve to files in `public/`.
- Local stylesheet links must be retained by the legacy renderer.
- Product listing images must use the correct `/original/assets/unified-products/` URL.
- Robots and generated sitemap source contracts are checked.

These checks are source-level regression tests. They do not replace a live HTTP crawl, browser network inspection, or Google Search Console validation.

## Remaining validation

- [ ] Run CI on the latest correction commit and confirm all tests, dependency audit and production build pass.
- [ ] Verify `/sitemap.xml` and `/robots.txt` from a safe preview deployment.
- [ ] Confirm dynamic blog entries are present when the API is available and understand the fallback when it is not.
- [ ] Run browser network checks for all legacy page templates and desktop/mobile visual tests after a safe preview URL is available.

No production deployment, database change, or destructive asset cleanup was performed.
