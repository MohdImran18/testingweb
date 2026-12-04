# Production hardening notes

## Required production environment

The API now refuses to start in `NODE_ENV=production` unless:

- `SESSION_SECRET` is set to at least 32 characters (use a random value, not a phrase).
- `DATABASE_URL` is configured, unless `ALLOW_JSON_STORE_IN_PRODUCTION=true` is deliberately enabled for a temporary migration only.

For PostgreSQL, certificate verification is enabled by default. Keep `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. If your database provider supplies a custom CA, set `DATABASE_SSL_CA` to its PEM certificate. Set `DATABASE_SSL=false` only when your provider explicitly requires an unencrypted connection.

Do not copy production credentials into `.env.example`, README files, source code, or Git commits.

## Security headers

The Next.js application and API now set `nosniff`, same-origin framing protection, a strict referrer policy, a restrictive permissions policy, and HSTS in production. A strict Content Security Policy has intentionally not been enabled yet because the preserved legacy HTML pages use inline scripts/styles and third-party media. Add CSP only after an inventory and nonce/hash migration; a rushed CSP can silently break the existing site.

## Image manager performance

The site-image manifest has been flattened to one array of slot objects. Embedded base64 default images were extracted to `public/original/assets/managed-defaults/`. The public image endpoint returns only image slot IDs and active overrides, not the manifest's image source data. Admin still receives the default source paths needed for previews.

## Automated build gate

`.github/workflows/ci.yml` runs dependency installation, Node syntax checks, and a production Next.js build for pushes and pull requests targeting `main`.

## Remaining work before a 10/10 claim

This patch is a hardening baseline, not a certification. Still required: shared/distributed rate limiting and bot protection for public forms; full CSRF/CORS review; authorization tests for every admin role and endpoint; unit/integration/E2E tests; database migrations and query pagination; object storage for uploaded media; CSP migration; dependency/security scans; monitoring/alerting; staging deployment and rollback drills; production load and penetration tests; repository branch protection and required reviews.
