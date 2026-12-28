# Performance & Serverless Limits Report

## Implemented Optimizations & Bounds
- **Vercel Serverless Timeouts (`vercel.json`):**
  - `app/api/student/run-code/route.ts`: `30s`
  - `app/api/student/ai-chat/route.ts`: `45s`
  - `app/api/student/resume-ai/route.ts`: `45s`
  - `app/api/student/sync-stats/route.ts`: `60s`
  - `app/api/recruiter/copilot/route.ts`: `45s`
  - `app/api/cron/**/*.ts`: `60s`
- **Bounded Request & Response Streaming:**
  - `readBoundedJson()` prevents oversized request bodies from exhausting serverless memory.
  - `readBoundedResponseText()` cancels oversized outbound HTTP streams without relying solely on `Content-Length`.
- **Database Concurrency & Quota Protection:**
  - Distributed expiring leases (`distributed-lease.ts`) cap concurrent heavy operations per user, organization, and platform using atomic MongoDB updates.
  - Daily UTC quotas prevent runaway AI provider or code-execution spending.
- **Database Indexes:**
  - Unique and TTL indexes are defined in `backend/lib/ensure-ecosystem-indexes.ts` and applied by `backend/scripts/migrate-phase3-db.mjs` to keep lookups fast and prevent unbounded growth of `rate_limits`, `sessions`, `otps`, and `idempotency_keys`.
- **Build & Header Hygiene:**
  - `poweredByHeader: false` in `next.config.mjs`.
  - `private, no-store` strictly on private API paths so static assets remain cacheable.

## Not Yet Benchmarked (Unverified)
The following load and performance checks **have not been executed** against a live staging environment and must be run before high-traffic campus drives:
1. Concurrent login / OTP / job-application load testing (e.g., 200+ students behind a shared campus NAT IP).
2. MongoDB Atlas query `explain("executionStats")` review for recruiter search and college analytics aggregations on large datasets.
3. Cold-start latency measurements for serverless routes on Vercel Pro/Hobby tier.
4. External `code-executor` concurrency throughput under simultaneous assessment submissions.

> Do **not** treat static build completion as proof of load-tested throughput.
