# API Policy Coverage

Source of truth: [`backend/lib/api-security-registry.json`](../backend/lib/api-security-registry.json), verified automatically by [`scripts/verify-api-policy.mjs`](../scripts/verify-api-policy.mjs) (`npm run test:coverage`).

## Separate Measured Counts (Generated Directly From Repository)
| Metric | Measured Count |
| --- | --- |
| Route files discovered | **147** |
| Exported HTTP methods discovered | **224** |
| Registered HTTP methods (`api-security-registry.json`) | **224** (`0` missing, `0` stale) |
| Runtime auth-enforced methods (non-public + authenticated) | **205** (`0` non-public methods missing runtime auth) |
| Runtime org / membership / ownership checked methods | **46** |
| Runtime rate-limited methods (`rateLimit` / `enforceResourceBudget`) | **69** |
| Runtime `enforceResourceBudget()` methods (RL + daily quota + concurrency leases) | **17** |
| Runtime idempotency-protected methods | **12** |
| Runtime audit-logged methods | **35** |
| Runtime operational kill-switch guarded methods (`requireFeatureEnabled`) | **22** |
| Route files directly referenced in `tests/*.mjs` | **77 / 147** |
| Exported HTTP methods directly referenced in `tests/*.mjs` | **110 / 224** |
| Explicit public / auth-entry exceptions | **23** paths (documented below) |

## Classification Breakdown (224 Methods)
- `student_only`: **70**
- `authenticated`: **41**
- `admin_only`: **35**
- `recruiter_only`: **27**
- `college_only`: **26**
- `public`: **21**
- `internal_service`: **4**

## Explicit Public / Unauthenticated Entry-Point Exceptions
- Health / aggregate counters (zero PII): `/api/health`, `/api/stats`, `/api/landing`, `/api/public/stats`, `/api/public/top-colleges`
- Public directories / published content: `/api/public/blog`, `/api/public/careers`, `/api/public/colleges`, `/api/public/colleges/search`, `/api/public/drives`, `/api/public/recruiters`
- Opt-in student profiles (`allowPublicProfile === true`): `/api/public/profile/[username]`, `/api/public/students`
- Authentication entry points (rate-limited, throttled, single-use hashed tokens): `/api/auth/login`, `/api/auth/logout`, `/api/auth/signup`, `/api/auth/send-otp`, `/api/auth/verify-otp`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/send-verification`, `/api/auth/verify-email`
- Mixed method route: `/api/feedback` (`GET` requires auth; `POST` submits feedback)

> **Important Distinction:** Registry coverage (`224/224`) is **not** equated with test coverage (`110/224` methods directly referenced) or full `enforceResourceBudget()` coverage (`17` heavy/AI/sync methods). Secondary voice/assessment generation routes continue to enforce `requireRole` + distributed rate limiting and are tracked as incremental follow-ups.
