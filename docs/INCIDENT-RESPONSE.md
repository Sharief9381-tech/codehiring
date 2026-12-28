# Incident Response Playbook

## Severity Classification
| Severity | Definition | Initial Response Target |
| --- | --- | --- |
| **SEV-1 (Critical)** | Suspected data breach, auth/RBAC bypass, leaked credentials, total production outage | Immediate (≤ 15 min) |
| **SEV-2 (High)** | Elevated 5xx errors, code-executor compromise/outage, payment/email outage, abuse spike | ≤ 1 hour |
| **SEV-3 (Medium)** | Single subsystem degraded (AI provider timeout, platform sync failures) | ≤ 4 hours |
| **SEV-4 (Low)** | Minor UI defect, non-security logging issue | Next business day |

## Immediate Containment Controls (Built into Code)
Operators can isolate failing or abused subsystems via Vercel environment variables (see `backend/lib/feature-flags.ts`):
- `DISABLE_AI_FEATURES=true`
- `DISABLE_CODE_EXECUTION=true`
- `DISABLE_FILE_UPLOADS=true`
- `DISABLE_BULK_EXPORTS=true`
- `DISABLE_EXTERNAL_SYNC=true`
- `DISABLE_OUTBOUND_EMAIL=true`
- `DISABLE_NEW_REGISTRATIONS=true`
- `DISABLE_JOB_PUBLISHING=true`

All flags return HTTP `503` with `code: "FEATURE_TEMPORARILY_DISABLED"` without deleting user data.

## Incident Steps
### 1. Suspected Secret or Credential Leak
1. Rotate the exposed secret immediately (`NEXTAUTH_SECRET`, `CRON_SECRET`, `EXECUTOR_SECRET`, `MONGODB_URI`, AI API keys, or `DATA_ENCRYPTION_KEYS` via versioned key rotation — never delete the old key ID until records are re-encrypted).
2. Rotating `NEXTAUTH_SECRET` / revoking documents in `sessions` invalidates active sessions.
3. Inspect `audit_logs` and Vercel logs for unauthorized access using correlation IDs (`x-request-id`).

### 2. Automated Abuse / Credential Stuffing / Scraping
1. Confirm MongoDB-backed distributed rate limiting is active and healthy via `/api/health`.
2. Verify offending IPs/accounts are receiving HTTP `429` with `Retry-After`.
3. Temporarily tighten `RATE_LIMIT_*` env overrides or pause `DISABLE_NEW_REGISTRATIONS=true`.

### 3. Database Connectivity Outage
1. Check `GET /api/health` (returns DB status, `auditFailures`, feature flags, `Cache-Control: no-store`).
2. Verify MongoDB Atlas cluster status, network IP access list, and TLS certificate validity.
3. Fail-closed endpoints (`ai_request`, `code_execution`, `recruiter_search`, `report_generate`, auth/OTP) automatically reject requests with `503` rather than bypassing security controls.

### 4. Post-Incident Review
Record timeline, root cause, affected scope (using `audit_logs`), containment actions, and preventive test cases added to `tests/`. Never claim zero impact without checking `audit_logs` and provider telemetry.
