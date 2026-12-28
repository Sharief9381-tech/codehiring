# Data Retention & Deletion Policy (Draft — Requires Legal Review)

> **Important:** Retention windows below reflect the technical implementation and recommended operational defaults. Final retention periods for educational and recruitment records must be approved by institutional legal counsel before production rollout.

## Retention Schedule by Data Category

| Category | Storage Location | Retention Policy | Deletion Mechanism |
| --- | --- | --- | --- |
| Active User Accounts & Profiles | `users` | Until account deletion request | Atomic transactional delete via `DELETE /api/student/account` |
| Sessions | `sessions` | Role-based absolute/idle expiry | MongoDB TTL index + explicit revocation on logout/password reset/suspension |
| OTP & Email Verification Codes | `email_otps` / `otps` | 5 minutes TTL | MongoDB TTL index + immediate deletion after verification |
| Password Reset Tokens | `password_resets` | Short-lived single-use hash | Deleted/invalidated on use + TTL index |
| Distributed Rate Limits & Leases | `rate_limits`, `distributed_leases`, `daily_quotas` | Window duration / 24h | MongoDB TTL index |
| Idempotency Records | `idempotency_keys` | 24 hours | MongoDB TTL index |
| Security Audit Logs | `audit_logs` | Recommended 180–365 days (configurable) | Retain non-identifying audit trail; strip passwords/tokens/OTPs/raw resumes |
| Resumes (currently in MongoDB) | `users.resumeFile` | Until replaced or account deleted | Removed atomically with student account deletion |
| External Storage Cleanup Outbox | `deletion_jobs` | Until confirmed deleted + audit window | Durable retryable outbox for future object-storage migration |
| Applications & Placement Records | `applications`, `ecosystem_outcomes` | Anonymized or deleted on student request per legal policy | Institutional aggregate counts preserved without PII |

## Student Rights Supported in Code
- **Self-service data export:** `GET /api/student/data-export` (rate-limited, fail-closed, `no-store`).
- **Consent withdrawal & privacy controls:** `PATCH /api/student/privacy` (effective immediately; defaults to denied/`false`).
- **Atomic account deletion:** `DELETE /api/student/account` (requires password re-authentication, executes inside `withTransaction`, revokes active sessions, idempotent `alreadyDeleted` handling).

## Pre-Production Requirements
1. Run `backend/scripts/migrate-phase3-db.mjs` against staging first, then production, to ensure all TTL and unique indexes exist.
2. Obtain legal/institutional sign-off on exact audit-log and placement-record retention durations.
3. Configure MongoDB Atlas Backup retention so deleted user records age out of backups on a documented schedule (typically 30–35 days).
