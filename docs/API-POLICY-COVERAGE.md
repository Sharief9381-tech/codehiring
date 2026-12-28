# API Policy Coverage

Source of truth: [`backend/lib/api-security-registry.json`](../backend/lib/api-security-registry.json) (validated automatically by `tests/phase4-1-hardening.test.mjs`).

- **Route files discovered:** `147`
- **Exported HTTP methods discovered:** `224`
- **Registered policies:** `224 / 224 (100%)`
  - `student_only`: 70
  - `authenticated`: 41
  - `admin_only`: 35
  - `recruiter_only`: 27
  - `college_only`: 26
  - `public`: 21
  - `internal_service`: 4

## Runtime Enforcement Distinction
- **Registered in policy JSON:** All 224 HTTP methods.
- **Auth/Role-enforced at runtime:** All non-public methods (`requireRole`, `requireAdmin`, `requireAuth`, `requireCronSecret`). Public aggregate `/api/stats` returns zero PII.
- **Strict Org + Membership verified:** College roster, resume, jobs, recruiter search, student profile, jobs, drives, shortlists, copilot, ecosystem memberships/connections/outcomes.
- **Full `enforceResourceBudget()` (RL + daily quota + atomic concurrency leases):** `run-code`, `ai-chat`, `resume-ai`, `sync-stats`, `recruiter/copilot`, `recruiter/jobs`, `drives`.
- **Incremental follow-up:** Secondary AI/voice/smart-resume endpoints enforce `requireRole` + `rateLimitDistributed`; migrating them to `enforceResourceBudget()` is documented in [PHASE4.2-SECURITY-ENFORCEMENT.md](./PHASE4.2-SECURITY-ENFORCEMENT.md).
