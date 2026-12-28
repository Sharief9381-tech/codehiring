# Testing & Verification Report

## Root Cause of Previous GitHub Actions Failure (`9d5e946`)
- In commit `9d5e946`, we committed `tests/*.test.mjs` using a non-recursive glob, which **omitted `tests/helpers/test-harness.mjs`**.
- Locally, `tests/helpers/test-harness.mjs` existed on disk so all `137/137` tests passed.
- On GitHub Actions CI (clean checkout of `9d5e946` + `npm ci`), `tests/integration-flows.test.mjs` threw `ERR_MODULE_NOT_FOUND` for `./helpers/test-harness.mjs`, causing `npm test` to exit with code **1** (`128 passed, 1 failed` suite file) and halting the workflow before `next build` ran.
- **Note on CI log access:** Authenticated GitHub Actions log retrieval (`gh` CLI) is unavailable in this environment; the failure was reproduced verbatim on a clean detached worktree of `9d5e946` with the exact CI environment variables.
- **Fix:** Commit `tests/helpers/test-harness.mjs`, `tests/e2e/journeys.spec.mjs`, `playwright.config.mjs`, `tests/README.md`, and `tests/.env.test.example` alongside all `16` test files, and run a clean checkout verification matching CI before pushing.

## Verification Results (Local Execution — Measured)
| Check | Command / Evidence | Total | Passed | Failed | Skipped | Status |
| --- | --- | --- | --- | --- | --- | --- |
| **ESLint (`eslint.config.mjs`)** | `npm run lint` (`eslint .`) | 610 files | 0 errors (1722 warnings) | 0 | 0 | **PASS** |
| **TypeScript Validation** | `npm run typecheck` (`tsc --noEmit`) | Whole repo | EXIT 0 | 0 | 0 | **PASS** |
| **Unit & Security Regression Suite** | `npm test` (`tests/*.test.mjs`, 16 files / 45 suites) | 137 | 137 | 0 | 0 | **PASS** |
| **Integration Flows Suite** | `npm run test:integration` (`integration-flows.test.mjs`, 3 suites) | 9 | 9 | 0 | 0 | **PASS** |
| **API Policy Coverage** | `npm run test:coverage` (`scripts/verify-api-policy.mjs`) | 224 methods | 224 registered / 205 auth-enforced | 0 | 0 | **PASS** |
| **Production Build** | `npm run build` (`next build`) | 144 static pages | EXIT 0 | 0 | 0 | **PASS** |
| **Live Docker Sandbox Tests** | `RUN_SANDBOX_TESTS=1 ... code-executor-sandbox.live.test.mjs` | 16 | — | — | Not run locally | **CI/Executor Host Required** |
| **Playwright E2E (`tests/e2e/journeys.spec.mjs`)** | `npm run test:e2e` | 5 journeys (4 portals) | — | — | Not run locally | **Staging Test DB Required** |

## Separate Environment Status
- **Local Verification:** Passes (see table above; includes clean detached worktree check matching CI).
- **GitHub Actions Remote CI:** **Pending execution after this commit is pushed** — do **not** claim green remote CI until GitHub Actions actually completes both jobs (`Lint, Typecheck, Test, Policy Coverage & Build` and `Build code-executor Dockerfile`).
- **Vercel Deployment:** Previously succeeded on `9d5e946`; re-verification required after push.
- **Staging E2E & Load Testing:** Not yet executed against a live staging database.
- **Production Infrastructure:** External setup required — see [OWNER-SETUP-GUIDE.md](./OWNER-SETUP-GUIDE.md).
