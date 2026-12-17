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
