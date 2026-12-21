# Cloudflare Workers deployment readiness decision

**Date:** 2026-12-21  
**Decision:** Keep the current Node.js + Next.js + PostgreSQL runtime unchanged while D1 is introduced as an isolated migration target. Do not deploy this application as a Worker using the D1-only Wrangler configuration.

## Why a direct Workers deployment is not ready

The current application has two processes:

1. Next.js serves the website on port 3001.
2. A custom Node.js HTTP API server (`server.js`) listens on port 3000; Next.js rewrites `/api/*` to that local process.

The API process directly uses Node.js built-ins and host services:
- `node:http`, `node:fs`, `node:path`, `node:crypto`, `node:util`
- PostgreSQL's `pg.Pool` and SQL with PostgreSQL-specific features (including `ON CONFLICT ... RETURNING` and `GREATEST`)
- local JSON-file fallback and filesystem-backed media paths
- Nodemailer SMTP transport

A D1 binding does not make a Node.js process's PostgreSQL pool or filesystem calls transparently work on Workers. The current `next.config.ts` rewrite also targets `127.0.0.1:3000`, which is a two-process deployment assumption and is not a valid cross-isolate production API architecture.

## Safe staged architecture

### Stage A — local D1 migration tooling (current package)

- Root `wrangler.toml` declares only a D1 binding and migration directory.
- `database_id` is a local placeholder UUID.
- Run D1 migrations with Wrangler's `--local` flag only.
- No Worker entrypoint, deployment target, production D1 ID or secret is configured.
- Node SQLite tests execute the baseline SQL in-memory as a fast CI schema check.

### Stage B — compatibility and data migration tooling

Before a preview data import:
1. Finalize exact source collection names and typed field mapping from the PostgreSQL store.
2. Implement a read-only PostgreSQL exporter and D1 importer with deterministic ID preservation.
3. Preserve scrypt password hashes byte-for-byte and test login compatibility.
4. Verify row counts, unique email/slug constraints, JSON round trips, media metadata and R2 checksums.
5. Run a dry-run report first; require explicit approval before importing any non-local data.

### Stage C — Worker API extraction

- Extract API handlers from `server.js` into request/response-independent domain services.
- Define storage interfaces and implement separate PostgreSQL and D1 adapters; do not translate SQL mechanically.
- Replace local filesystem persistence with R2/object storage for uploaded media and durable storage for generated data.
- Replace SMTP transport with a Worker-compatible email delivery integration or a dedicated Node mail service.
- Rework rate limiting for Workers concurrency and D1 transaction limits.
- Preserve endpoint paths, payloads, authorization, cookie/session semantics, CSRF protections and response contracts.
- Add isolated preview E2E tests for admin login, roles, enquiries, media uploads and all CRUD flows.

### Stage D — Next.js hosting decision

Choose and validate one supported topology:
- Keep Next.js and the API on a Node-compatible host, using Cloudflare for DNS/CDN/WAF and optionally D1 only for a separately scoped feature; or
- Adopt a supported Next.js-to-Workers adapter and move API behavior to Worker-compatible handlers, with no dependency on the current local API process.

Do not select the second topology until build output, Node compatibility, streaming, image handling, dynamic routes, environment bindings and the complete admin API have been validated in a preview.

## Current package #14 deliverables

- `wrangler.toml`: local D1 migration tooling binding only.
- `database/d1/README.md`: local migration commands and runtime boundary.
- `tests/d1-schema.test.cjs`: executes baseline SQL in in-memory SQLite, checks all 12 tables/indexes, JSON round-trip and case-insensitive admin-email uniqueness.

## Explicit non-actions

- No `wrangler deploy` or remote D1 command.
- No production Cloudflare database, Worker, R2 bucket or secret created.
- No change to `server.js`, PostgreSQL adapter, production environment variables or database schema.
- No production data export/import or cutover.
