# D1 migrations

This directory contains SQLite-compatible migration files for Cloudflare D1.

- Apply only to local D1 until the Cloudflare Worker/D1 binding is configured and tested.
- Keep migration files immutable after they are applied; add a new numbered migration for later changes.
- Do not add production data, credentials, password values, or exported records to this directory.
- Do not use PostgreSQL-only SQL syntax here.
- Binary media belongs in R2; D1 stores metadata and object keys.
- Use `legacy_records` as a temporary lossless bucket while typed collection mappings are completed.

The Wrangler database binding and `migrations_dir` are intentionally introduced in work package #14, not this schema-only package.
