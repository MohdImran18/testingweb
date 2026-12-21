# Clearbot Website Modernization Roadmap

Target repository: `MohdImran18/testingweb`  
Baseline: `main` branch and the supplied `testingweb-main` source ZIP.  
Reference plan: the 2026-12-17 Clearbot website modernization issue snapshot (#8–#33). That snapshot names a different repository (`clearbothk/website`), so its issue numbers are used here as work-package references, not assumed to be issues in this repository.

## Executive status

- [x] Create an isolated modernization branch.
- [x] Review the supplied source tree and compare the legacy HTML/assets.
- [ ] Establish and record a reproducible baseline for tests, type-check and production build.
- [ ] Complete modernization work packages below.
- [ ] Deploy only after data, SEO, admin and rollback checks pass.

## First audit findings — work package #9

| Finding | Evidence from supplied source ZIP | Safe next action |
|---|---|---|
| Duplicate root HTML copies | 36 root-level HTML files; all 36 differ byte-for-byte from their `public/original/` counterparts | Compare content and port any newer root-only content before deleting anything |
| Duplicate root assets | 13 files in root `assets/`; all 13 match `public/assets/` byte-for-byte | Confirm no scripts/build tools reference root `assets/`, then remove in a separate cleanup commit |
| Unused parser dependency | `html-react-parser` appears in package metadata/lockfile but no application import was found | Remove only after clean install, tests, type-check and build |
| Assessment CTA | `components/AssessmentCTA.tsx` has no source references in the supplied snapshot; `app/assessment/` exists | Product-owner decision required for the assessment route; do not remove the route implicitly |
| One-off patch script | `patch-product-video.js` exists and is not referenced by package scripts | Verify no external deployment use, then archive or remove |
| Staging-host links | Five hard-coded `testingweb-fj6e.onrender.com` references found in `public/original/index.html` | Replace with relative/canonical paths and test links |
| Stale sitemap candidate | Root `sitemap.xml` exists while the app also has a sitemap route | Verify generated sitemap output before removing the root file |
| Fragmented docs | `README.txt`, `README-LOCAL.md`, `README-ADMIN.md`, `SECURITY-AND-OPERATIONS.md`, historical notes | Consolidate after target architecture and deployment choices are confirmed |

### Content-level reconciliation — 2026-12-21

The 36 root/public HTML pairs have now been inspected for titles, H1s, metadata, image/form counts, internal links, extracted text length and representative section structure. Findings are recorded in [HTML-CONTENT-RECONCILIATION.md](./HTML-CONTENT-RECONCILIATION.md).

Key decision: **do not wholesale overwrite or delete either set.** Root files and `public/original/` represent different page generations. In particular, public project pages contain project-video and enquiry-form sections absent from root copies; the public homepage has intro-video/media-features sections absent from the root copy, while root pages contain some richer product/service copy and a different navigation system. The root files are a content reference for selective, editorially approved migration.

- [x] Pair and inspect all 36 HTML files.
- [x] Identify functional differences that must be preserved (especially project enquiry forms).
- [ ] Approve page-by-page content ports and metadata corrections.
- [ ] Establish URL, SEO, visual and form regression checks before cleanup.
- [ ] Remove root HTML only after reference scans and migration sign-off.

### Live repository verification — 2026-12-21

A second audit was run against the current working branch, not just the uploaded ZIP. The detailed findings are in [HTML-RECONCILIATION-AUDIT.md](./HTML-RECONCILIATION-AUDIT.md).

- Confirmed the catch-all route reads page files from `public/original/`; root HTML copies are not the current runtime source.
- Confirmed all 36 root/public HTML pairs have different Git blob SHAs. No bulk overwrite or deletion is safe yet.
- Confirmed 13 top-level root asset files have byte-identical counterparts in `public/assets/`; the nested root asset tree and all tooling references still need checking.
- Confirmed neither root `index.html` nor `public/original/index.html` contains the old Render staging hostname at this revision.
- Preserved the assessment route, one-off patch script, parser dependency, both sitemap candidates, all HTML files and all assets pending reference/content checks.

**Important:** Work package #9 is audited but not yet safe to mark complete. The 36 HTML pairs are not identical, so deleting the root copies now could lose content. The source ZIP is a snapshot; re-run this inventory against the latest branch before applying deletions.

## Pending work list

### A. Safety and engineering foundations

- [ ] **#9 — Cleanup and deduplication:** reconcile all 36 root/public HTML pairs; confirm asset references; resolve assessment route; remove only verified dead files/dependencies; remove staging-host references; archive historical notes.
- [ ] **#10 — Code standards:** initial `.editorconfig`, Prettier settings/ignore rules and `docs/CODE-STANDARDS.md` added. ESLint, Prettier dependency/lockfile installation, lint/format scripts, CI gates and TypeScript option review remain pending.
- [ ] **#11 — Runtime/dependencies:** align Node/tooling pins and package metadata; review open Dependabot PRs individually; avoid major upgrades without compatibility tests.
- [ ] **#12 — Regression safety net:** create URL inventory, Playwright E2E, internal-link crawler, desktop/mobile visual baselines, SEO snapshots, enquiry/admin flows and API contract tests.
- [ ] **#33 — Contributor documentation:** consolidate README, architecture, database, deployment, contribution and AI-agent guidance after architecture decisions settle.

### B. Cloudflare and backend foundation

- [ ] **#13 — D1 schema:** define normalized schema with Drizzle, migrations, local seed workflow and database documentation.
- [ ] **#14 — Workers scaffolding:** configure OpenNext, Wrangler, preview/production environments, bindings, cache and generated Cloudflare types.
- [ ] **#15 — API/service refactor:** move the separate Node HTTP API into thin Next.js route handlers and typed services while preserving API contracts.
- [ ] **#16 — D1 repositories:** replace PostgreSQL/JSON persistence with D1 repositories and integration tests; remove old storage only after parity.
- [ ] **#17 — R2 media:** migrate binary uploads to R2 while preserving existing media IDs and public URLs.
- [ ] **#18 — Workers-compatible services:** replace/adapter email, rate limiting, bot protection, password/session crypto and CSRF protections; preserve existing admin password verification.

### C. Frontend and content migration

- [ ] **#19 — Admin routing:** split the admin SPA into feature routes without changing roles, permissions or API behavior.
- [ ] **#20 — Design system:** shared marketing layout, design tokens, navigation, footer and reusable components.
- [ ] **#21 — Image pipeline:** replace inline base64/DOM-index image management with stable named image slots and optimized media handling.
- [ ] **#22 — Typed content model:** define typed page, product, service, project and blog/post schemas plus content source-of-truth.
- [ ] **#23 — Home page:** rebuild as native React components and verify content, interactions and SEO against baseline.
- [ ] **#24 — About/contact/deployment pages:** migrate native routes and enquiry form with validation and spam protection.
- [ ] **#25 — Product pages:** migrate Alligator Neo, Class 1/2/3 and product listing.
- [ ] **#26 — Services:** migrate service listing and four service detail pages.
- [ ] **#27 — Projects:** migrate listing and ten case-study pages using a shared dynamic template.
- [ ] **#28 — Blog/news:** unify static and CMS posts, server-render listings, pagination/categories, redirects, RSS and Article JSON-LD.
- [ ] **#29 — Remove legacy renderer:** delete catch-all HTML rendering only after all page migrations; implement static/ISR/dynamic rendering, metadata, sitemap, redirects and CSP.

### D. Data migration, delivery and cutover

- [ ] **#30 — Production data migration:** dry-run export/import from Render PostgreSQL to D1/R2; verify row counts, deep samples, media URLs and admin login; prepare rollback runbook.
- [ ] **#31 — CI/CD:** add Cloudflare preview deployments, production approval gate, migrations/secrets handling, required checks and observability.
- [ ] **#32 — Production cutover:** attach domains, execute verified migration, smoke-test forms/admin/media, monitor for seven days, archive final backup, then decommission Render.

### Regression baseline audit — 2026-12-21

The current CI workflow and test inventory have been reviewed. Details are in [REGRESSION-BASELINE-AUDIT.md](./REGRESSION-BASELINE-AUDIT.md).

- [x] Confirm CI runs install, server syntax, TypeScript, Node tests, production dependency audit and Next.js build.
- [x] Inventory the four existing Node test files.
- [x] Confirm no Playwright, URL crawler or visual-regression suite is currently declared.
- [ ] Obtain a green CI run and capture the baseline.
- [ ] Add route smoke tests, enquiry-form E2E coverage, SEO assertions, broken-link/asset checks and desktop/mobile visual tests.

## Recommended execution order

1. #9 audit/reconciliation (in progress), then #12 regression baseline and #10 standards.
2. #11 dependency/runtime alignment and #13 D1 schema.
3. #14 Workers scaffolding, then #15 API/service layer.
4. #16 D1 repositories, #17 R2 and #18 Workers-compatible services.
5. #19–#22 admin/design/content foundations.
6. #23–#28 page migrations in small, independently testable PRs.
7. #29 remove legacy rendering.
8. #30 data migration, #31 CI/CD and #32 production cutover.
9. #33 final documentation refresh after the target architecture is live.

## Release gates

A work package is not complete until applicable checks pass:

- `npm ci`
- `npm run check:server`
- `npx tsc --noEmit`
- `npm test`
- `npm run build`
- `npm run test:e2e` once introduced
- Public URL, redirect, SEO and internal-link checks
- Admin authentication/authorization and enquiry workflow checks
- Data/media migration verification and tested rollback before production cutover

## Safety rules

- One modernization work package per PR where practical.
- Never delete legacy HTML, media, PostgreSQL or Render resources before parity and rollback are proven.
- Preserve public URLs, canonical URLs, API response contracts, admin roles/permissions and existing password hashes.
- Never commit credentials, tokens, production data or secrets.
- Keep the production branch deployable; use preview environments for migration validation.

### First regression implementation — 2026-12-21

Added `tests/legacy-pages.test.cjs` to the existing Node test suite. It covers the 37-page legacy HTML inventory, catch-all source directory, all nine project enquiry forms/video sections, homepage media sections, assessment route, same-origin enquiry POST handling and the news alias redirect.

These are source/inventory regression checks only. They do not replace browser-level Playwright route, visual or form-submission tests.

### CI baseline verification — 2026-12-21

The existing CI baseline has now been reproduced on the modernization branch. Run [50717395889](https://github.com/MohdImran18/testingweb/actions/runs/50717395889) passed dependency installation, server syntax checks, TypeScript, the Node test suite (including the legacy-page regression tests), production dependency audit and the Next.js production build.

- [x] Reproduce the existing CI checks on the modernization branch.
- [x] Add and pass source/inventory regression checks for the legacy page renderer and enquiry form wiring.
- [ ] Add browser-level route, link/asset, SEO and desktop/mobile checks. Playwright is not currently a project dependency; do not claim browser E2E coverage until it is installed and executed against a safe preview/staging environment.
- [ ] Exercise enquiry submission only against a test API/database and test email sink; never submit synthetic enquiries to production.

The CI baseline is complete for the current toolchain, but work package #12 remains partially complete until browser-level coverage and isolated form-flow validation are implemented.


### Asset and SEO route audit — 2026-12-21

The 37 legacy HTML pages and public CSS were scanned for local asset references. The audit found nine broken product-listing image references and a legacy renderer issue that dropped same-origin stylesheets. Both have been corrected on this branch and protected by regression assertions. The homepage brochure PDF was verified to exist.

Detailed findings: [Asset and SEO route audit](./ASSET-AND-SEO-ROUTE-AUDIT.md).

- [x] Scan legacy HTML and CSS for local static asset references.
- [x] Correct product listing image URLs and preserve same-origin stylesheet links.
- [x] Add regression tests for local asset existence, stylesheet retention and sitemap/robots source contracts.
- [ ] Verify generated `/sitemap.xml` and `/robots.txt` from a preview deployment.
- [ ] Verify live browser network requests and desktop/mobile rendering after a safe preview URL is available.


### Code standards foundation — 2026-12-21

- [x] Add shared editor settings through `.editorconfig`.
- [x] Add Prettier configuration and ignore rules without mass-formatting legacy HTML/assets.
- [x] Document TypeScript, Next.js, backend/security and change-hygiene conventions in [CODE-STANDARDS.md](./CODE-STANDARDS.md).
- [ ] Add ESLint and Prettier dependencies with a consistent lockfile update.
- [ ] Add lint/format scripts and CI gates, then validate the complete workflow.
- [ ] Review TypeScript target/options and server-only boundaries before tightening compiler behavior.

This is a documentation/editor-config foundation only; linting and formatting are not yet enforced by CI.


### Node.js runtime and dependency audit — 2026-12-21

Added [NODE-RUNTIME-DEPENDENCY-AUDIT.md](./NODE-RUNTIME-DEPENDENCY-AUDIT.md) covering the current Node pin/engine/CI mismatch, resolved dependency versions, and seven open Dependabot PRs.

- [x] Compare `.node-version`, `package.json`, CI Node version and package-lock root declarations.
- [x] Record the locked versions of the main runtime/framework/tooling dependencies.
- [x] Review open Dependabot upgrade PRs and their latest PR-head CI results.
- [x] Classify major upgrades separately from lower-risk updates; no dependency PR was merged.
- [ ] Confirm the actual preview/production hosting runtime before narrowing the supported Node engine range.
- [ ] Align CI with the exact Node pin after deployment runtime confirmation.
- [ ] Rebase/recreate stale Dependabot PRs, then adopt updates one at a time with preview validation.


### Cloudflare D1 schema foundation — 2026-12-21

Added an initial SQLite-compatible D1 schema and migration documentation:

- [D1 schema design and PostgreSQL-to-D1 mapping](./D1-SCHEMA-DESIGN.md)
- [D1 migration README](../database/d1/README.md)
- `database/d1/migrations/0001_initial.sql`

- [x] Inspect current PostgreSQL storage adapter, authentication, collections and admin model entry points.
- [x] Define typed D1 tables for admin users, leads, blogs, projects, categories, SEO pages, client partners, site images, activity, media metadata and rate limits.
- [x] Preserve complete record payloads in validated JSON text envelopes while promoting common filter fields to indexed columns.
- [x] Add a generic `legacy_records` compatibility table for collections not yet mapped.
- [x] Keep media binary storage out of D1; reserve R2 for object payloads.
- [x] Validate the baseline migration with SQLite in-memory execution (12 tables created successfully).
- [ ] Confirm exact source collection names and key fields for client partners, SEO and site-image slots before writing import mappings.
- [ ] Add Wrangler D1 binding/configuration and run migrations against local D1 in work package #14.
- [ ] Decide and implement one schema source-of-truth (Drizzle or SQL-first) before repository/service code.
- [ ] Build a dry-run importer with row counts, JSON round-trip checks and admin hash preservation before any preview/production migration.

No production/remote D1 database was created or changed. PostgreSQL, local JSON files and existing media remain untouched. This package is a schema foundation, not a completed data migration.


### Cloudflare local D1 tooling and Workers readiness — 2026-12-21

Added:
- `wrangler.toml` with a local-only D1 migration binding and placeholder database ID.
- [Cloudflare Workers readiness decision](./CLOUDFLARE-WORKERS-READINESS.md), documenting the current Node.js + Next.js + PostgreSQL runtime boundary and staged migration path.
- [D1 schema tests](../tests/d1-schema.test.cjs) using Node's built-in SQLite API to execute the baseline SQL, verify all 12 tables/indexes, test JSON round-trip and case-insensitive admin email uniqueness.
- Updated D1 README with local-only Wrangler commands and explicit no-deploy warning.

- [x] Add local D1 Wrangler migration configuration; no Worker entrypoint or production database ID.
- [x] Add automated in-memory SQLite schema and constraint tests.
- [x] Document why the current custom Node API server cannot be switched to Workers by configuration alone.
- [ ] Run Wrangler `--local` migrations after Wrangler CLI is available in the development environment.
- [ ] Confirm latest CI passes with Node 26's `node:sqlite` support.
- [ ] Build read-only PostgreSQL export and D1 dry-run import after exact source field mappings are finalized.
- [ ] Do not create remote resources or deploy until explicit approval and preview compatibility validation.


### PostgreSQL → D1 migration preflight tooling — 2026-12-21

Added:
- `scripts/d1-migration-plan.cjs`: connects to the configured PostgreSQL source using a read-only connection/transaction, reads `admin_records` and media metadata from `admin_media`, reports aggregate checks, and optionally writes a protected SQL staging export.
- `tests/d1-migration-plan.test.cjs`: tests privacy-safe reporting, duplicate admin-email detection, scrypt hash compatibility checks, unmapped collection warnings, ID/hash preservation, SQL escaping and media metadata staging.
- `docs/D1-MIGRATION-RUNBOOK.md`: documents report-only mode, protected SQL output, blockers and explicit non-actions.

- [x] Add read-only PostgreSQL source inspection.
- [x] Add preflight checks for admin emails, scrypt hashes, IDs, content slugs and media metadata.
- [x] Preserve complete JSON records and primary IDs in the D1 `legacy_records` staging table.
- [x] Stage media metadata only; no binary data or R2 transfer.
- [x] Ensure generated SQL is never automatically executed; output requires explicit path and uses owner-only file permissions.
- [ ] Run against an authorized PostgreSQL snapshot and review the aggregate report.
- [ ] Apply export to disposable local D1 and compare counts/JSON/hash checks.
- [ ] Finalize typed table mappings and R2 media transfer before application cutover.

No source PostgreSQL rows, local source files, D1 databases, Cloudflare resources or production settings were modified. No actual production data export was performed in this work package.


### Local SQLite execution and D1 staging integrity verification — 2026-12-21

Added:
- `scripts/verify-d1-migration.cjs`: applies the checked-in D1 baseline and a generated staging SQL export to an isolated in-memory SQLite database, then reports staged record/media counts, JSON validity, admin payload ID/hash compatibility and duplicate admin emails.
- Extended `tests/d1-migration-plan.test.cjs` with an end-to-end generated SQL execution and verification test using temporary dummy records.
- Updated `docs/D1-MIGRATION-RUNBOOK.md` with the local verification command and limitations.

- [x] Execute generated migration SQL against the baseline schema in in-memory SQLite.
- [x] Verify all staged JSON payloads parse and admin payload IDs match their source keys.
- [x] Verify admin records retain compatible `scrypt$` hashes and no duplicate admin emails are present.
- [x] Verify staging row and media metadata counts.
- [ ] Run Wrangler's actual `--local` D1 migration and import after Wrangler CLI is available in the development environment.
- [ ] Run the verifier against an authorized, sanitized PostgreSQL export (not production by default).
- [ ] Validate login compatibility through the actual application authentication service before preview cutover.

This package tests generated SQL with Node's built-in SQLite engine. It does not create a Wrangler D1 database, connect to production PostgreSQL, or prove production login behavior. No production data was used.


### Typed D1 staging projections — 2026-12-21

- [x] Extend the migration SQL generator to populate typed projections for users, leads, blogs, projects, categories, SEO pages, site images and admin activity.
- [x] Preserve every source row and complete JSON payload in `legacy_records`; retain complete JSON in typed-table `data_json` as well.
- [x] Keep unknown or incomplete SEO/site-image records in the compatibility bucket rather than guessing their key fields.
- [x] Keep client-partner projection disabled because the current storage adapter does not confirm the partner collection name or source field mapping.
- [x] Extend synthetic SQLite execution tests to check all eight typed-table counts.
- [x] Verify a synthetic imported scrypt hash using the existing `server/auth.js` password verification function.
- [ ] Confirm the actual SEO page key, site-image slot key and any partner collection from an authorized sanitized source snapshot before enabling additional mappings.
- [ ] Run parity reports against an approved source export and a real local Wrangler D1 database.
- [ ] Build and test the runtime D1 repository/storage adapter separately; the app still uses its existing PostgreSQL/JSON storage.

No production database, credentials, live admin account or Cloudflare resource was used or modified. Package validates SQL projections and fixture hash compatibility only.


### Worker-compatible service adapters — 2026-12-21

Added an isolated Worker-runtime service module and tests:

- `server/workers-services.cjs`: Web Crypto HMAC session signer/verifier using the existing `payload.signature` token structure; D1 atomic window rate limiter using `request_rate_limits`; provider-neutral enquiry email adapter with HTML escaping.
- `tests/workers-services.test.cjs`: verifies session signing, tamper rejection and expiry; D1 rate-limit increments/window isolation/cleanup; email payload escaping and missing-provider behavior.
- Added the module to the server syntax-check command.

**Compatibility boundary:** the Worker session adapter produces the same HMAC-SHA256 token structure, but the current Node authentication service remains active and synchronous. The Worker adapter is not wired into login routes. Existing admin password hashes use Node scrypt; Workers Web Crypto does not provide scrypt, so password verification is intentionally not replaced or approximated. A supported migration path must preserve current hashes and verify logins before any cutover. Email delivery is provider-neutral and requires an explicitly configured Worker-compatible sender binding; no provider or credentials were added.

- [x] Add isolated Web Crypto session adapter.
- [x] Add D1-backed atomic rate-limit adapter.
- [x] Add provider-neutral Worker email notification adapter.
- [x] Add unit tests for tampering, expiry, rate-limit windows and email escaping.
- [ ] Run full CI and validate against Wrangler local D1.
- [ ] Implement a reviewed scrypt compatibility strategy before moving admin authentication to Workers.
- [ ] Wire adapters only after a Worker entrypoint and preview environment exist.

No production login, email provider, rate-limit store, PostgreSQL database, Cloudflare resource or deployment was changed.


### API route-domain regression coverage — 2026-12-21

- [x] Add automated coverage for the API route-domain inventory and current domain matchers.
- [x] Assert specific route groups take precedence over generic public/admin fallback groups.
- [x] Correct `/api/public/seo` classification by evaluating the SEO matcher before generic `/api/public/*` routes.
- [x] Cover auth, enquiries, uploads, site images, client partners, leads, projects, blogs/categories, SEO, users and admin-system fallback.
- [x] Verify non-API and unmatched paths are handled explicitly.

This changes only internal route classification metadata; it does not change API paths, HTTP handlers, response payloads, permissions or storage. Full CI is required before this work is complete.


### Admin dashboard summary service extraction — 2026-12-21

- [x] Extract dashboard aggregation into `server/admin-dashboard.js` without changing the `/api/admin/dashboard` response contract.
- [x] Preserve status counts, UTC-day `newToday`, blog totals and the eight-record recent-lead cap.
- [x] Preserve role-based recent-lead visibility and omit private `notes` and raw `formFields` from the recent-lead projection.
- [x] Add deterministic unit tests for counts, visibility, privacy projection and record cap.
- [x] Include the new module in `check:server` syntax validation.

The HTTP route, authentication, authorization, data stores and response field names remain in `server.js` unchanged. This is a small service-boundary extraction, not a complete admin API migration. Full CI is required before considering it complete.


### Admin leads list filtering extraction — 2026-12-21

- [x] Extract the existing GET /api/admin/leads status and free-text filtering into server/admin-leads.js.
- [x] Preserve exact status matching, the special all status, and case-insensitive search across name, email, company, country and phone.
- [x] Keep authentication, role authorization, query sanitization, storage access and the HTTP response contract in server.js.
- [x] Add unit tests for status/search combinations and empty field values; include the module in server syntax checks.

This is a pure filtering extraction only. POST/PATCH workflows, email notification, activity logging, storage and permissions are unchanged. Full CI is required before considering this package complete.


### Lead domain mapping extraction — 2026-12-21

- [x] Move lead payload normalization and lead-update mapping into `server/lead-domain.js` behind injected runtime helpers.
- [x] Preserve current field allowlist, field length limits, email normalization, default values, note attribution and timestamps.
- [x] Keep HTTP validation, authorization, persistence, activity logging and notification delivery in `server.js`.
- [x] Add deterministic unit tests for creation defaults, bounded form fields, update allowlisting, private-field preservation, notes and dependency requirements.
- [x] Include the new domain module in server syntax validation.

This extraction changes no API routes or response contracts and does not move persistence or side effects. Full CI remains required before merge or deployment.


### CI regression fixes — 2026-12-21

- [x] Correct the legacy route-group test expectation for `/api/public/seo` to match the intentional, specific `seo` route classification.
- [x] Correct Base64URL `+` and `/` character substitutions in the isolated Worker session adapter; this fixes token encoding exercised by its HMAC verification test.
- [ ] Re-run the complete CI workflow on the latest branch head and confirm all tests pass.


### Admin projects domain mapping extraction — 2026-12-21

- [x] Extract project record creation and update mapping into `server/project-domain.js` with injected sanitization, URL, ID and clock helpers.
- [x] Preserve project field limits, safe URL handling, slug normalization, status behavior and creator metadata.
- [x] Keep permission checks, required-title/slug validation, duplicate-slug checks, persistence, deletion and activity logging in `server.js`.
- [x] Add deterministic tests for create/update mapping, protected metadata and invalid dependency setup; add module syntax validation.

This is a mapping-only extraction. Project API routes and response contracts remain in `server.js`; full CI is required before merge or deployment.


### Admin blogs domain mapping extraction — 2026-12-21

- [x] Extract blog creation and update field mapping into `server/blog-domain.js` with injected content sanitization, URL, ID and clock helpers.
- [x] Preserve excerpt/content/image/category/tag/author/SEO fields, allowed status values and publication timestamp behavior.
- [x] Keep permission checks, title/slug validation, duplicate checks, persistence, deletion and activity logging in `server.js`.
- [x] Add deterministic tests for creation, content sanitization, metadata protection, tags, statuses and publication timestamps; add module syntax validation.

This is a mapping-only extraction; API routes and response contracts remain in `server.js`. The sanitizer remains the existing application helper and its security properties are not expanded by this refactor.


### Admin categories and SEO domain mapping extraction — 2026-12-21

- [x] Extract category record construction into `server/category-domain.js` while preserving existing name/slug handling and creation timestamp.
- [x] Extract SEO metadata record construction into `server/seo-domain.js` while preserving field limits, robots default, record ID/path and updater metadata.
- [x] Keep route permissions, required-field/path validation, duplicate checks, persistence and activity logging in `server.js`.
- [x] Add focused category/SEO mapping tests and module syntax checks.
- [x] Correct the blog publishing test's deterministic clock expectation after its earlier failure; application timestamp behavior is unchanged.

These are mapping-only extractions. Existing API routes and response contracts remain in `server.js`.


### Admin API access-policy consolidation — 2026-12-21

- [x] Centralize the existing `super_admin`, `sales` and `marketing` capability mapping in `server/admin-access.js`.
- [x] Preserve the existing capability matrix: sales = leads; marketing = content; super_admin = both plus super-admin-only operations.
- [x] Unknown/malformed roles fail closed and returned capability maps are immutable.
- [x] Add role-matrix and immutability regression tests; include module syntax validation.

This consolidates the existing policy without broadening permissions or changing route behavior. Route-level authorization remains enforced in `server.js` and the site-image controller; this is not a full penetration test or deployment sign-off.


### Admin session-token hardening — 2026-12-21

- [x] Reject signed session tokens with extra segments or malformed Base64URL fields.
- [x] Validate signed claims: non-empty string subject and safe-integer expiry.
- [x] Preserve HMAC-SHA256 verification, timing-safe signature comparison, and existing session TTL.
- [x] Add regression coverage for valid, tampered, malformed, expired and cookie-parser cases.
- [x] Add authentication service syntax validation to `check:server`.

Security review follow-ups remain: explicitly evaluate CSRF/origin defenses, reverse-proxy trust assumptions, upload resource limits and content-serving policy. `SameSite=Lax` is currently set on the session cookie, but this change does not claim a complete CSRF assessment. No production secrets, sessions, users or uploads were changed.


### Admin mutation origin checks — 2026-12-21

- [x] Add same-origin validation for unsafe `/api/admin/*` methods, including login/logout and content/user mutations.
- [x] Reject cross-site Fetch Metadata requests and malformed, opaque, or mismatched Origin/Referer values.
- [x] Keep safe methods and non-admin endpoints outside this check.
- [x] Preserve headerless non-browser integrations for compatibility; this is a defense-in-depth check alongside the HttpOnly, SameSite=Lax session cookie, not a complete CSRF guarantee for clients that omit browser origin metadata.
- [x] Add focused regression tests and syntax validation.


### Upload and media-serving hardening — Package #28

- [x] Extract strict media data-URL parsing into `lib/media-upload-policy.cjs`.
- [x] Enforce 5 MB image and 30 MB video limits on encoded input before decoding and again on decoded bytes.
- [x] Require canonical Base64 and verify file signatures against the declared MIME type.
- [x] Apply the explicit image/video MIME allowlist when serving both PostgreSQL and file-store media records.
- [x] Return `X-Content-Type-Options: nosniff` and a generic inline filename for served media.
- [x] Add focused upload-policy tests and syntax validation.

The existing 42 MB request-body ceiling and content-management permission check are preserved. This does not add request-rate limiting or antivirus scanning; those remain separate operational controls.


### Request-body and login-abuse review — Package #29

- [x] Replaced repeated string concatenation and repeated UTF-8 byte counting with bounded Buffer chunk accumulation.
- [x] Reject oversized declared `Content-Length` before buffering and enforce the byte ceiling while streaming.
- [x] Handle invalid limits, malformed JSON, stream errors, and aborted requests explicitly.
- [x] Preserve the existing default 8 MB API body limit and 42 MB media-upload body limit.
- [x] Confirm existing login throttles are already present: 12 attempts per IP and 8 per email/IP pair per 15-minute window, with PostgreSQL-backed counters when database storage is enabled.
- [x] Add focused request-body reader tests and syntax validation.

The existing login throttle is retained rather than duplicated. The in-memory limiter is process-local when PostgreSQL is not configured; multi-instance deployments should use shared persistent rate-limit storage. No production configuration or database was changed.


### Admin session revocation and authorization tests — Package #30

- [x] Add a session-version claim to signed admin tokens and validate it against the current user record on every authenticated request.
- [x] Invalidate existing sessions after password changes or account active/inactive transitions.
- [x] Preserve live role checks so role changes take effect on the next request.
- [x] Initialize newly created and bootstrap admin accounts with session version `0`.
- [x] Add tests for session-version claims, invalidated sessions, inactive users and role enforcement.

Existing signed tokens without the new session-version claim are rejected after this change, requiring admins to sign in again. No production users or records were changed.


### Admin dashboard and settings role isolation — Package #31

- [x] Fetch lead records for dashboard summaries only for roles with lead access.
- [x] Hide lead totals, status counts and recent enquiry data from Marketing users.
- [x] Fetch blog records for dashboard summaries only for roles with content access.
- [x] Hide blog metrics from Sales users.
- [x] Restrict system settings API and Settings navigation to Super Admin.
- [x] Add regression tests for role-scoped dashboard metrics.



### Content input validation and canonical URL integrity — Package #32

- [x] Add shared canonical slug validation for project, blog and category creation.
- [x] Reject malformed project/blog slug updates before persistence.
- [x] Validate SEO paths as safe site-relative paths; reject external URLs, traversal, encoded traversal, query strings, fragments and malformed encodings.
- [x] Add focused tests for valid and invalid slugs and SEO paths.
- [x] Add the new policy module to server syntax checks.



### Record identifier validation — Package #33

- [x] Add a shared URL-decoding and allowlist policy for record IDs.
- [x] Apply validation before lookups or writes for partner, lead, project, blog and admin-user routes.
- [x] Return a controlled 400 response for malformed encoding, path separators, traversal-like values and unsupported characters.
- [x] Preserve UUIDs and existing legacy partner IDs.
- [x] Add focused regression tests and include the helper in syntax checks.



### Atomic duplicate-slug creation — Package #34

- [x] Add a storage-level create-if-unique operation for slug-bearing content records.
- [x] Use PostgreSQL transaction-scoped advisory locks so concurrent API instances serialize the same collection/slug check and insert.
- [x] Serialize JSON fallback creates per collection to avoid same-process check-then-write races.
- [x] Route project, blog and category creation through the atomic storage operation and return a controlled 409 conflict.
- [x] Add tests for concurrent JSON creates, existing-slug conflicts and the PostgreSQL transaction/lock sequence.
- [ ] Run the complete CI workflow against the latest branch head.
- [ ] Review slug-update concurrency separately; this package hardens creation paths only.

Website enquiry submissions already have IP and email/IP rate limits. They do not yet have a stable client idempotency key. Automatic duplicate matching by email/phone was intentionally not added because it could suppress legitimate repeat enquiries. Add durable request idempotency after the frontend contract and retention policy are agreed.

This package changes application code and tests only. It does not execute production migrations, access production data, deploy, or merge the pull request.


### Concurrent content slug updates — Package #35

- [x] Add storage-level updateRecordIfUnique with the same target-slug advisory lock used by create operations.
- [x] Exclude the current record when checking uniqueness, so unchanged slugs remain valid.
- [x] Update project and blog slug edits through the atomic storage method; retain normal updates for edits that do not change the slug.
- [x] Return controlled 409 conflicts when another record owns the requested slug.
- [x] Add JSON fallback and PostgreSQL transaction-sequence regression tests.
- [x] Repair malformed literal newline escapes in the project/blog create route source introduced during the previous package.
- [ ] Run local syntax, complete test suite, TypeScript and production build; then obtain green CI on the latest PR head.

Scope note: slug uniqueness is protected for API create/update paths. Existing PostgreSQL unique indexes cover blogs and projects; categories rely on the transactional advisory-lock path because no category unique index was introduced. JSON fallback locking is process-local and assumes the single Node API process used by this deployment. Production DB, migration, deployment and merge remain untouched.


### Admin user email uniqueness and concurrent creation — Package #36

- [x] Add a storage-level createUserIfEmailUnique operation that normalizes email by trimming and lowercasing.
- [x] Serialize JSON fallback user creates with the users collection lock and reject case-insensitive duplicate email addresses.
- [x] In PostgreSQL, take a transaction-scoped advisory lock for the normalized email, check existing users and insert within one transaction.
- [x] Treat the existing PostgreSQL unique email index as a final integrity guard; translate unique violations into a duplicate result.
- [x] Route Super Admin user creation through the storage operation and return HTTP 409 for duplicate email.
- [x] Use the same safe operation when seeding ADMIN_EMAIL/ADMIN_PASSWORD; preserve any existing matching admin account without overwriting its role, password or settings.
- [x] Add tests for concurrent/case-insensitive duplicates, distinct emails, normalization and PostgreSQL lock/insert sequence.
- [ ] Run the complete test suite, syntax checks, TypeScript and Next.js production build; obtain green CI on latest PR head.

Application code and tests only. No production data changes, database migrations, deployment or PR merge were performed. JSON fallback locking remains process-local; production PostgreSQL uses transaction locks and the existing unique email index.


### Admin user update safety — Package #37

- [x] Serialize admin-user mutations through a shared users security lock.
- [x] Make PostgreSQL user creation and updates transactional; check case-insensitive email uniqueness before insert.
- [x] Prevent disabling or demoting the last active Super Admin.
- [x] Increment sessionVersion for password, role and active-state changes so existing sessions are revoked.
- [x] Keep profile-only edits from revoking sessions.
- [x] Add JSON fallback regression tests for last-admin protection, concurrent mutations and session-version behavior.
- [ ] Run the complete test suite, syntax checks, TypeScript and Next.js production build; obtain green CI on the latest PR head.

The PostgreSQL path uses a transaction-scoped advisory lock plus row locks. JSON fallback serialization is process-local and assumes a single Node API process. No production data, migration, deployment or merge was performed.


### Admin authentication input canonicalization — Package #38

- [x] Require canonical Base64URL encodings for signed session payloads and HMAC signatures; reject alternate encodings that decode to identical bytes.
- [x] Require stored scrypt hashes to use exactly the expected scheme, salt length/hex encoding and 64-byte key encoding.
- [x] Keep the existing scrypt algorithm, stored hash format, session token format, TTL and signature algorithm unchanged.
- [x] Add regression tests for non-canonical session token encodings, malformed hash fields and valid/wrong-password checks.
- [ ] Run the complete test suite, syntax checks, TypeScript and Next.js production build; obtain green CI on the latest PR head.

This is input canonicalization only. It does not rotate session secrets, rewrite existing password hashes, change login policy, or alter production users and sessions.


### Admin user-creation authorization audit — Package #39

- [x] Route local bootstrap Super Admin creation through the same atomic, case-insensitive createUserIfEmailUnique storage operation as normal admin-user creation.
- [x] Preserve existing bootstrap accounts without overwriting their role, password, active state or profile.
- [x] Reject unsupported explicit roles on the admin user-create endpoint instead of silently coercing them to the Sales role; retain Sales only when the role field is omitted.
- [x] Confirm admin user list responses use safeUser and do not return password hashes; user administration remains Super Admin-only.
- [x] Confirm content, leads, settings, activity, uploads and site-image handlers enforce their role capabilities after authentication.
- [ ] Run the full test suite, syntax checks, TypeScript, Next.js build and CI on the latest PR head.

Audit finding: the local JSON bootstrap path used a read-then-write sequence with putRecord despite the shared atomic user-creation helper already being available. It now uses the helper, closing that bypass. No production user, database, deployment or merge was changed.


### Admin authentication and site-image authorization regression tests — Package #40

- [x] Restore canonical Base64URL validation for signed session payloads and HMAC signatures in the checked-in auth service; the existing regression test was present but the implementation had drifted.
- [x] Enforce the expected scrypt hash structure, salt encoding and 64-byte key encoding before timing-safe comparison.
- [x] Extend requireUser tests for missing accounts, current-role enforcement and invalid stored session-version values.
- [x] Add isolated site-image controller tests proving non-content users are denied before storage access, content users can read, unsupported methods are rejected, external media URLs are rejected, and approved upload references are persisted with activity logging.
- [x] Add the new test file to server syntax validation.
- [ ] Run Node test suite, syntax checks, TypeScript, production build and CI on the latest PR head.

Audit note: the canonical-encoding test existed while the checked-in authentication implementation did not enforce canonical encodings. This package reconciles the implementation with the test contract. No production accounts, sessions, media, database, deployment or merge were changed.


### Admin HTTP security integration tests — Package #41

- [x] Extract the production admin request boundary into `server/admin-request-guard.js` and wire the API dispatcher through it for cross-origin mutation checks and authenticated admin requests.
- [x] Add HTTP-level regression tests using Node's real HTTP server and the production auth service, CSRF validator, request guard and role capability map.
- [x] Verify unauthenticated requests return 401 and cross-origin mutations return 403 before route access.
- [x] Verify the Super Admin, Sales, Marketing and unknown-role permission matrix against lead and settings route gates.
- [x] Verify stale/inactive session rejection through the shared request guard.
- [x] Add syntax checks for the new guard and integration test.
- [ ] Execute Node tests, server syntax checks, TypeScript, production build and latest-head CI; resolve any failures before merge.

Test scope note: the HTTP harness exercises the same extracted request guard and authorization policy used by the production dispatcher, with representative lead/settings route gates. It does not launch the full production server or connect to a production database. No production data, credentials, deployment or merge were changed.


### Public API response data-minimization audit — Package #42

- [x] Audited public project, blog-list and blog-detail response shapes.
- [x] Replaced project blacklist projection (which removed only `internalNotes`) with an explicit public-field allowlist.
- [x] Replaced blog-list content omission with an explicit allowlist and a nested allowlist for public SEO metadata.
- [x] Replaced blog-detail object spread with a public-field allowlist; article HTML continues through the existing sanitizer.
- [x] Added regression tests proving private/unrecognized properties such as password hashes, internal notes, session metadata and arbitrary SEO keys are not serialized in public responses.
- [x] Added syntax checks for the response projection helper and tests.
- [ ] Run Node tests, server syntax checks, TypeScript, Next.js build and latest-head CI before treating the package as verified.

Audit finding: public project responses previously removed only `internalNotes`, while blog detail responses spread the entire stored record. This made future or legacy internal fields eligible for accidental public disclosure. Public responses now use explicit allowlists. Admin content endpoints retain their existing role-gated records. No production data, credentials, deployment or merge was changed.


### Admin and enquiry request validation — Package #43

- [x] Require JSON object bodies for write/login/enquiry endpoints; reject null, arrays and primitive JSON with a controlled HTTP 400.
- [x] Validate public and manual enquiry field types, list entries, consent values and custom formFields shape while preserving the existing QuickContactForm contract.
- [x] Validate lead updates and permitted status values before normalizing or persisting them.
- [x] Validate project and blog create/update fields, types and limits; bind supplied record IDs to the URL ID on edits.
- [x] Restrict nested blog SEO metadata to the supported title, description, keywords, canonical, robots and Open Graph fields.
- [x] Validate category, page SEO, canonical URL, robots directive and Open Graph image inputs.
- [x] Validate admin user creation/update fields, role values, password type/length and active-state booleans.
- [x] Validate partner schedules/priorities, site-image upload references and media upload payload types.
- [x] Return controlled 400/413 responses for malformed, non-object and oversized request bodies rather than turning client input errors into HTTP 500.
- [ ] Run the complete Node test suite, server syntax checks, TypeScript and production build; verify GitHub Actions on the latest PR head.

No production records, credentials, database schema, Cloudflare resources, deployment or PR merge were changed. Validation is aligned with the current admin forms; new form fields must be added to the corresponding allowlists and tests.


### Request-body boundary integration tests — Package #44

- [x] Extract JSON-object enforcement and HTTP error mapping into lib/json-object-body-reader.cjs; retain the existing bounded streaming JSON parser.
- [x] Keep the production API dispatcher and site-image controller on the shared JSON-object reader.
- [x] Add local HTTP-server regression tests for valid JSON objects, null/array/primitive rejection, malformed JSON and oversized request bodies.
- [x] Verify client input errors map to HTTP 400/413 while unexpected errors remain eligible for the generic 500 response.
- [x] Add helper and test syntax checks to check:server.
- [ ] Run the full Node suite, server syntax checks, TypeScript, production build and GitHub Actions on the latest branch head.

These tests use only an ephemeral loopback HTTP server and synthetic payloads. They do not contact production APIs, create leads, modify database records, deploy, or merge the PR.


### Public and admin content API HTTP integration — Package #45

- [x] Extract the production project, blog, category and SEO endpoint handlers into server/content-api.js; the existing API dispatcher calls this exact controller for public and authenticated admin routes.
- [x] Preserve current endpoints, methods, role checks, body validation, slug conflict behavior, activity audit logging and field mapping.
- [x] Add local HTTP tests using the real session signer/verifier, admin request guard, role capability map, request-body parser, content controller and data-projection helpers.
- [x] Verify unauthenticated and disabled-account rejection; Sales denial; Marketing and Super Admin content reads.
- [x] Exercise project create/read/update/delete, read-only metadata preservation, duplicate slug conflicts and malformed IDs.
- [x] Exercise blog create, content sanitization, public list visibility, future-scheduled suppression and public detail projection.
- [x] Exercise category uniqueness, SEO persistence, unsafe canonical URL rejection and public SEO readback.
- [x] Exercise public project publication filtering and removal of private fields.
- [ ] Run the complete Node suite, server syntax checks, TypeScript, production build and GitHub Actions on the latest branch head.

The HTTP harness uses ephemeral loopback ports, deterministic in-memory storage and synthetic users/content. It does not launch the production server, connect to production storage, send enquiries, access customer data, deploy or merge the PR.


### Legacy URL inventory and alias regression baseline — Package #46 (Issue #12 groundwork)

- [x] Add a checked-in inventory for all 37 HTML documents under public/original/, including each clean route and its legacy .html alias.
- [x] Add a typed TypeScript export at tests/e2e/urls.ts so the inventory can be consumed by the planned Playwright specs.
- [x] Add static regression checks that the inventory matches the actual source directory, .html aliases remain permanently redirected, and the intentional /news → /blog redirect remains present.
- [x] Extend the legacy navigation crawler to check same-site absolute and relative .html links against the checked-in alias inventory.
- [ ] Add @playwright/test, browser installation, a test:e2e command and a CI job running against a built Next.js + API instance.
- [ ] Add HTTP/browser link resolution for all internal anchors, desktop/mobile visual snapshots, per-route SEO snapshots and the enquiry, carousel, blog and admin functional flows from Issue #12.

The issue snapshot described 36 routes; the working branch currently contains 37 HTML files in public/original/. The inventory follows the checked-in repository contents rather than forcing the older count. This package creates the URL baseline and static checks only. It does not claim the Playwright acceptance criteria are met. The Node test suite, TypeScript check, Next.js build and CI have not been executed against this remote branch head. No production data, configuration, deployment or merge was changed.
