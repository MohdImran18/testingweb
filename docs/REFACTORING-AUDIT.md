# Clearbot Website – Refactoring Audit

**Source snapshot:** `testingweb-main` ZIP supplied on 2026-12-06
**Scope:** Static source and archive inspection. This is not a production penetration test.

## Executive summary

The application is a Next.js 16 / React 19 frontend with a separate Node.js API on port 3000. Next.js runs on port 3001 and proxies `/api/*` to the API. The API server was also serving arbitrary files from the repository root for non-API requests. That behavior was unnecessary for the documented architecture and could expose source/configuration/data files if reachable. The first refactoring change removes that file-serving behavior: the Node service now handles API routes only and returns JSON 404 for non-API paths.

No live deployment, database, customer data, credentials, or production environment was modified. All work was performed on an extracted copy of the supplied ZIP.

## Verified findings

### 1. API server had a repository-root static file handler

`server.js` handled `/api/*`, but for every other path it resolved a path under the repository root and streamed the file. The path traversal check prevented escaping the root, but did not restrict which files inside the root could be read. This included potential access to source code, package metadata, SQL schema, and local data files.

**Change made:** Removed the static file handler. Non-API requests now return `{ "error": "API route not found." }`. Next.js remains responsible for website pages and public assets, matching `next.config.ts` and `start-web.js`.

### 2. Asset duplication

- `assets/`: 13 files, 4,939,459 bytes.
- `public/assets/`: 13 files, 4,939,459 bytes.
- All 13 files in `assets/` are byte-for-byte identical to the corresponding files in `public/assets/`.
- `public/original/assets/` contains 20 files (1,986,717 bytes) and is a distinct asset set; it must not be merged blindly.

**Recommendation:** Treat `public/assets/` as the canonical Next.js public asset directory. Do not delete root `assets/` in this first pass until deployment behavior and every remaining legacy path have been tested.

### 3. HTML source copies are not byte-identical

The archive contains 36 root-level HTML files and 37 files under `public/original/`. All 36 root-level HTML filenames have a counterpart in `public/original/`, but none of the pairs are byte-identical. These are not safe duplicate-delete candidates without a content-level migration review.

### 4. Unreferenced candidates

- `components/AssessmentCTA.tsx`: no imports/references found outside its own file in the supplied source snapshot. Candidate for removal after checking any dynamically generated imports or external build tooling.
- `html-react-parser`: no application source usage found; appears only in package metadata/lockfile. Candidate for dependency removal after a clean install and full build/test run.
- `patch-product-video.js`: appears to be a one-time patch utility. Keep it out of runtime paths; move to `scripts/` only after confirming it is not used by deployment automation.

These candidates have not been deleted in this pass.

### 5. Configuration and quality gates

- `.node-version` specifies Node `26.14.0` and CI uses Node 26.
- `README-LOCAL.md` still recommends Node 22 LTS. Documentation is inconsistent with the repository's pinned runtime.
- Existing scripts include `check:server`, `test`, `audit:prod`, and `build`.
- No ESLint or Prettier configuration/scripts were found in the supplied project root.
- Existing security tests cover blog sanitization, rate-limit key handling, media signatures, and successful login rate-limit release.

## Validation status

Passed in Phase 2:
- `node --check server.js`
- `node --check server/storage.js`
- `node --check server/auth.js`
- `node --check server/email.js`
- `node --check start-web.js`
- `node --test tests/backend-modules.test.cjs` (5 tests)

Not verified:
- Full `npm test` suite (existing security tests require `sanitize-html`).
- `npm run build` and `npm audit`.
- HTTP startup/health check.

Reason: dependency installation did not complete within the available execution window; the API process consequently could not load `sanitize-html`. A passing production build or full runtime check is not claimed. The new backend module tests run without third-party packages and passed.

## Phase 2 changes – backend and shared admin UI

- Extracted persistence operations into `server/storage.js` using dependency injection. Existing PostgreSQL and JSON fallback behavior is retained.
- Extracted password hashing, session signing/verification, cookie handling, authorization and activity logging into `server/auth.js`.
- Extracted enquiry email formatting and SMTP delivery into `server/email.js`.
- Reduced `server.js` from approximately 920 lines to approximately 735 lines while preserving route definitions and API response logic.
- Extracted shared admin UI primitives (`Stat`, `Detail`, `Field`, `Modal`, `CheckRow`) into `app/admin/components/AdminPrimitives.tsx`.
- Added focused backend module tests and expanded `check:server` to syntax-check every backend module.
- Added `docs/ARCHITECTURE.md` to document module responsibilities and compatibility invariants.

## Next phases

1. Run a clean `npm ci`, full test suite, production build and dependency audit in CI.
2. Add HTTP integration tests proving the API process never serves repository-root files and `/api/health` remains available.
3. Split API route handling into route/controller modules in small groups, preserving endpoint contracts.
4. Split the admin page into leads, projects, blogs, images, partners, SEO, users and settings feature modules without changing permissions or API payloads.
5. Remove confirmed unused dependency/component only after clean build and import-graph checks.
6. Migrate legacy inline scripts to controlled React components in small, regression-tested batches.
7. Consolidate assets only after URL and image-manager regression tests.

## Non-goals of this pass

- No database schema changes.
- No changes to admin users, roles, permissions, sessions, or password hashes.
- No changes to enquiry, blog, SEO, project, or image-manager API contracts.
- No deletion of legacy HTML, images, data, or customer records.
- No production deployment.

## Phase 5 update (2026-12-06)

- Extracted the public/admin site-image API handling into `server/routes/site-images.js` with injected dependencies and focused controller tests.
- Extracted admin domain types and shared lead/SEO constants/default factories into `app/admin/models.ts`.
- Validation: `npm run check:server` passed; the focused backend/route/controller test set passed 13/13.
- Full Next.js build and complete dependency-backed typecheck remain pending because project dependencies have not been installed successfully in this environment.

## Phase 6 update (2026-12-06)

- Split admin domain types/constants into feature folders for Leads, Blogs, Projects, SEO, Media, and Team.
- Kept `app/admin/models.ts` as a compatibility barrel that re-exports the previous public type/constant names.
- Extracted admin date/slug/image formatting and image-slot guidance helpers into `app/admin/lib/formatters.ts`.
- Updated `app/admin/page.tsx` to import domain contracts from their owning feature modules.
- No API endpoints, payloads, permission rules, storage schemas, or UI workflows were intentionally changed.
- Full feature panel UI/state extraction and full dependency-backed production build remain pending.

## Phase 7 update

- Extracted the Admin Settings overview into `app/admin/components/sections/SettingsSection.tsx`.
- Kept data fetching and page-level orchestration in `app/admin/page.tsx`; the extracted section receives a typed read-only settings snapshot.
- Validation: `npm run check:server` passed; focused backend/controller/route tests passed (13/13); TypeScript transpilation syntax checks passed for the Admin page and new Settings section.
- Full Next.js production build and complete TypeScript project check remain pending because project dependencies are not installed in this workspace.

## Phase 8 update

- Extracted the complete SEO editor and search preview into `app/admin/components/sections/SeoSection.tsx`.
- Kept SEO data loading, save API call, selected page state, and content-role visibility in `app/admin/page.tsx` to preserve existing access control and API behavior.
- The extracted component consumes the canonical page list from `app/admin/features/seo/types.ts` and the shared `CheckRow` primitive.
- No SEO API endpoint, HTTP method, payload field, metadata field, or SEO page option was intentionally changed.
- Validation for this phase: backend syntax and the dependency-free backend/route/controller tests; TypeScript/TSX syntax transpilation for changed frontend files. Full Next.js build remains pending until dependencies are installed.


## Phase 9 update – Leads section extraction (2026-12-06)

- Extracted the Leads & Enquiry Management UI (filters, table, status changes, detail drawer, follow-up notes, and manual enquiry modal) into `app/admin/components/sections/LeadsSection.tsx`.
- `app/admin/page.tsx` retains data loading, role visibility, API calls, CSV generation, mutation state, and notification/error handling; the section receives those through explicit props.
- Preserved existing `/api/admin/leads` endpoints, query parameters, mutation payloads, status labels, note behavior, manual-enquiry fields, and Sales/Super Admin visibility.
- Removed now-unused imports from the Admin page. No database or API contract changes were made.
- Validation: `npm run check:server` passed; focused backend/controller/route tests passed 13/13; TypeScript transpilation syntax checks passed for `app/admin/page.tsx` and `LeadsSection.tsx`.
- Full test suite remains blocked by missing installed dependency `sanitize-html` in `tests/security.test.cjs`; full Next.js build and dependency-backed typecheck remain unverified.

## Phase 10 update – Projects section extraction (2026-12-06)

- Extracted the Project Manager toolbar, create/edit form, project table, publication controls, and empty state into `app/admin/components/sections/ProjectsSection.tsx`.
- `app/admin/page.tsx` retains project loading, role visibility, slug validation, save/delete/publish API calls, state updates, and user-facing notices. These operations are passed as explicit callbacks to the presentational section.
- Preserved `/api/admin/projects` endpoints, PATCH/POST/DELETE methods, payload fields, publication status values, confirmation before delete, and the existing content-role visibility condition.
- Validation: `npm run check:server` passed; focused backend/route/controller tests passed 13/13; TypeScript transpilation syntax checks passed for `app/admin/page.tsx` and `ProjectsSection.tsx`.
- Full dependency-backed TypeScript check, Next.js production build, and browser-level UI regression test remain pending because project dependencies are not installed in this workspace.


## Final consolidation check (2026-12-06)

- Re-ran `npm run check:server`: passed.
- Re-ran the dependency-free backend, route-group and site-image controller tests: 13/13 passed.
- Re-ran `npm test`: 13 tests passed and the security test file could not load because `sanitize-html` is not installed in this workspace.
- Attempted a clean `npm ci --ignore-scripts --no-audit --no-fund`; the install timed out before dependencies were available. Partial `node_modules` output was removed from the deliverable.
- Updated `README-LOCAL.md` to use `npm ci` so local setup follows the committed lockfile.

### Remaining work — not silently marked complete

1. Extract the remaining inline Admin UI panels (Blog Manager, Website Image Manager, Clients & Partners, and User Access) into feature sections. Their current UI, API handlers, and role checks remain in `app/admin/page.tsx`.
2. Run `npm ci` in an environment with reliable package-registry access, then run the complete `npm test`, `npm run build`, TypeScript project check, and `npm run audit:prod`.
3. Add HTTP-level integration tests for the API-only static-file boundary and health route.
4. Perform browser regression checks for admin workflows, original `.html` routes, enquiry submission, image/video upload and restore, and partner scheduling.
5. Review the duplicated root `assets/` directory, legacy HTML copies, unused `AssessmentCTA` candidate and `html-react-parser` dependency only after URL/import/deployment regression checks.
6. Deploy only after the above gates pass; no production deployment was made as part of this refactor.

The completed Phase 1–10 changes are included in this source snapshot. The items above are known outstanding tasks, not claims of completion.


## Consolidation pass – 2026-12-06

- Hardened cookie parsing so malformed percent-encoding in a cookie cannot throw and interrupt request authentication. Added a regression test covering malformed and valid cookies in the same header.
- Added a TypeScript project check (`npx tsc --noEmit`) to CI so frontend type errors are caught alongside the API syntax check, tests, dependency audit and production build.
- Preserved legacy HTML/assets, existing API routes, payload contracts, database schema and admin roles. No production data or deployed service was touched.
- The remaining work listed above is intentionally not represented as completed: route-level CSRF/Origin policy needs deployment-origin confirmation; the remaining admin panels and legacy pages require regression-tested extraction/migration; production build/audit/E2E checks require successful dependency installation and execution in CI or a Node 26 environment.
