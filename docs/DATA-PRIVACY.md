# Data Privacy & User Rights

> **Legal Notice:** Engineering controls below support privacy-by-default and Indian DPDP Act / GDPR-aligned principles, but **do not constitute legal advice**. Have qualified legal counsel review and finalize all public policies before commercial launch.

## Privacy-by-Default Controls Implemented
All optional student visibility preferences evaluate strictly to **DENIED (`false`)** when missing, `null`, or invalid:
- `allowPublicProfile` (public directory & `/u/[username]`)
- `allowPeerComparison` (same-college coding comparison)
- `allowCrossCollegeComparison` (cross-college comparison)
- `allowRecruiterDiscovery` (Talent Search visibility)
- `showContactToRecruiters` (email/phone sharing prior to application)

## User Rights Implemented
- **Manage Preferences & Consent Withdrawal:** Student Profile → **Privacy & Security** (`GET/PATCH /api/student/privacy`), including one-click `withdrawAllConsent: true`.
- **Personal Data Export:** `GET /api/student/data-export` (rate-limited `3/hr`, audited, `private, no-store`, zero secrets).
- **Atomic Account Deletion:** `DELETE /api/student/account` (password re-auth + `"DELETE MY ACCOUNT"` confirmation, MongoDB transaction across `sessions`, `notifications`, `student_college_memberships`, `shortlists`, `recruiter_interviews`, `jobs`, `drives`, `deletion_jobs`, and `users`, anonymized audit event).

## Draft Policy Checklist Requiring Legal Review
Finalize before launch: Privacy Policy, Terms of Service, Cookie Policy, Data Retention Policy, Recruiter Data Usage Terms, College Data Usage Terms, and AI Processing Disclosure (covering Groq/OpenAI/Gemini data processing).
