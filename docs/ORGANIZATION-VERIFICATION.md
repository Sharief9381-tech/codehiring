# Organization Verification & Trust Model

## Authoritative Verification Statuses
`pending_verification` → `under_review` / `additional_info_required` → `verified` | `rejected` | `suspended` | `revoked`.

## Core Enforcement Rules
- **No legacy bypasses:** `requireVerifiedOrganization()` denies missing, empty, `pending`, `under_review`, `additional_info_required`, `rejected`, `suspended`, and `revoked` statuses by default. Only explicit `"verified"` grants privileged operations.
- **No email-domain auto-approval:** `.edu` / `.ac.in` domains never grant automatic college verification; personal email domains (`gmail.com`, etc.) are flagged for manual review on company registration.
- **Authoritative relationships:** Stable DB IDs (`collegeId`, `companyId`, `student_college_memberships`, `recruiter_memberships`, `college_staff_memberships`) govern authorization — never free-text college/company names or spoofable `collegeCode` strings alone.
- **Duplicate protection:** Unique active partial index on `(collegeId, enrollmentNumber)` in `student_college_memberships`; unique `(userId, collegeId)` and `(userId, companyId)` on staff/recruiter memberships; admin console flags matching domains/affiliation IDs via `detectDuplicateColleges()`.
- **Immediate revocation:** Suspending or revoking an organization propagates `verificationStatus`, increments `sessionSeq`, and deletes active `sessions` for all affected users.
