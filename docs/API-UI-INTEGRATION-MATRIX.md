# CodeHiring — API-to-UI Integration Matrix (Phase 45)

Generated from repository scan across `app/`, `frontend/`, and `shared/`.

## Summary Counts
- **UI Pages (`app/**/page.tsx`):** `82` (`+2` added in Phase 45: `/recruiter/offers`, `/student/offers`)
- **API Route Files (`app/api/**/route.ts`):** `161`
- **Registered HTTP Methods (`verify-api-policy.mjs`):** `256` (`0` missing, `0` stale, `237` runtime auth-enforced)
- **API Routes Referenced Directly in UI:** **`127`** *(up from `121` before Phase 45)*
- **API Routes Not Directly Referenced in UI:** **`34`** *(down from `40` before Phase 45 — breakdown below)*

## Newly Wired Integrations in Phase 45
| Portal | Page / Route | User Action | API Endpoint | HTTP Method(s) | Required Permissions | Database Operation | UI Update | Integration Status | Automated Test Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **College** | `/college/students` (`Import Students` tab) | Download blank CSV template, upload & dry-run preview, download row error report, confirm bulk import, view batch history | `/api/college/students/import` | `GET`, `POST` | Verified `college` / `college_admin` (`GET` also allows `placement_officer`) | Reads `student_import_batches`; inserts passwordless `pending_claim` rows in `student_import_invitations` + audit log | Shows validation KPI cards, invalid-row table, preview table, confirmation message, refreshed import history | `Implemented and verified` (offline) | `phase45-integration.test.mjs` PASS |
| **Recruiter** | `/recruiter/offers` | List company offers, issue safety-checked offer, withdraw issued offer with reason & confirmation | `/api/recruiter/offers` | `GET`, `POST`, `PATCH` | Verified `recruiter` / `company_admin` | Reads/inserts/updates `job_offers`, sends notification linking to **`/student/offers`**, writes audit log | Shows offer table, inline form toggle, safety errors, withdrawal confirmation, refreshed list | `Implemented and verified` (offline) | `phase45-integration.test.mjs` PASS |
| **Student** | `/student/offers` | View received offers, detect expired offers, confirm accept or decline | `/api/student/offers` | `GET`, `PATCH` | `student` (strictly scoped to caller `userId`) | Reads/updates `job_offers`; upserts `placement_outcomes` on acceptance | Shows offer cards, expiry status badge, confirmation prompt, refreshed status | `Implemented and verified` (offline) | `phase45-integration.test.mjs` PASS |
| **All Portals (Auth)** | `/settings/security` | List passkeys, add WebAuthn passkey (`PublicKeyCredential`), remove passkey with inline confirmation | `/api/auth/passkeys` | `GET`, `POST`, `DELETE` | Authenticated user | Reads/updates `mfa_credentials.passkeys` + `security_events` | Lists passkeys, reports unsupported browser/cancel/expired errors honestly, updates list | `Implemented and verified` (offline) | `phase45-integration.test.mjs` PASS |
| **Student (Privacy)** | `/student/settings/privacy` | Toggle `messages`, `connectionRequests`, `interviewInvitations`, `securityAlerts`, `marketingCommunications` | `/api/safety/notification-preferences` | `GET`, `PATCH` | Authenticated user | Reads/upserts `notification_preferences` | Switch toggles update with rollback on error and inline status banner | `Implemented and verified` (offline) | `phase45-integration.test.mjs` PASS |
| **Student (Safety)** | `/student/settings/privacy` | View caller's submitted `RPT-*` reports and submit/track `APL-*` appeals | `/api/safety/reports`, `/api/safety/appeals` | `GET`, `POST` | Authenticated user | Reads `abuse_reports` (reporter-scoped) & `moderation_appeals`; inserts appeal & appends report history | Lists reports/appeals, inline appeal form with length validation and confirmation | `Implemented and verified` (offline) | `phase45-integration.test.mjs` PASS |

## Remaining 34 Unlinked API Routes (Classified)
### Legitimately Internal, Operational, Cron, Seed, or Direct-URL Endpoints (23)
- **Cron jobs (2):** `/api/cron/add-daily-problem`, `/api/cron/generate-blog`
- **Admin maintenance/seed endpoints (7):** `/api/admin/clear-problem-cache`, `/api/admin/refresh-patterns`, `/api/admin/seed-pattern-embeddings`, `/api/admin/seed-problems`, `/api/admin/seed-rag`, `/api/admin/seed-topic-problems`, `/api/admin/site-config`
- **Health check (1):** `/api/health`
- **Public direct-consumption endpoint (1):** `/api/public/profile/[username]`
- **Server/helper or ecosystem foundation endpoints (5):** `/api/ecosystem/connections`, `/api/ecosystem/memberships`, `/api/ecosystem/organizations`, `/api/ecosystem/outcomes`, `/api/safety/check-content` *(used server-side inside offer/message checks)*
- **Legacy/alternate internal routes (7):** `/api/auth/send-verification`, `/api/admin/user-details`, `/api/admin/careers`, `/api/college/jobs`, `/api/platforms/search`, `/api/recruiter/match`, `/api/recruiter/jobs/[id]/applicants`

### Secondary / Optional Portal Endpoints Pending Future Staging Workflow Review (11)
- **Drive granular endpoints (4):** `/api/drives/[id]/evaluate`, `/api/drives/[id]/notify`, `/api/drives/[id]/offer`, `/api/drives/[id]/shortlist` *(note: drive actions currently route through consolidated drive endpoints; evaluate during Phase 43 staging E2E)*
- **Student practice/community secondary endpoints (7):** `/api/student/aptitude-questions`, `/api/student/badge-try`, `/api/student/community`, `/api/student/company-coding-ai`, `/api/student/evaluate-code`, `/api/student/scrape-questions`, `/api/student/submit-pyq`
