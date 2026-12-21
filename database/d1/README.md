# D1 migrations

This directory contains SQLite-compatible migration files for Cloudflare D1.

## Local-only setup

The repository root `wrangler.toml` defines the `DB` D1 binding and migration directory for local migration tooling. Its `database_id` is a zero UUID placeholder and is not a production database identifier.

With Node.js 26 and npm available, run:

```bash
npx --yes wrangler@4 d1 migrations apply clearbot-db --local
npx --yes wrangler@4 d1 execute clearbot-db --local --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
```

To apply a newly added migration, add a new numbered SQL file; do not rewrite a migration already applied in a shared environment.

- Apply only to local D1 until an actual Cloudflare preview database has been provisioned and reviewed.
- Keep migration files immutable after they are applied; add a new numbered migration for later changes.
- Do not add production data, credentials, password values, or exported records to this directory.
- Do not use PostgreSQL-only SQL syntax here.
- Binary media belongs in R2; D1 stores metadata and object keys.
- Use `legacy_records` as a temporary lossless bucket while typed collection mappings are completed.

## Runtime boundary

Wrangler is configured for D1 migration tooling only. The existing website still runs as a custom Node.js API process plus Next.js and uses PostgreSQL, Node filesystem APIs and SMTP. This configuration is not a Workers deployment entrypoint and does not route application traffic to D1.
