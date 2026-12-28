# CodeHiring — Phase 4 API Security, Rate Limiting & Abuse Prevention Guide

## 1. API Endpoint Classification Summary (`147` routes under `app/api/**`)

| Category | Route Prefixes | Access Control | Caching |
|---|---|---|---|
| **Public** | `/api/auth/{login,signup,logout,send-otp,verify-otp,forgot-password,reset-password,verify-email}`, `/api/public/**`, `/api/health`, `/api/landing`, `/api/stats` | Unauthenticated allowed; rate-limited + privacy-by-default on student directories/profiles | Public read endpoints short-cache; `/api/auth/*` strictly `private, no-store` |
| **Authenticated** | `/api/auth/{user,send-verification}`, `/api/notifications/**`, `/api/platforms/**`, `/api/drives`, `/api/drives/[id]`, `/api/ecosystem/**`, `/api/feedback` | Valid DB session required (`requireAuth` / `requireAuthenticatedUser`) + role/org ownership inside handler | `private, no-store` |
| **Student-only** | `/api/student/**` (`profile`, `data-export`, `privacy`, `account`, `compare`, `jobs/apply`, `resume-upload`, `resume-download`, `ai-chat`, `run-code`, etc.) | `requireRole(["student"])` + ownership + explicit consent | `private, no-store` |
| **College-only** | `/api/college/**` | `requireRole(["college"])` + strict `requireVerifiedOrganization(user, "college")` + verified `student_college_memberships` | `private, no-store` |
| **Recruiter-only** | `/api/recruiter/**` | `requireRole(["recruiter"])` + strict `requireVerifiedOrganization(user, "company")` + `companyId` isolation | `private, no-store` |
| **Administrator-only** | `/api/admin/**`, `/api/analytics` (`GET`), `/api/drives/[id]/verify` | `requireAdmin()` / `requireRole(["admin", "super_admin"])` + audit reason on sensitive actions | `private, no-store` |
| **Internal Service-only** | `/api/cron/**` | `requireCronSecret()` (32+ char `CRON_SECRET`, fails closed when unset) | `private, no-store` |

## 2. Configurable Rate-Limit Policy Matrix (`backend/lib/rate-limit-policy.ts`)

Override any category max limit via Vercel env var `RATE_LIMIT_<CATEGORY_UPPER>_MAX`.

| Category | Limit | Window | Scope | Store Unavailable (Prod) |
|---|---|---|---|---|
| `login` | 5 | 15 min | IP + account | Fail-closed (`503`) |
| `otp_send` | 3 | 15 min | IP + account | Fail-closed (`503`) |
| `otp_verify` | 5 | 10 min | IP + account | Fail-closed (`503`) |
| `password_reset` | 3 | 1 hour | IP + account | Fail-closed (`503`) |
| `registration` | 5 | 1 hour | IP | Fail-closed (`503`) |
| `public_profile` | 30 | 1 min | IP | In-memory fallback |
| `peer_compare` | 25 | 1 min | User | In-memory fallback |
| `recruiter_search` | 30 | 1 min | User | In-memory fallback |
| `job_apply` | 10 | 1 min | User | Fail-closed (`503`) |
| `job_or_drive_create` | 10 | 1 hour | Org | Fail-closed (`503`) |
| `report_generate` | 5 | 10 min | User | In-memory fallback |
| `data_export` | 3 | 1 hour | User | Fail-closed (`503`) |
| `ai_request` | 10 | 1 min | User | In-memory fallback |
| `code_execution` | 10 | 1 min | User | Fail-closed (`503`) |
| `file_upload` | 5 | 1 min | User | Fail-closed (`503`) |
| `dashboard_read` | 120 | 1 min | User | In-memory fallback |

## 3. Edge Middleware, CSRF, Correlation IDs & Headers
- **CSRF / Origin check (`middleware.ts`):** Every state-changing `/api/*` request (`POST`, `PUT`, `PATCH`, `DELETE`, excluding `/api/cron/`) with an `Origin` header must match the request `Host` or an explicit `ALLOWED_ORIGINS` entry; `Origin: null` and untrusted origins return `403`. No wildcard credentialed CORS.
- **Correlation IDs:** Validated or newly generated UUID `x-request-id` propagated on request and response headers.
- **IP resolution (`getIP`):** Prefers trusted deployment header `x-vercel-forwarded-for`, then `cf-connecting-ip`, `x-real-ip`, and first validated IP from `x-forwarded-for`.

## 4. Abuse, SSRF, Webhook & Idempotency Helpers (`backend/lib/api-security.ts`, `backend/lib/idempotency.ts`)
- **Request bounds:** `validateContentType()` (`415`), `readBoundedJson()` (`413`/`400`), `clampPagination()` (max `100`).
- **SSRF guard:** `isSafeOutboundUrl()` requires `https://` (unless explicitly enabled), blocks credentials-in-URL, localhost, loopback, RFC1918 private ranges, IPv6 private/link-local, and cloud metadata (`169.254.169.254`, `metadata.google.internal`), plus optional host allowlisting.
- **Webhook HMAC:** `verifyWebhookSignature()` checks HMAC-SHA256 via `crypto.timingSafeEqual` with timestamp replay window (default 300s).
- **Circuit breaker:** `createCircuitBreaker()` isolates failing third-party API providers.
- **Idempotency keys:** `beginIdempotentOperation()` uses unique MongoDB `_id = operation:actorId:key` with TTL expiry and rejects key reuse with a different payload hash (`409`).

## 5. Production Configuration Requirements
- Set `ALLOWED_ORIGINS` in Vercel if legitimate cross-origin frontends call APIs.
- Keep `CRON_SECRET` and `EXECUTOR_SECRET` >= 32 random chars (server-only env vars).
- Ensure MongoDB TTL indexes exist on `rate_limits.expiresAt` and `idempotency_keys.expiresAt`.
- Monitor `[rate-limit:*]`, `[ai-chat:*]`, and `audit_logs` denied events via Vercel log drains.
