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
