# CodeHiring — Owner Setup & Manual Configuration Guide

This guide documents every external service and configuration step the platform owner must complete before moving CodeHiring beyond staging. **No real secret values are included here.**

---

## 1. MongoDB Atlas
- **Why required:** Authoritative database for all users, organizations, verified memberships, drives, jobs, applications, sessions, OTP hashes, audit logs, distributed rate limits, concurrency leases, and daily quotas.
- **Mandatory or Optional:** **Mandatory**
- **Where to configure:** MongoDB Atlas Console → Projects / Clusters / Database Access / Network Access; URI in Vercel Environment Variables.
- **Required env var names:**
  - `MONGODB_URI` (least-privilege runtime user: `readWrite` on app DB only)
  - `MIGRATION_MONGODB_URI` (separate elevated user used only when running `node backend/scripts/migrate-phase3-db.mjs`)
- **Free-tier options:** M0 shared cluster is suitable for **staging / development only** (no continuous PITR backup).
- **Expected operational costs:** M0 free for staging; **M10+ dedicated** (~$57+/mo, verify current Atlas pricing) recommended for live campus placements (automated backups, PITR, dedicated RAM).
- **How to confirm configuration:**
  1. Run `node backend/scripts/migrate-phase3-db.mjs` (dry-run first, then apply) against Staging.
  2. Call `GET /api/health` and confirm HTTP `200` and healthy database status.

## 2. Vercel
- **Why required:** Hosts Next.js App Router pages, serverless API routes, preview environments, and scheduled cron jobs (`vercel.json`).
- **Mandatory or Optional:** **Mandatory**
- **Where to configure:** Vercel Dashboard → Project Settings → Environment Variables, Functions, Domains, Deployment Protection, and Cron Jobs.
- **Required env var names:**
  - `MONGODB_URI`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `CRON_SECRET`
  - `ALLOWED_ORIGINS` (explicit comma-separated HTTPS origins; never `*`)
  - `DATA_ENCRYPTION_KEYS` and `DATA_ENCRYPTION_ACTIVE_KEY_ID` (keep an offline backup outside MongoDB)
  - `EXECUTOR_URL`, `EXECUTOR_SECRET` (when enabling code execution)
  - Optional: `RATE_LIMIT_*_MAX`, `DAILY_QUOTA_*`, `DISABLE_*` kill switches
- **Free-tier options:** Hobby tier exists for personal/non-commercial testing, but has strict serverless duration and commercial-use limits.
- **Expected operational costs:** **Vercel Pro** (~$20/seat/mo, verify current pricing) recommended for production to support `maxDuration` (`30s`–`60s` in `vercel.json`) and commercial institutional use.
- **How to confirm configuration:** Deploy Preview & Production, verify `GET /api/health`, verify Preview Deployment Protection blocks unauthenticated crawlers, and verify cron logs execute with `CRON_SECRET`.

## 3. Domain and DNS
- **Why required:** HTTPS custom domain for authentication cookies, CSRF origin matching (`ALLOWED_ORIGINS` / `NEXTAUTH_URL`), institutional trust, and email deliverability.
- **Mandatory or Optional:** **Mandatory** for production
- **Where to configure:** Domain registrar DNS + Vercel Domains.
- **Required env var names:** `NEXTAUTH_URL`, `ALLOWED_ORIGINS`
- **Free-tier options:** Vercel provides free managed TLS certificates and `*.vercel.app` subdomains for staging.
- **Expected operational costs:** Domain registration (~$10–$20/yr depending on TLD).
- **How to confirm configuration:** Open `https://<your-domain>/login`, verify valid TLS padlock, HSTS header (`Strict-Transport-Security`), and working login/refresh session cookies.

## 4. Transactional Email (Gmail SMTP)
- **Why required:** Sends OTP email verification codes (5-minute TTL), password reset links, and verification notifications. Implemented in `backend/lib/email.ts` via `nodemailer` (`smtp.gmail.com:465`).
- **Mandatory or Optional:** **Mandatory** (signup/OTP and password reset fail closed when email cannot send)
- **Where to configure:** Google Account (2-Step Verification + App Password) + Vercel Environment Variables.
- **Required env var names:**
  - `GMAIL_USER` (or alias `EMAIL_USER`)
  - `GMAIL_APP_PASSWORD` (or alias `EMAIL_PASS`)
  - Optional: `ADMIN_NOTIFICATION_EMAIL`
  - Kill switch: `DISABLE_OUTBOUND_EMAIL`
- **Free-tier options:** Standard Gmail SMTP has strict daily sending caps (suitable for small pilot testing only).
- **Expected operational costs:** Free for low-volume testing; for multi-college scale, migrate `backend/lib/email.ts` to a dedicated transactional provider (e.g., Resend / Postmark / SES) with SPF, DKIM, and DMARC DNS records.
- **How to confirm configuration:** Trigger OTP signup flow on staging and confirm the email arrives with **5 minutes** expiry text and verifies cleanly.

## 5. Private File Storage
- **Why required:** Stores student resumes (`users.resumeFile` currently capped at 5 MB inside MongoDB). External object storage reduces database size and enables signed short-lived downloads plus virus scanning.
- **Mandatory or Optional:** **Optional for pilot; recommended before large scale**
- **Where to configure:** AWS S3 / Cloudflare R2 + optional ClamAV scanning endpoint.
- **Required env var names:**
  - `MALWARE_SCANNER_URL` (optional; when unset, uploaded resumes honestly report `scanStatus: "not_scanned"`)
  - Kill switches: `DISABLE_FILE_UPLOADS`, `DISABLE_RESUME_PROCESSING`
- **Free-tier options:** Cloudflare R2 / AWS S3 free tiers cover small pilot volumes.
- **Expected operational costs:** Pennies to a few dollars per month at pilot scale (verify vendor pricing).
- **How to confirm configuration:** Upload a valid PDF and confirm accepted with `scanStatus`; upload a renamed `.exe` or HTML file disguised as `.pdf` and confirm HTTP `400` rejection.

## 6. AI Providers
- **Why required:** Powers AI chat, resume review/enhancement, smart resume generation, code evaluation, hiring reports, voice coach, and recruiter copilot.
- **Mandatory or Optional:** **Optional** (routes return graceful `503` / unavailable state when keys are unset)
- **Where to configure:** Groq Console, OpenAI Platform, Google AI Studio + Vercel Environment Variables.
- **Required env var names:**
  - `GROQ_API_KEY`
  - `OPENAI_API_KEY`
  - `GEMINI_API_KEY` / `GOOGLE_API_KEY` (optional fallbacks: `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, `GEMINI_API_KEY_4`)
  - Optional: `GOOGLE_SEARCH_CX`
  - Budgets / switch: `DAILY_QUOTA_AI_CHAT`, `DAILY_QUOTA_AI_REQUEST`, `DISABLE_AI_FEATURES`, `DISABLE_RESUME_PROCESSING`
- **Free-tier options:** Groq and Google AI Studio offer rate-limited free tiers for testing.
- **Expected operational costs:** Usage-based; set **hard monthly billing caps** directly in each provider dashboard.
- **How to confirm configuration:** Test one AI request on staging and verify daily quota increments and graceful `429`/`503` when paused via `DISABLE_AI_FEATURES=true`.

## 7. Code Execution Server (`code-executor/`)
- **Why required:** Executes untrusted student code in disposable isolated Docker containers (`--network=none`, `--pids-limit`, memory/CPU/time caps, output truncation).
- **Mandatory or Optional:** **Mandatory if Code Execution feature is enabled**
- **Where to configure:** Dedicated Docker-capable VM or container host (Fly.io, Railway, Hetzner, AWS ECS/EC2).
- **Required env var names:**
  - `EXECUTOR_URL` (HTTPS endpoint)
  - `EXECUTOR_SECRET` (shared secret matching executor container env)
  - Kill switch: `DISABLE_CODE_EXECUTION`
- **Free-tier options:** None reliable for multi-language Docker-in-Docker workloads.
- **Expected operational costs:** ~$5–$25/mo for a small dedicated VM/container host (verify vendor pricing).
- **How to confirm configuration:** Run `RUN_SANDBOX_TESTS=1 node --test tests/code-executor-sandbox.live.test.mjs` on the disposable executor host, then execute a test submission via `/api/student/run-code` on staging.

## 8. Monitoring and Alerts
- **Why required:** Detects downtime, database outages, elevated 5xx/429 rates, audit logging failures, and cron failures promptly.
- **Mandatory or Optional:** **Recommended for pilot; mandatory for public production**
- **Where to configure:** UptimeRobot / Better Stack / Vercel Monitoring / Sentry / Atlas Alerts.
- **Required env var names:** None required in repo (built-in `GET /api/health` and structured JSON logs in `backend/lib/logger.ts` work immediately).
- **Free-tier options:** UptimeRobot and Better Stack free plans cover `/api/health` polling and basic alerts.
- **Expected operational costs:** $0–$25+/mo depending on log retention and Sentry volume.
- **How to confirm configuration:** Point uptime monitor at `https://<domain>/api/health` (interval 1–5 min) and trigger a test alert; verify `auditFailures` is `0`.

## 9. Database Backups & Restore Drills
- **Why required:** Protects institutional, student, and placement records against accidental deletion or corruption.
- **Mandatory or Optional:** **Mandatory before live campus placements**
- **Where to configure:** MongoDB Atlas → Backup (Continuous Cloud Backup / Snapshots).
- **Required env var names:** Also store an **offline copy** of `DATA_ENCRYPTION_KEYS` and `DATA_ENCRYPTION_ACTIVE_KEY_ID` outside MongoDB (losing keys renders encrypted fields unrecoverable).
- **Free-tier options:** M0 has **no** automated cloud backups or PITR.
- **Expected operational costs:** Included in **M10+** dedicated Atlas tiers (plus snapshot storage).
- **How to confirm configuration:** Restore the latest snapshot into an isolated staging DB, verify collection counts, and record the drill date in [BACKUP-AND-RECOVERY.md](./BACKUP-AND-RECOVERY.md).

## 10. GitHub Actions CI & Branch Protection
- **Why required:** Prevents broken builds, lint/type regressions, missing test helpers, and unregistered API endpoints from merging to `main`.
- **Mandatory or Optional:** **Mandatory for engineering governance**
- **Where to configure:** GitHub Repository → Settings → Branches → Branch protection rule for `main`; Settings → Code security (Dependabot + secret scanning).
- **Required env var names:** None for ordinary CI (`.github/workflows/ci.yml` runs entirely offline using dummy test env values — never store production credentials in CI test workflows).
- **Free-tier options:** GitHub Actions minutes are free for public repos and include a monthly allowance for private repos.
- **Expected operational costs:** $0 for standard CI usage.
- **How to confirm configuration:** Confirm **both** checks pass on GitHub Actions (`Lint, Typecheck, Test, Policy Coverage & Build` and `Build code-executor Dockerfile`), and download the uploaded `ci-reports` artifact (`unit-tests.tap` and `api-policy-coverage.json`).
