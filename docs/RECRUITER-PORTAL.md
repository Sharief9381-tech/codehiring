# Recruiter Portal Reference (Phase 30)

## Implemented Routes & Capabilities
- **Executive Workspace:** `/recruiter/dashboard`, `/recruiter/analytics`, `/recruiter/reports`, `/recruiter/profile`, `/recruiter/settings`.
- **Talent Discovery & Pools:** `/recruiter/search`, `/recruiter/shortlists` — strictly enforces verified company status and student discoverability opt-in (`allowRecruiterDiscovery === true`). Contact details remain hidden until explicitly consented via `/api/safety/contact-permissions`.
- **Jobs, Pipeline & Drives:** `/recruiter/jobs`, `/recruiter/pipeline`, `/recruiter/interviews`, `/recruiter/drives` — job creation enforces `evaluateRecruitmentSafety()` (holds fee/OTP/deposit listings as `pending_review`).
- **Canonical ATS State Machine:** [`shared/ats-workflow.ts`](../shared/ats-workflow.ts) (`applied` → `under_review` → `shortlisted` → `assessment` → `interview` → `selected` → `offer_issued` → `offer_accepted` | `offer_declined` | `rejected` | `withdrawn`).
- **Offer Management API:** **`/api/recruiter/offers`** (GET company-scoped offers, POST safety-checked offer with notification & audit log, PATCH withdrawal).
