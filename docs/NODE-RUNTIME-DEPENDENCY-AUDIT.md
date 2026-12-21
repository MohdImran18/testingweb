# Node.js Runtime and Dependency Audit

**Audit date:** 2026-12-21  
**Branch:** `chore/clearbot-modernization-backlog`  
**Scope:** Runtime declarations, lockfile alignment, CI Node version, and open Dependabot pull requests. This is a repository-source audit, not a production-host audit.

## Executive summary

The package manifest and lockfile are internally aligned at the root dependency declaration level. The project currently pins Node.js to `26.14.0` in `.node-version`, while CI requests the moving major `26` and `package.json` permits `>=20.9.0`. This is a reproducibility mismatch: local/deployment environments can run a different Node major than CI.

The current lockfile resolves these notable versions:

| Package | Manifest range | Lockfile version |
|---|---:|---:|
| Node.js | `>=20.9.0` | `.node-version: 26.14.0` |
| Next.js | `^16.0.1` | `16.4.5` |
| React / React DOM | `^19.2.0` | `19.3.1` |
| Framer Motion | `^12.23.24` | `12.43.0` |
| concurrently | `^9.2.1` | `9.2.5` |
| TypeScript | `^5.9.3` | `5.9.3` |
| @types/react | `^19.2.2` | `19.3.0` |
| Nodemailer | `10.6.3` | `10.6.3` |
| pg | `^8.16.3` | `8.23.1` |

## Runtime alignment finding

- `.node-version` currently contains `26.14.0`.
- GitHub Actions uses `actions/setup-node@v4` with `node-version: 26`.
- `package.json` declares `engines.node: >=20.9.0`.

**Recommendation:** use the exact Node 26.14.0 pin consistently in CI and deployment documentation/configuration, and narrow `engines.node` to the supported Node 26 line once the hosting target is confirmed. Do not change the engine range until the production/preview host is known to support that runtime. There is no `.nvmrc`, Dockerfile or Render manifest at the audited branch root.

## Open Dependabot PR review

All seven listed Dependabot PRs had a completed successful GitHub Actions run on their PR head at audit time. A passing CI run is useful evidence, but it is not a substitute for reviewing major-version behavior, mergeability, or browser/runtime compatibility.

| PR | Proposed change | CI | Mergeability at audit | Recommendation |
|---|---|---|---|---|
| [#13](https://github.com/MohdImran18/testingweb/pull/13) | `actions/setup-node` 4 → 7 | Passed | Mergeable | Review action v7 release/runtime requirements; candidate for a separate workflow-only update. |
| [#2](https://github.com/MohdImran18/testingweb/pull/2) | `actions/checkout` 4 → 7 | Passed | Not mergeable | Rebase/recreate first; review major action changes before adoption. |
| [#3](https://github.com/MohdImran18/testingweb/pull/3) | Next.js range to `^16.5.0` | Passed | Not mergeable | Candidate after rebase; validate preview routes, rendering, image optimization and server startup. |
| [#4](https://github.com/MohdImran18/testingweb/pull/4) | `@types/react` to `^19.3.3` | Passed | Not mergeable | Low-risk type-definition update in principle; rebase and rerun full CI. |
| [#5](https://github.com/MohdImran18/testingweb/pull/5) | concurrently 9 → 10 | Passed | Not mergeable | Major version; review CLI/process behavior and start/stop scripts before adoption. |
| [#6](https://github.com/MohdImran18/testingweb/pull/6) | TypeScript 5 → 7 | Passed | Not mergeable | Major compiler/toolchain change; defer until a dedicated compatibility branch validates compiler behavior. |
| [#7](https://github.com/MohdImran18/testingweb/pull/7) | Framer Motion 12 → 14 | Passed | Not mergeable | Major animation-library change; defer pending component/API and visual regression testing. |

## Recommended order

1. Align CI with the existing exact Node pin, after confirming the deployment runtime.
2. Rebase/recreate and review the workflow-only action updates (#13, then #2) independently.
3. Rebase #4 and #3 separately; run the full CI and validate a preview deployment before adopting either.
4. Treat #5, #6 and #7 as major upgrades requiring focused compatibility work and browser/visual tests.
5. Keep dependency changes isolated; do not combine unrelated major upgrades.

## Scope limitations

- No Dependabot PR was merged.
- No package manifest or lockfile dependency versions were changed by this audit.
- No production host runtime was inspected; the deployment environment must be confirmed.
- CI success reflects the existing workflow checks (syntax, TypeScript, Node tests, production dependency audit and Next.js build). It does not establish browser E2E or visual parity.
