# College Portal Reference (Phase 29)

## Implemented Routes & Capabilities
- **Dashboard & Analytics:** `/college/dashboard`, `/college/analytics`, `/college/reports` — cohort metrics computed strictly from verified `student_college_memberships`.
- **Student Roster & Bulk Onboarding:** `/college/students`, **`/api/college/students/import`** (blank CSV template download, dry-run validation preview, duplicate email/enrollment detection, department mapping, safe passwordless `pending_claim` invitations in `student_import_invitations`).
- **Placement Eligibility Engine:** [`shared/placement-eligibility.ts`](../shared/placement-eligibility.ts) — deterministic rules (graduation year, department, min CGPA, max backlogs, required skills, placement status, existing offers, min problems solved) returning explicit passed/failed/missing reasons and `needsHumanReview` flags. **AI never makes final eligibility decisions.**
- **Drives, Companies & Announcements:** `/college/drives`, `/college/companies`, `/college/announcements`, `/college/profile`, `/college/settings`.
- **Unique Placed vs Total Offers:** Enforced in [`shared/ats-workflow.ts`](../shared/ats-workflow.ts) (`summarizePlacements()`).
