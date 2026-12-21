# PostgreSQL to D1 migration preflight

## Scope

The migration planner reads the current PostgreSQL source schema used by `server/storage.js`:

- `admin_records(id, collection, data, created_at, updated_at)`
- `admin_media(id, filename, mime_type, data, created_at)`

It runs a read-only PostgreSQL transaction. It does not create or modify source tables, rows, users, media, or rate limits.

## Run a report only

Use a secure machine with Node.js 26 and the repository dependencies installed:

```bash
DATABASE_URL='postgresql://…' node scripts/d1-migration-plan.cjs --report-only
```

The report contains counts, collection names, media byte totals, and blocker/warning messages. It does not print names, email addresses, record contents, or password hashes.

## Generate a local SQL staging export

Only after reviewing the report, write the SQL to a protected local path:

```bash
DATABASE_URL='postgresql://…' node scripts/d1-migration-plan.cjs --write-sql=/secure/path/clearbot-d1-stage.sql
```

The generated SQL is sensitive: it contains admin records, email addresses and password hashes. The tool creates a new file with owner-only permissions (0600), refuses to overwrite an existing file, and never applies the SQL. Store it outside Git and the public website root.

The export preserves source primary keys and original JSON payloads in `legacy_records`. It normalizes the payload's `id` to the PostgreSQL primary key if they differ. Admin scrypt hashes are copied unchanged inside the JSON record. Unmapped collections are retained without guessing typed field mappings.

For `admin_media`, only metadata and byte sizes are exported to `media_assets`; binary data is not included. The storage key is staged as `legacy-media/<id>`. A separate verified R2 transfer and checksum process is required before media URLs can be switched.

## Blockers and warnings

Export is blocked when:
- A source row has no ID, collection, or object JSON payload.
- An admin user lacks a compatible `scrypt$` password hash or email.
- Duplicate admin emails (case-insensitive) or duplicate blog/project slugs are detected.

Warnings are reported for mismatched JSON IDs, unmapped collections and media requiring R2 transfer.

## What this does not do

- It does not connect to D1, Wrangler or Cloudflare.
- It does not execute the generated SQL.
- It does not import production data or touch the production database.
- It does not migrate binary media, rate-limit counters, or runtime configuration.
- It does not switch the application to D1. Typed-table mapping and a D1 storage adapter remain separate work packages.

Apply the SQL only to a disposable local D1 database after the schema migration has been applied and the report has no blockers. Review row counts and login compatibility before any preview import. Production migration requires a separately reviewed runbook and explicit approval.


## Verify a generated export locally (no Cloudflare connection)

After generating the SQL file, execute it against the checked-in baseline schema in an isolated in-memory SQLite database:

```bash
node scripts/verify-d1-migration.cjs /secure/path/clearbot-d1-stage.sql
```

The verifier:
- creates a temporary in-memory SQLite database;
- applies the repository's baseline D1 schema;
- executes the generated staging SQL;
- checks staged record/media counts, JSON validity, admin payload IDs, scrypt hash compatibility and duplicate admin emails;
- prints only aggregate counts and pass/fail fields.

It does not connect to PostgreSQL, D1, Wrangler or Cloudflare. The SQL export remains on disk and must be handled as sensitive data. This test validates SQLite SQL compatibility and staging integrity, but is not a substitute for applying the migrations to a real local Wrangler D1 instance or testing the production login service.


## Typed projections and lossless compatibility rows

The staging generator now writes **every** source record to `legacy_records` and additionally writes a typed projection when its source collection and required identifying fields are recognized:

| Source collection | Typed target | Required source key for projection |
|---|---|---|
| `users` | `admin_users` | email, name, role, passwordHash |
| `leads` | `leads` | Stable source ID |
| `blogs` | `blogs` | slug |
| `projects` | `projects` | slug |
| `categories` | `categories` | slug |
| `seo` | `seo_pages` | pagePath |
| `siteImages` | `site_images` | slotKey |
| `activity` | `admin_activity` | Stable source ID |

The original complete JSON object remains in `legacy_records` and in each typed row's `data_json`. The typed columns are query projections, not a replacement for the source payload. Existing IDs are retained. The admin password hash is copied unchanged to `admin_users.password_hash` and the JSON envelope.

SEO and site-image records are projected only when the exact `pagePath` / `slotKey` key exists; otherwise the record remains safely in `legacy_records`. The storage adapter confirms the collection name `siteImages`, but does not by itself prove the slot field name. Client-partner records are not imported into `client_partners`: the current storage adapter does not establish a partner collection name or field mapping. Any such records remain in `legacy_records` until separately confirmed.

The end-to-end synthetic fixture also verifies the imported scrypt hash through the existing `server/auth.js` `verifyPassword` implementation. This confirms hash-format compatibility for the fixture only; it does not test a real account or production login.
