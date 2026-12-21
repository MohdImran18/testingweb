# Work Package #12 — Regression Baseline Audit

Audit date: 2026-12-21  
Branch: `chore/clearbot-modernization-backlog`

## Existing automated checks

The repository already has a GitHub Actions workflow at `.github/workflows/ci.yml`. For pull requests targeting `main`, it runs:

1. `npm ci`
2. `npm run check:server` — Node syntax checks for the API and selected route/controller files
3. `npx tsc --noEmit` — TypeScript type-check
4. `npm test` — Node built-in test runner
5. `npm run audit:prod` — production dependency audit at high severity
6. `npm run build` — Next.js production build

The package scripts currently include `test: node --test`, `build: next build`, `check:server`, and `audit:prod`. No dedicated Playwright, Jest, Vitest, URL crawler, or visual-regression script is declared.

## Existing test files

- `tests/backend-modules.test.cjs`
- `tests/route-groups.test.cjs`
- `tests/security.test.cjs`
- `tests/site-images-controller.test.cjs`

These provide a starting point for backend/security regression coverage. They do not by themselves establish that every public HTML route renders correctly or that forms, SEO metadata, links, images and mobile layouts work end-to-end.

## Important gaps to close

| Coverage area | Current evidence | Required next step |
|---|---|---|
| Build and TypeScript | CI runs type-check and production build | Capture a green baseline run and retain logs/artifacts |
| API/security unit tests | Four Node test files exist | Review coverage and add tests for uncovered critical paths |
| Public URL inventory | No URL inventory/crawler script identified | Generate route inventory from the live app and sitemap; assert expected status/redirect |
| HTML route rendering | Catch-all reads `public/original/` | Add smoke tests for all 36 HTML paths and key non-HTML routes |
| Enquiry forms | Shared legacy submit handler and project-specific forms exist | E2E submit success/error validation without sending real production leads |
| SEO metadata | Metadata generated from API SEO records and legacy page title/description | Assert title, description, canonical, robots, Open Graph and sitemap |
| Internal links/assets | No crawler identified | Crawl local rendered pages and fail on broken internal links/assets |
| Visual/mobile | No Playwright or visual baseline identified | Add representative desktop/mobile screenshots for homepage, product, service, project, blog and contact |
| Admin access | Existing backend tests may cover portions | Add role/permission and image-management browser/API regression cases |

## Recommended implementation sequence

1. Preserve current CI checks and first obtain a green CI run for the current branch.
2. Add Playwright as a dev dependency only after confirming the chosen CI browser installation approach.
3. Create route smoke tests for the 36 original HTML URLs plus `/`, `/assessment`, `/blog`, and representative dynamic blog routes.
4. Add an internal-link and asset crawler against the local preview server.
5. Add form tests using a test-only API/stub or isolated test storage; never submit test enquiries to production.
6. Add SEO metadata assertions and a sitemap comparison.
7. Add screenshot baselines for key templates at desktop and mobile viewports.
8. Make these checks required CI gates after they are stable.

## CI status limitation

This audit verifies the workflow definition and scripts in the repository. It does not claim that a workflow has passed. The latest checked workflow-run query did not return a completed run for the audit commit; check the GitHub Actions page for current execution state.

## Safety

Do not use production credentials, send real enquiries, change production data, or deploy while establishing this baseline. No runtime code or production resource was changed during this audit.

## First implementation slice — legacy page source regression checks

Added `tests/legacy-pages.test.cjs` using the existing Node built-in test runner (no new package or lockfile changes). It checks:

- The legacy page inventory is present (37 HTML documents).
- Every legacy document has an HTML shell, title and body.
- The catch-all route continues to read from `public/original/` using a basename-safe file path.
- All ten project case studies retain their project enquiry form, video section, email field and phone field.
- The homepage retains the introduction-video and media-features sections.
- The assessment App Router page remains present.
- Legacy enquiry submission continues to use same-origin `POST /api/enquiries` and handles non-success responses.
- The legacy `news.html` alias continues to redirect to `/blog`.

These are **source/inventory regression checks**, not browser-level route, visual, or form-submission E2E tests. Playwright is still a separate follow-up. The new test file is automatically picked up by the existing `node --test` command.


## CI finding and correction — 2026-12-21

The first run of the new test suite exposed an inventory expectation error: the repository contains ten `project-*.html` case studies, not nine. The tenth page (`project-falgu-river-gaya.html`) also contains the enquiry form and video section. Updated the regression test to cover all ten. The correction is committed; the new CI run must complete before the suite can be called green.
