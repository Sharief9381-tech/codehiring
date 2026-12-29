# API Policy Coverage

Source of truth: [`backend/lib/api-security-registry.json`](../backend/lib/api-security-registry.json), verified automatically by [`scripts/verify-api-policy.mjs`](../scripts/verify-api-policy.mjs) (`npm run test:coverage`).

## Separate Measured Counts (Generated Directly From Repository)
| Metric | Measured Count |
| --- | --- |
| Route files discovered | **161** |
| Exported HTTP methods discovered | **256** |
| Registered HTTP methods (`api-security-registry.json`) | **256** (`0` missing, `0` stale) |
| Runtime auth-enforced methods (non-public + authenticated) | **237** (`0` non-public methods missing runtime auth) |
| Runtime org / membership / ownership checked methods | **51** |
| Runtime rate-limited methods (`rateLimit` / `enforceResourceBudget`) | **87** |
| Runtime `enforceResourceBudget()` methods (RL + daily quota + concurrency leases) | **17** |
| Runtime idempotency-protected methods | **12** |
| Runtime audit-logged methods | **42** |
| Runtime operational kill-switch guarded methods (`requireFeatureEnabled`) | **22** |
| Route files directly referenced in `tests/*.mjs` | **78 / 161** |
| Exported HTTP methods directly referenced in `tests/*.mjs` | **111 / 256** |
| Explicit public / auth-entry exceptions | **23** paths |

## Classification Breakdown (256 Methods)
- `student_only`: **73**
- `authenticated`: **62**
- `admin_only`: **37**
- `recruiter_only`: **31**
- `college_only`: **28**
- `public`: **21**
- `internal_service`: **4**
