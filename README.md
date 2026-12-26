# CodeHiring — Campus Placement Preparation Platform

AI-powered placement preparation platform unifying coding performance, company assessments, college placement analytics, and recruiter hiring workflows.

---

## Tech Stack
| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) + React 19 + TypeScript (strict) |
| UI | Tailwind CSS v4 + shadcn/ui + Radix UI |
| Database | MongoDB Atlas / MongoDB 7 |
| Auth | bcrypt (`bcryptjs`) with transparent legacy SHA-256 upgrade, DB sessions, hashed single-use OTP/reset/verification tokens |
| AI / LLM | Groq, OpenAI, Google Gemini (with explicit timeouts & safe retries) |
| Rate Limiting | MongoDB-backed distributed rate limiter (`rate_limits` TTL collection) with `Retry-After` headers |
| Code Execution | Isolated Docker container executor (`code-executor/`, no network, non-root, read-only FS, resource caps) |
| Deployment | Vercel (Next.js app) + Docker-capable VM / Fly.io / E2B / Modal (`code-executor/`) |

---

## Project Structure
```text
Codehiring/
├── app/                   # Next.js App Router (pages, layouts, API routes, error boundaries)
├── frontend/              # UI components, hooks, styles, client analytics
├── backend/               # DB, auth, guards, HTTP utils, error monitor, AI/RAG, models, scripts
├── shared/                # Pure shared modules (types, utils, canonical score)
├── code-executor/         # Hardened Docker code-execution microservice
├── tests/                 # Unit, integration, E2E Playwright, and live sandbox attack tests
├── .github/workflows/     # GitHub Actions CI (install, typecheck, tests, build, executor image)
├── public/                # Static assets
├── instrumentation.ts     # Fail-fast production secret validation
└── middleware.ts          # Edge route-protection hints
```

---

## Local Setup
```bash
npm install
npm run setup          # creates gitignored .env.local with random secrets
# Fill in MONGODB_URI and provider keys in .env.local
node --env-file=.env.local backend/scripts/setup-indexes.mjs
npm run dev
```

Create an admin account safely (never hardcoded):
```bash
MONGODB_URI=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run create-admin
```

---

## Testing
All unit and integration tests run against a **disposable in-memory database** and fake AI/email/executor services — they never touch production or send real messages.

```bash
npm run test:all       # typecheck (tsc --noEmit) + all unit & integration tests
npm test               # unit & integration tests only
npm run build          # Next.js production build
```

Optional suites:
- **Live Docker sandbox attack tests** (disposable Docker host only):
  ```bash
  RUN_SANDBOX_TESTS=1 node --test tests/code-executor-sandbox.live.test.mjs
  ```
- **End-to-end Playwright tests** (disposable local test DB):
  ```powershell
  npm install -D @playwright/test
  npx playwright install chromium
  Copy-Item tests/.env.test.example .env.test
  npm run test:e2e
  ```

---

## Health Check & Error Monitoring
- `GET /api/health` — pings MongoDB with a 3s timeout, reports `uptimeSeconds`, `memoryMB`, and database connectivity (`200` healthy / `503` degraded).
- `backend/lib/error-monitor.ts` — structured JSON error logging with automatic PII/secret redaction and optional `ERROR_WEBHOOK_URL` hook (no paid SDK required).

---

## Backup & Restore
See [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) for daily backup targets, `mongodump`/`mongorestore` commands, and index restoration steps.

---

## Deployment Notes
1. Configure required secrets on your host (`MONGODB_URI`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `CRON_SECRET`, `EXECUTOR_URL`, `EXECUTOR_SECRET` ≥ 32 chars). Startup fails fast in production if required secrets are missing.
2. Host `code-executor/` on a Docker-capable host (standard Render Web Services without Docker-in-Docker cannot run per-submission container isolation — see `code-executor/README.md`).
3. Run `backend/scripts/setup-indexes.mjs` against each new database.
4. Optional: run `npx tsx backend/scripts/seed-question-banks.ts --dry-run` and seed MongoDB before removing static bank files.

---

## License
Private — All rights reserved.
