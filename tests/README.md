# CodeHiring Tests

All unit and integration tests use a **disposable in-memory database** and **fake AI/email/executor services** — they never connect to production or send real messages.

## Quick Start (One Command)
```bash
npm run test:all
```
Runs `npm run typecheck` followed by all unit and integration tests (`tests/*.test.mjs`).

## Individual Suites
- **Unit & integration tests:** `npm test`
  - `code-executor.test.mjs` — executor auth, 10-language validation, isolation flags, output cap, concurrency `429`
  - `integration-flows.test.mjs` — signup, login, legacy SHA-256→bcrypt upgrade, logout, OTP, password reset, ownership, job applications, assessments, fake AI retries, fake executor
  - `login-and-access.test.mjs` — shared `401`/`403` role helper, ownership helpers, route coverage
  - `data-and-secrets.test.mjs` — hashed tokens/OTPs, expiry/single-use, PII redaction, `.gitignore`/`.env.example` hygiene
  - `security-and-permissions.test.mjs` — admin guards, secret checks, run-code redaction, pinned dependencies
  - `stability.test.mjs` — `Retry-After`, body size limits, invalid JSON, timeouts, idempotent retries
- **Live Docker sandbox attack tests** (disposable Docker host only):
  ```bash
  RUN_SANDBOX_TESTS=1 node --test tests/code-executor-sandbox.live.test.mjs
  ```
- **End-to-end browser tests** (requires `@playwright/test` and local test DB):
  ```bash
  npm install -D @playwright/test && npx playwright install chromium
  cp tests/.env.test.example .env.test
  npm run test:e2e
  ```
