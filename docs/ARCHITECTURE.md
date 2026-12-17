# Clearbot Website – Architecture

## Runtime topology

- Next.js owns website routes, rendering, and public assets.
- `server.js` is the Node.js API process and accepts `/api/*` requests only.
- The Next.js rewrite/proxy forwards API requests to the Node API process.
- PostgreSQL is the preferred persistent production store; local JSON storage remains available for development.

## Backend module boundaries

| Module                    | Responsibility                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------- |
| `server.js`               | Process startup, dependency wiring, HTTP dispatch, API route orchestration and graceful shutdown    |
| `server/storage.js`       | PostgreSQL/JSON persistence adapter, record CRUD, and legacy enquiry migration                      |
| `server/auth.js`          | Password hashing, session signing/verification, cookie handling, authorization and activity logging |
| `server/email.js`         | Enquiry email formatting and SMTP delivery                                                          |
| `lib/request-guard.cjs`   | Client IP handling and rate-limit primitives                                                        |
| `lib/blog-sanitizer.cjs`  | Blog HTML sanitization                                                                              |
| `lib/media-signature.cjs` | Uploaded media signature validation                                                                 |

## Invariants to preserve during future refactoring

1. Do not change existing `/api/*` paths, HTTP methods, response shapes or role checks without a separately reviewed migration.
2. Keep password hashes and session signing secrets out of logs and API responses.
3. Keep admin media and uploaded files behind authenticated API routes.
4. Do not serve repository-root files from the API process. Next.js owns public website assets.
5. Preserve JSON-to-PostgreSQL migration behavior until a dedicated data migration is designed and tested.
6. Do not remove legacy HTML or assets until route and image-manager regression tests cover every affected URL.

## Frontend component boundaries

`app/admin/page.tsx` remains the admin feature coordinator. Shared presentation primitives are extracted to `app/admin/components/AdminPrimitives.tsx`. The next frontend step is to move each feature (leads, projects, blogs, images, partners, SEO, users and settings) into independently testable components/hooks while keeping the existing API contract.

## Phase 3 frontend and API migration groundwork

- `app/admin/components/AdminShell.tsx` owns the authenticated admin navigation frame and top bar. Feature content and permissions remain in the admin page until individual feature panels are extracted.
- `app/admin/lib/admin-api.ts` centralizes same-origin JSON requests and consistent error handling.
- `server/routes/route-groups.js` defines stable API domain names used for migration diagnostics. Existing endpoint behavior and URL contracts remain in `server.js`; moving handlers into independent controllers is a subsequent compatibility-sensitive step.
- Route-group tests cover public, admin, dynamic-ID, and unmatched paths.

## Phase 5 – Site image controller and admin domain models

- Public and admin site-image endpoints are now handled by `server/routes/site-images.js` through an injected controller. The controller preserves manifest lookup, role checks, upload-path validation, override persistence, reset behavior, and audit logging.
- `app/admin/models.ts` owns shared admin domain types, lead status labels, SEO page options, and default lead/blog factories. `app/admin/page.tsx` imports these definitions rather than redeclaring them inline.
- Controller tests exercise public response shaping, content-role authorization, unknown-slot handling, unsafe URL rejection, successful override persistence, and reset/audit behavior.

The Admin screen is still a single page composition for most feature panels. Leads, Projects, Blogs, SEO, and Image Manager UI extraction remains a follow-on task; no claim is made that those panels are already separate feature pages.

## Phase 6 – Admin domain boundaries

- Split admin domain contracts into `app/admin/features/{leads,blogs,projects,seo,media,team}`. Each domain owns its types and domain constants/default factories.
- `app/admin/models.ts` remains as a backwards-compatible barrel so existing imports in any downstream tooling do not break.
- Moved admin display/formatting and image-slot guidance helpers to `app/admin/lib/formatters.ts`; these helpers are presentation utilities and do not make API calls or mutate state.
- `app/admin/page.tsx` now imports each domain from its owning feature boundary. The page still coordinates the feature state and renders the panels; full panel extraction is not yet claimed.

## Phase 7 – Admin settings section

- `app/admin/components/sections/SettingsSection.tsx` owns the settings overview UI for email notification configuration, storage provider status, and role explanations.
- `app/admin/page.tsx` retains page orchestration and passes the settings snapshot into the section component.
- The section is presentational: it does not perform API calls or mutate settings, preserving the existing read-only behavior and permission model.

## Phase 8 – SEO section extraction

- `app/admin/components/sections/SeoSection.tsx` owns the page SEO editor, search-result preview, and metadata checklist.
- The section receives the selected page, controlled form state, save handler, and busy state from `app/admin/page.tsx`; API access and permission checks remain in the page coordinator.
- The supported page list remains owned by `app/admin/features/seo/types.ts` and is consumed by the extracted section.
- Existing `/api/admin/seo` request method, payload shape, and marketing/super-admin visibility condition are unchanged.

## Phase 9 – Leads section extraction

- `app/admin/components/sections/LeadsSection.tsx` owns the Leads UI presentation: search/status controls, enquiry table, lead detail drawer, activity notes, follow-up fields, and manual-enquiry modal.
- `app/admin/page.tsx` remains the feature coordinator and owns session/role checks, data fetching, filtering state, CSV export, API mutations, and success/error notices. The component receives state and callbacks as explicit props.
- Sales and Super Admin visibility remains enforced by the page-level `canLeads` condition. The component does not introduce independent authorization or API access.

## Phase 10 – Projects section extraction

- `app/admin/components/sections/ProjectsSection.tsx` owns the Project Manager presentation: toolbar, controlled create/edit form, project table, status labels, action controls, and empty state.
- `app/admin/page.tsx` remains responsible for role gating, project state, slug generation, API requests, confirmation prompts, and notices. The section receives typed state and callbacks and does not call the API directly.
- Existing project endpoint paths, HTTP methods, payload shape, publication status semantics, and content-role authorization remain unchanged.

## Admin page extraction status

Extracted feature sections: Leads & Enquiries, Projects, SEO, and Settings. Blog Manager, Website Image Manager, Clients & Partners, and User Access are still rendered inline by `app/admin/page.tsx`; their data fetching, mutation handlers, and permission gates remain centralized there. Do not treat the Admin page decomposition as complete until those four panels are extracted and regression-tested.

## Tooling and conventions

### Quality gates

| Command                                   | Purpose                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run lint`                            | ESLint flat config (`eslint-config-next` + `typescript-eslint` `recommendedTypeChecked`) |
| `npm run format` / `npm run format:check` | Prettier write / verify                                                                  |
| `npm run typecheck`                       | `tsc --noEmit` against `tsconfig.json`                                                   |
| `npm run check:server`                    | `node --check` on every CommonJS backend module                                          |
| `npm test`                                | `node --test` unit and security tests                                                    |
| `npm run build`                           | Next.js production build                                                                 |

`eslint.config.mjs` rules to know when adding files:

- `**/*.ts` and `**/*.tsx` are linted with type-aware rules. Untyped data
  crossing the network or file-system boundary must be narrowed, not asserted —
  use the helpers in `lib/json-guards.cjs` and the contracts in
  `lib/public-api.ts` rather than `any` or `as SomeType`.
- `**/*.js` and `**/*.cjs` are commonjs/node and are not part of the TypeScript
  project, so they get syntax rules only.
- Generated output, `public/`, `assets/`, `data/` and `database/` are ignored.
- `@next/next/no-img-element` is off: the legacy HTML pages and the admin media
  manager intentionally render plain `<img>` elements.

Formatting is owned by Prettier (`.prettierrc.json`, print width 100). Legacy
static HTML, the duplicated `assets/` copy, generated data files and
`package-lock.json` are excluded through `.prettierignore`. Run
`git config blame.ignoreRevsFile .git-blame-ignore-revs` once per clone so
`git blame` skips the initial formatting commit.

`tsconfig.json` targets `ES2022`, keeps `strict`, and enables
`noUncheckedIndexedAccess`.

### CI gates

`.github/workflows/ci.yml` currently runs `check:server`, `tsc --noEmit`,
`npm test`, `audit:prod` and `npm run build`. Two steps are still required to
make CI fail on style regressions:

```yaml
- name: Lint
  run: npm run lint
- name: Check formatting
  run: npm run format:check
```

They are not in the workflow yet. Until they are added, run `npm run lint` and
`npm run format:check` locally before opening a pull request — both pass on this
branch.

### API payload boundaries

The Node API is hand-written and returns plain JSON. TypeScript treats
`Response.json()` as `any`, so each consumer narrows the payload where it
crosses the boundary:

- `lib/json-guards.cjs` (with `lib/json-guards.d.cts`) provides `asRecord`,
  `asString`, `asArray`, `childString` and friends for untrusted JSON.
- `lib/public-api.ts` describes the `/api/public/*` and `/api/enquiries` payload
  shapes. `app/[[...slug]]/page.tsx`, `app/assessment/layout.tsx`,
  `app/sitemap.ts` and `components/LegacyDocument.tsx` read responses through
  these.
- `lib/seo-fields.cjs` (with `lib/seo-fields.d.cts`) reads the `{ seo: {...} }`
  block from `GET /api/public/seo`, returning only string values.
- Admin payload shapes live with their feature: `app/admin/features/*/types.ts`
  (for example `LeadPatch` mirrors `normalizeLeadUpdate()` in `server.js`, and
  `DashboardSnapshot` / `AdminSettingsSnapshot` live in
  `app/admin/features/dashboard/types.ts`).
- `lib/form-values.cjs` reads `FormData` fields without stringifying a `File`;
  `app/admin/lib/read-file.ts` reads a `File` data URL without coercing an
  `ArrayBuffer`.

### Target folder structure

The agreed layout for all subsequent refactoring work is:

```
src/
  app/(marketing)/…        public site routes
  app/admin/…              admin UI routes
  app/api/…                route handlers (thin, call services)
  components/ui/           design-system primitives
  components/marketing/    site sections (Hero, ProjectCard, …)
  content/                 typed static content (see content-model issue)
  lib/server/              server-only: db, services, auth, email, storage
  lib/shared/              isomorphic utils, zod schemas, types
db/schema.ts, migrations/  (see D1 issues)
```

Mapping from the current tree:

| Current                                                                                             | Target                                                     |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `app/[[...slug]]/`, `app/assessment/`, `app/robots.ts`, `app/sitemap.ts`                            | `src/app/(marketing)/…`                                    |
| `app/admin/**`                                                                                      | `src/app/admin/…`                                          |
| `server.js`, `server/**`                                                                            | `src/lib/server/**` plus thin handlers in `src/app/api/**` |
| `lib/*.cjs`, `lib/public-api.ts`                                                                    | `src/lib/shared/**`                                        |
| `components/LegacyDocument.tsx`, `components/PremiumEffects.tsx`, `components/QuickContactForm.tsx` | `src/components/marketing/**`                              |
| `app/admin/components/AdminPrimitives.tsx`                                                          | `src/components/ui/**`                                     |
| `database/admin-schema.sql`                                                                         | `db/schema.ts` + `migrations/`                             |
| `data/site-image-manifest.json`                                                                     | `src/content/**`                                           |

Naming conventions:

- Route files stay lowercase App Router conventions (`page.tsx`, `layout.tsx`,
  `route.ts`). Components are `PascalCase.tsx` named after the thing they render.
- Domain contracts live in a `types.ts` inside their own feature folder; do not
  redeclare a shape in a second module.
- Server-only modules (database, mail, storage, auth) must import
  `server-only` once they move into `src/lib/server/**`, so a client component
  cannot pull them into the browser bundle by accident.
- Isomorphic helpers shared by server and browser code belong in
  `src/lib/shared/**` and must not touch `node:*` modules.

The migration into `src/` has not started. This section records the agreed
destination so parallel refactor work converges on it; it is not a description
of the current tree.
