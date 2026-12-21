# Cloudflare D1 schema design

**Work package:** #13  
**Status:** Initial schema and migration blueprint committed; local D1 execution and Drizzle integration remain pending.  
**Source reviewed:** `server/storage.js`, `server/auth.js`, `server.js`, `database/admin-schema.sql`, admin domain type barrels.

## Current source-of-truth (do not modify during this package)

The current app persists admin records in PostgreSQL `admin_records` as JSONB, media binaries in PostgreSQL `admin_media`, and request throttling in `request_rate_limits`. Local development also has JSON-file fallback storage (`data/admin-store.json` and `data/enquiries.json`). PostgreSQL startup imports records from these local JSON files when present.

Current collections visible in the storage adapter include:
- `users`
- `leads`
- `blogs`
- `projects`
- `categories`
- `seo`
- `activity`
- `siteImages`
- `media`

Other API areas include client partners. The D1 schema provides a typed table for that domain and a generic compatibility table for collections not yet mapped.

## Design decisions

1. **SQLite-native schema:** D1 migrations use SQLite SQL, not PostgreSQL syntax. No JSONB, BYTEA, TIMESTAMPTZ, or PostgreSQL-specific operators are used.
2. **Typed domain tables:** users, leads, blogs, projects, categories, SEO pages, partners, site-image slots and audit activity get dedicated tables and indexes for common filters.
3. **Compatibility envelope:** each domain row retains a validated `data_json` object to preserve fields not yet promoted to first-class columns. The migration layer must write both indexed columns and the complete original record.
4. **Stable IDs:** preserve existing string IDs exactly. Do not regenerate IDs during import.
5. **Authentication continuity:** preserve the existing scrypt password hash string exactly; never reset or re-hash existing passwords as part of data migration. Email uniqueness is case-insensitive.
6. **Media separation:** D1 stores media metadata and an R2 `storage_key`, never image/video binary payloads. Existing media IDs and public URL contracts must be preserved by the R2 migration.
7. **Rate limiting:** retain a D1 table for fixed-window counters. Confirm concurrency behavior and cleanup strategy under Workers before replacing PostgreSQL rate limiting.
8. **Audit history:** activity rows intentionally do not use a cascading foreign key to admin users; historical activity must survive user deletion.
9. **Unknown collections:** use `legacy_records` as a temporary compatibility bucket until a domain-specific mapping is implemented and verified.

## Files

- `database/d1/migrations/0001_initial.sql`: baseline D1 schema.
- `database/d1/README.md`: local migration workflow and safety notes.

## Local workflow (after Wrangler configuration is added in package #14)

The repo does not yet contain Wrangler configuration or a D1 database binding. Once package #14 adds a named local/preview/production binding, apply the migration to local D1 only:

```bash
npx wrangler d1 migrations apply clearbot-db --local
npx wrangler d1 execute clearbot-db --local --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```

Do not run commands with `--remote` until a separate production migration approval and rollback plan exists. Do not create or bind a production database in this package.

## Data mapping contract

| PostgreSQL source | D1 target | Notes |
|---|---|---|
| `admin_records`, collection `users` | `admin_users` | Preserve ID, email, role, active flag, scrypt hash and full JSON record. |
| `admin_records`, `leads` | `leads` | Promote name/email/phone/company/status/source/assignment/follow-up; preserve all form fields, consent and notes in JSON. |
| `admin_records`, `blogs` | `blogs` | Preserve slug, publication state, content, SEO and all editor fields. |
| `admin_records`, `projects` | `projects` | Preserve slug, content, project media and all editor fields. |
| `admin_records`, `categories` | `categories` | Preserve current category shape in JSON. |
| `admin_records`, `seo` | `seo_pages` | Project only when the source record contains the exact `pagePath` key; otherwise retain in `legacy_records`. |
| `admin_records`, `activity` | `admin_activity` | Preserve event IDs and event metadata; no cascading user FK. |
| `admin_records`, `siteImages` | `site_images` | Project only when the source record contains the exact `slotKey` key; otherwise retain in `legacy_records`. |
| `admin_records`, partner collection | `client_partners` | Not projected: current storage adapter does not confirm a partner collection name or field mapping. Preserve in `legacy_records` until verified. |
| `admin_media` | `media_assets` + R2 object | Stream bytes to R2; store object key and retain media ID. Never place binary data in D1. |
| `request_rate_limits` | `request_rate_limits` | Preserve counters only if the cutover strategy requires them; otherwise start clean after coordinated cutover. |
| Any unmapped collection | `legacy_records` | Temporary lossless compatibility path. |

## Required migration validation before any cutover

- Source and target row counts by collection match exactly.
- Duplicate/case-insensitive admin emails and duplicate slugs are resolved before insert; do not silently drop records.
- Every imported record's JSON envelope round-trips without field loss.
- All existing admin IDs, roles, active flags and password hashes are byte-for-byte preserved.
- Lead counts, statuses, assignments, follow-up dates and enquiry form fields match.
- Blog/project slugs, publication status and SEO metadata match.
- Media object count, byte sizes, MIME types, checksums, IDs and public URL resolution match.
- Admin login, authorization, lead CRUD, blog/project CRUD, SEO and image management pass in an isolated preview.
- A rollback path to the untouched PostgreSQL source is rehearsed.

## Not done in this package

- No production or remote D1 database created or modified.
- No PostgreSQL schema, records, JSON fallback files or media modified/deleted.
- No migration of live data performed.
- No Workers runtime or API/storage adapter changes.
- Drizzle is not installed yet; decide whether to add Drizzle in package #14 alongside Wrangler or keep migrations as SQL-first. Avoid duplicate schema sources.


## Typed projection implementation status — 2026-12-21

The staging SQL generator now preserves every source row in `legacy_records` and additionally projects recognized records into `admin_users`, `leads`, `blogs`, `projects`, `categories`, `seo_pages`, `site_images` and `admin_activity`. Each typed row retains its complete source JSON in `data_json`. Missing SEO/site-image key fields do not cause guessed mappings; those records remain in the compatibility table.

Synthetic end-to-end tests execute the generated SQL in SQLite, check counts in all eight typed tables, and verify a fixture scrypt hash with the existing `server/auth.js` password verifier. This is not an application D1 repository or a real user login test. The client-partner source collection remains unconfirmed and is intentionally not projected.
