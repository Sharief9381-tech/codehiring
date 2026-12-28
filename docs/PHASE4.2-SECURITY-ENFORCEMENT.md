# CodeHiring — Phase 4.2 API Security Enforcement & Resource Protection Report

## 1. API Coverage Summary (from `backend/lib/api-security-registry.json`)

| Metric | Count |
|---|---|
| Total API route files discovered | **147** |
| Total exported HTTP method handlers discovered | **224** |
| Total methods covered by security registry policies | **224 (100%)** |
| `student_only` methods | **70** |
| `authenticated` methods | **41** |
| `admin_only` methods | **35** |
| `recruiter_only` methods | **27** |
| `college_only` methods | **26** |
| `public` methods (explicitly declared) | **21** |
| `internal_service` methods (`CRON_SECRET`) | **4** |

### Explicit Public Endpoints & Justification
- `/api/auth/{login,signup,logout,send-otp,verify-otp,forgot-password,reset-password,verify-email}`: authentication & recovery flows (rate-limited, fail-closed, CSRF-checked on mutations).
- `/api/public/**`, `/api/health`, `/api/landing`, `/api/stats`: public directory/aggregate landing stats (privacy-by-default enforced; zero PII on `/api/stats` and opted-out students excluded).

### Exceptions & Remaining Incremental Rollout
- Secondary AI/assessment/report routes (`student/ats-check`, `student/communication-voice`, `student/company-coding-ai`, `student/enhancv`, `student/generate-assessment`, `student/smart-resume/*`, `student/voice-*`) currently have `requireRole` + `rateLimitDistributed`; they can migrate cleanly to `enforceResourceBudget()` using the exact pattern wired into `ai-chat`, `run-code`, `sync-stats`, `recruiter/copilot`, and `resume-ai`.
- `student/generate-practice-questions` serves static bank questions (zero AI cost).

## 2. Atomic Distributed Concurrency & Daily Quotas (`backend/lib/distributed-lease.ts`)
- **Acquisition:** Per-bucket MongoDB document (`concurrency_leases`) using:
  1. `$pull` to prune expired leases from crashed/abandoned serverless invocations.
  2. Conditional atomic `findOneAndUpdate` checking `$expr: { $lt: [{ $size: "$leases" }, maxSlots] }` before `$push`.
- **Release & Renewal:** Guaranteed `finally { await budget.release() }`; `renewConcurrencyLease()` extends TTL for long-running operations; automatic cleanup if a multi-bucket acquisition fails midway.
- **Production fail-closed:** Returns HTTP `503` when MongoDB is unavailable in production.

## 3. Runtime Resource-Budget Wiring (`backend/lib/api-security-policy.ts`)
Active registry lookup (`getEndpointPolicy(path, method)`) + shared `enforceResourceBudget()` wired into:
- `POST /api/student/run-code` — `code_execution` (fail-closed, daily `200`, user `2` / global `40` leases)
- `POST /api/student/ai-chat` — `ai_request` (fail-closed, daily `100`, user `2` / global `50` leases)
- `POST /api/student/resume-ai` — `ai_request` (fail-closed, daily `20`, user `1` / global `25` leases)
- `POST /api/student/sync-stats` — `report_generate` (fail-closed, daily `30`, user `1` / global `30` leases)
- `POST /api/recruiter/copilot` — `ai_request` + `requireVerifiedOrganization("company")` (fail-closed, daily user `40` / org `200`, user `2` / global `30` leases)
- `POST /api/recruiter/jobs` — `job_or_drive_create` (fail-closed, daily org `50`) + `Idempotency-Key`
- `POST /api/drives` — `job_or_drive_create` (fail-closed, daily org `50`) + `Idempotency-Key`
- `POST /api/student/jobs/apply` — `job_apply` (fail-closed) + `Idempotency-Key`
- `POST /api/drives/[id]/apply` — `job_apply` (fail-closed) + `Idempotency-Key`
- `POST /api/ecosystem/memberships` & `/api/ecosystem/connections` — `job_or_drive_create` (fail-closed) + `Idempotency-Key`

## 4. DNS-Aware SSRF & Streamed Response Limits (`backend/lib/outbound-fetch.ts`)
- Validates URL allowlist, HTTPS enforcement, DNS resolution (`dns.lookup(..., { all: true })` blocking IPv4/IPv6 loopback, RFC1918, CGNAT, link-local, metadata, multicast/reserved), every redirect hop (`redirect: "manual"`, max 2 hops), cross-host `Authorization`/`Cookie` stripping, request timeout, and streamed response byte limits via `readBoundedResponseText()` (cancels stream immediately past `maxBytes`).

## 5. Required MongoDB TTL Indexes & Production Env Vars
- TTL indexes (`expireAfterSeconds: 0`): `rate_limits.expiresAt`, `idempotency_keys.expiresAt`, `concurrency_leases.expiresAt`, `resource_quotas.expiresAt`, `sessions.expiresAt`, plus 365-day TTL on `audit_logs.createdAt` & `auth_audit_logs.createdAt`.
- Documented env vars added to `.env.example` (`ALLOWED_ORIGINS`, `RATE_LIMIT_*_MAX`, `DAILY_QUOTA_*`, `MIGRATION_MONGODB_URI`, `DATA_ENCRYPTION_KEYS`).

## 6. Remaining Limitations
- Socket-level DNS pinning inside Vercel serverless is not supported directly by Node's global `fetch`; pair `fetchSafeExternalText()` with explicit `allowedHosts` allowlists.
- Live multi-instance concurrency load tests and Atlas failover drills require an isolated staging MongoDB cluster (not run in this offline environment).
