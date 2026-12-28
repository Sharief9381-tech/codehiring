# CodeHiring — Production Readiness Overview

## Scope & Architecture
CodeHiring is a Next.js App Router (TypeScript) platform running on Vercel serverless functions with MongoDB Atlas, isolated external code execution (`EXECUTOR_URL`), transactional email via Gmail SMTP (`GMAIL_USER` / `GMAIL_APP_PASSWORD`), and AI providers (Groq / OpenAI / Gemini).

## Security Controls Implemented in Code
- **Phase 1 (Auth & Sessions):** CSPRNG OTPs (hashed, 5m TTL, 60s cooldown, atomic 5-attempt cap), 15–128 char passphrase policy, bcrypt (cost 12), role-based absolute/idle sessions, `?all=1` logout, generic login errors, suspended-account blocking, zero dev bypasses.
- **Phase 2 (RBAC & Org Isolation):** Canonical 6-role RBAC matrix (deny-by-default), strict `verified`-only org checks (zero legacy bypasses), authoritative `student_college_memberships` / `recruiter_memberships` / `college_staff_memberships`, BOLA fixes across drives/jobs/outcomes/connections/resumes, mass-assignment allowlists, append-only audit logging with failure monitoring.
- **Phase 3 (DB Security & Privacy):** TLS + certificate validation enforced in prod, NoSQL operator & dotted-key rejection, AES-256-GCM keyring wrapper, privacy-by-default (`=== true` opt-in), public email-prefix removal, private `no-store` caching, MongoDB `$jsonSchema` validators (`moderate`), atomic transactional account deletion, self-service data export, consent withdrawal, Student Privacy & Security UI.
- **Phase 4 (API Security & Resource Protection):** 224-endpoint machine-readable registry (`api-security-registry.json`), fail-closed distributed rate limits, atomic `$pull`/`$expr`/`$size`/`$push` expiring concurrency leases & daily UTC quotas, streamed JSON/response byte limits, DNS-aware SSRF redirect-safe fetch, strict full-origin + `Sec-Fetch-Site` CSRF guard, correlation IDs, atomic `Idempotency-Key` store.
- **Phases 5–18:** Startup env validation (`instrumentation.ts`), `poweredByHeader: false`, Vercel `maxDuration` limits, magic-byte file upload validation + explicit `scanStatus`, privacy-safe structured JSON logger, `/api/health` readiness endpoint, 9 operational kill switches (`feature-flags.ts`), ESLint 9 flat config (`eslint.config.mjs`), automated policy coverage verifier (`scripts/verify-api-policy.mjs`), and GitHub Actions CI with TAP & policy coverage report artifacts.

## External Configuration Still Required
See [OWNER-SETUP-GUIDE.md](./OWNER-SETUP-GUIDE.md), [MANUAL-CONFIGURATION.md](./MANUAL-CONFIGURATION.md), and [FINAL-RELEASE-REPORT.md](./FINAL-RELEASE-REPORT.md) for Atlas least-privilege users, TTL indexes, isolated staging DB, executor host deployment, Gmail SMTP credentials, and optional monitoring/malware scanning.
