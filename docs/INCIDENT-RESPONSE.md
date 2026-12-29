# Incident Response & Monitoring Playbook (Phases 16 & 26)

## Severity Classification
| Severity | Definition | Initial Response Target |
| --- | --- | --- |
| **SEV-1 (Critical)** | Suspected data breach, auth/RBAC bypass, leaked credentials, total outage | Immediate (≤ 15 min) |
| **SEV-2 (High)** | Elevated 5xx errors, recruitment scam ring, code-executor outage, abuse spike | ≤ 1 hour |
| **SEV-3 (Medium)** | Single subsystem degraded, repeated authorization denials, spam burst | ≤ 4 hours |
| **SEV-4 (Low)** | Minor UI defect, informational anomaly | Next business day |

## Phase 26 Privacy-Safe Monitoring (`security_events` & `safety_alerts`)
Tracked event categories (severity: `informational` | `low` | `medium` | `high` | `critical`):
- Excessive registrations, OTP requests, or contact-info requests
- Flagged scam/fee/credential job listings or messages
- Abuse reports (`payment_demand`, `impersonation`, `fake_job`, `spam_message`)
- MFA disablement, recovery code regeneration, session revocations
- Consequential moderator actions (`suspend_account`, `revoke_verification`)

> Raw passwords, OTPs, session tokens, resume contents, and unnecessary personal data are **never** logged. `security_events` automatically expire after **180 days** via TTL index.

## Immediate Containment Controls (Built-In Kill Switches)
Set any flag to `"true"` in Vercel Environment Variables and redeploy (`backend/lib/feature-flags.ts`, HTTP `503` without data loss):
- `DISABLE_AI_FEATURES`
- `DISABLE_CODE_EXECUTION`
- `DISABLE_FILE_UPLOADS`
- `DISABLE_RESUME_PROCESSING`
- `DISABLE_BULK_EXPORTS`
- `DISABLE_EXTERNAL_SYNC`
- `DISABLE_OUTBOUND_EMAIL`
- `DISABLE_NEW_REGISTRATIONS`
- `DISABLE_JOB_PUBLISHING`

## Incident Steps
1. **Credential / Secret Leak:** Rotate affected keys immediately (`NEXTAUTH_SECRET`, `CRON_SECRET`, `EXECUTOR_SECRET`, `MONGODB_URI`, AI keys, or versioned `DATA_ENCRYPTION_KEYS`), revoke `sessions`, and review `audit_logs` by `x-request-id`.
2. **Spam / Scam Wave:** Inspect `/admin/trust-safety` → **Suspicious Activity** & **Reports**, restrict messaging/posting or suspend confirmed abusive accounts with documented reason, and direct affected Indian users to `/safety` (1930 / `cybercrime.gov.in` / 1909 / Chakshu).
3. **Database Outage:** Check `GET /api/health` (`auditFailures`, `features`, DB status). Fail-closed routes automatically return HTTP `503`.
4. **Post-Incident Review:** Document timeline, root cause, affected scope (from `audit_logs`), and regression test cases added to `tests/`.
