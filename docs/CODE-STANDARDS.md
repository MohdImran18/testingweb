# Code Standards

Status: initial conventions documented; automated lint/format enforcement is pending dependency and lockfile updates.

## Scope

These conventions apply to actively maintained TypeScript, TSX, JavaScript, JSON, CSS, and configuration files. Legacy HTML under `public/original/`, copied media/assets, generated output, backups, and minified files are preserved as source content and are not mass-formatted.

## Formatting

- UTF-8 text, LF line endings, final newline, two-space indentation.
- Use single quotes in JavaScript/TypeScript where practical and retain semicolons.
- Keep lines near 100 characters; prefer readable wrapping over dense expressions.
- Do not reformat legacy HTML or media assets as part of unrelated changes.
- `.editorconfig`, `.prettierrc.json`, and `.prettierignore` are the initial shared editor/formatter settings.

## TypeScript

- Keep `strict: true` and `noEmit: true` enabled.
- Prefer explicit types at API, database, authentication, and shared component boundaries.
- Avoid `any`; use `unknown` and narrow values at untrusted input boundaries.
- Do not weaken compiler options merely to make CI pass.
- Keep server-only modules out of client component import graphs.

## React and Next.js

- Prefer server components unless browser state, event handlers, or browser APIs require a client component.
- Keep client boundaries as small as practical.
- Preserve existing public URLs, canonical metadata, redirects, form behavior, and API response contracts.
- Use semantic HTML, accessible labels, keyboard-operable controls, and descriptive image alternatives.

## Backend and security

- Validate and normalize untrusted request data at route boundaries.
- Keep authentication, authorization, session, database, and mail operations on the server.
- Never commit secrets, tokens, production data, or real customer enquiries.
- Keep security headers and existing password/session compatibility intact unless a separately tested change is approved.

## Change hygiene

- Make focused changes and add regression tests for behavior changes.
- Do not bulk-format or delete legacy files during unrelated work.
- Run `npm ci`, `npm run check:server`, `npx tsc --noEmit`, `npm test`, `npm run audit:prod`, and `npm run build` before merge.
- Browser and form tests must use a safe preview and isolated test data/email sink.

## Automation still required

ESLint and Prettier are not currently installed in the project's development dependencies. Add them together with the matching lockfile changes, then introduce `lint`, `format:check`, and CI gates in a dedicated validated commit. This documentation/configuration-only step intentionally does not claim lint or format checks are running yet.
