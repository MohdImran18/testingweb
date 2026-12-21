# Work Package #9 — Live Repository Reconciliation Audit

Audit date: 2026-12-21  
Repository: `MohdImran18/testingweb`  
Branch: `chore/clearbot-modernization-backlog`  
Audited revision: `188929bebfefad297d07267c4a5663efbf3659d2`

## Verified runtime behavior

- `app/[[...slug]]/page.tsx` reads legacy page HTML from `public/original/` using `fs.readFile`.
- Next.js serves static public assets from `public/`; the Node API does not serve repository-root files (also stated in `README-LOCAL.md`).
- Therefore, root-level HTML files are not the page source currently read by the catch-all route. They are reconciliation candidates, not safe deletion candidates until their content has been compared and any unique content preserved.
- The root-level `assets/` folder must not be treated as the live static asset directory merely because it duplicates some files in `public/assets/`.

## Current HTML comparison

The current branch contains 36 root-level HTML files with same-named files under `public/original/`. Git blob SHA comparison confirms **all 36 pairs differ**. File-size differences alone do not establish which version is newer or more complete.

| Page group | Files | Reconciliation status |
|---|---:|---|
| Core pages (home, about, contact, deployment, products, services, projects, blog, news) | 9 | Content-level comparison required |
| Product detail pages | 3 | Content-level comparison required |
| Service detail pages | 4 | Content-level comparison required |
| Project/case-study pages | 9 | Content-level comparison required |
| Blog article pages | 11 | Content-level comparison required |
| **Total** | **36** | **Not safe to delete or bulk-overwrite** |

## Asset comparison

The 13 top-level files in root `assets/` have matching Git blob SHAs in `public/assets/`. This proves those 13 pairs are byte-identical. It does **not** prove that the complete nested root asset tree is redundant or that no build/maintenance script reads it. Do not delete the root asset tree until a repository-wide reference check includes nested files and tooling.

## Other #9 checks

| Item | Live-branch evidence | Decision |
|---|---|---|
| Staging host in homepage | Neither root `index.html` nor `public/original/index.html` contains `testingweb-fj6e.onrender.com` at this revision | Homepage staging-host references are already resolved; retain the prior fix |
| Legacy renderer | Catch-all route still reads `public/original/` and renders via `LegacyDocument` | Keep until page migration (#23–#28) and regression coverage (#12) are complete |
| Assessment route | `app/assessment/` exists; the assessment route is documented in local setup instructions | Preserve the route; do not remove based only on an apparently unused CTA component |
| One-off patch script | `patch-product-video.js` is present and not listed in package scripts; it contains imperative source-edit operations | Preserve for now; confirm historical/external use before archive/removal |
| HTML parser dependency | `html-react-parser` is present in `package.json`; dependency removal also requires lockfile regeneration and full validation | Do not remove until import/reference audit and clean-install validation are complete |
| Sitemap | Root `sitemap.xml` and an App Router sitemap route both exist | Compare generated sitemap URLs and deployment behavior before removing either |

## Next implementation actions

1. Produce content-aware diffs for all 36 HTML pairs, grouped by page type.
2. Identify root-only text, metadata, structured data, links, forms, and media references; port only verified missing content into `public/original/`.
3. Build and run a reference scanner over application code, scripts, workflows, and docs before deleting duplicate assets.
4. Validate all public URLs, metadata, internal links, enquiry forms, and admin media behavior.
5. Remove only confirmed redundant files in a separate, reviewable commit after baseline tests are available.

## Completion status

**#9 remains in progress.** This audit updates the source-of-truth map and confirms that the homepage staging-host references are already gone. No HTML, assets, dependencies, routes, database records, or production resources were deleted or changed during this audit. A content-level reconciliation and regression baseline are still required.
