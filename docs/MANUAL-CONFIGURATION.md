# Manual Configuration Checklist (Owner Action Required)

These steps **cannot** be completed automatically from code alone because they require external provider accounts, billing, DNS, or production credentials.

## 1. MongoDB Atlas
- [ ] Create **separate** Staging and Production clusters/databases (never share test/preview traffic with production).
- [ ] Create a **least-privilege runtime DB user** (`readWrite` on the app DB only — no `dbAdminAnyDatabase`, `userAdmin`, or clusterAdmin roles) and set it as `MONGODB_URI`.
- [ ] Create a separate **migration DB user** and use it only when running `node backend/scripts/migrate-phase3-db.mjs` (`MIGRATION_MONGODB_URI`).
- [ ] Enable **TLS** (default on Atlas `mongodb+srv://`) and restrict Network Access IP allowlists as tightly as deployment supports.
- [ ] Upgrade to **M10+** before live campus placements and enable **Automated Cloud Backups + Point-in-Time Restore**.
- [ ] Configure Atlas alerts for CPU, memory, connections, replication lag, and backup failures.
- [ ] Run `backend/scripts/migrate-phase3-db.mjs` (dry-run first, then apply) on Staging, verify indexes and `$jsonSchema` validators, then run on Production.

## 2. Vercel
- [ ] Configure Production, Preview, and Development environment variables separately (see `.env.example` and [ENVIRONMENT-CONFIGURATION.md](./ENVIRONMENT-CONFIGURATION.md)).
- [ ] Ensure **Vercel Pro** (or equivalent) is active for commercial use and `maxDuration` settings (`30s`–`60s`) in `vercel.json`.
- [ ] Generate and store strong secrets: `NEXTAUTH_SECRET`, `CRON_SECRET`, `EXECUTOR_SECRET`, and `DATA_ENCRYPTION_KEYS` / `DATA_ENCRYPTION_ACTIVE_KEY_ID` (keep encryption keys backed up outside MongoDB!).
- [ ] Set `ALLOWED_ORIGINS` explicitly to your production domain(s) (never `*`).
- [ ] Enable Deployment Protection on Preview deployments so staging URLs are not publicly indexed.
- [ ] Verify Vercel Cron jobs (`generate-blog`, `add-daily-problem`) execute with `CRON_SECRET` authorization.

## 3. Code Execution Service (`code-executor/`)
- [ ] Build and host `code-executor/Dockerfile` on an isolated container/VM host (non-root user, read-only root FS where possible, strict CPU/memory/PIDs/time limits, egress network disabled).
- [ ] Set HTTPS `EXECUTOR_URL` and strong shared `EXECUTOR_SECRET` in Vercel.
- [ ] Never expose the executor publicly without `EXECUTOR_SECRET` authentication.

## 4. Transactional Email (Gmail SMTP) & Domain / DNS
- [ ] Configure `GMAIL_USER` and `GMAIL_APP_PASSWORD` (2-Step Verification App Password) in Vercel for OTP/reset/notification delivery (see `backend/lib/email.ts`).
- [ ] For multi-college production scale, plan migrating to a dedicated provider with custom domain **SPF, DKIM, and DMARC** DNS records.
- [ ] Confirm TLS certificate and HTTPS redirect are active on the custom production domain.

> Full per-service guide (including free tiers, operational costs, and verification checks): see [OWNER-SETUP-GUIDE.md](./OWNER-SETUP-GUIDE.md).

## 5. GitHub & CI
- [ ] Enable branch protection on `main` requiring the `CI` workflow (`Lint, Typecheck, Test, Policy Coverage & Build` and `Build code-executor Dockerfile`) to pass before merge.
- [ ] Enable GitHub Dependabot alerts and secret scanning.
- [ ] Confirm the `ci-reports` artifact (`unit-tests.tap`, `api-policy-coverage.json`) uploads on every run.

## 6. AI Providers & File Storage
- [ ] Configure provider billing hard caps / usage alerts in Groq, OpenAI, and Google AI Studio.
- [ ] Optionally deploy a malware scanning service (e.g., ClamAV API) and set `MALWARE_SCANNER_URL`. Until configured, uploaded resumes explicitly report `scanStatus: "not_scanned"`.
- [ ] Plan future migration of `users.resumeFile` from MongoDB to S3 / Cloudflare R2 with signed short-lived URLs before scaling to tens of thousands of students.

## 7. Monitoring & Legal
- [ ] Configure uptime monitoring against `GET /api/health` (alert on non-200 or `auditFailures > 0`).
- [ ] Optionally configure Vercel Log Drains / Sentry with PII scrubbing.
- [ ] Have legal/institutional stakeholders review and finalize `DATA-RETENTION.md` and `DATA-PRIVACY.md` (Terms/Privacy Policy).
