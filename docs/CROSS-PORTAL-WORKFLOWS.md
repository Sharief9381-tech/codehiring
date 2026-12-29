# Cross-Portal Workflows (Phase 32)

All relationships use authoritative database IDs (`collegeId`, `companyId`, `studentId`, `recruiterId`, `offerId`, `driveId`) — never plain-text name matching.

1. **Student → College:** Signup → OTP verification → College selection → Membership request (`student_college_memberships`) → College approval → Student appears in roster & analytics.
2. **Recruiter → Company:** Signup → Company registration/affiliation → Admin verification (`companies.verificationStatus === "verified"`) → Authorized recruiter access (`recruiter_memberships`).
3. **Recruiter → College:** Verified recruiter partnership request (`institutional_connections`) → College review → Campus drive proposal & approval (`drive_college_approvals`) → Eligible student notifications.
4. **Direct Recruitment:** Verified recruiter discovers opted-in student → Sends message/contact request → Student approves or rejects → In-platform messaging & scoped contact disclosure (`/api/safety/contact-permissions`).
5. **Complete Hiring:** Job published (safety screened) → Student applies → ATS stage progression (`shared/ats-workflow.ts`) → Offer issued (`/api/recruiter/offers`) → Student accepts/declines (`/api/student/offers`) → `placement_outcomes` updated.
6. **Relationship Revocation:** Revoked verification, membership, or block immediately restricts future access and revokes future contact permissions while preserving audit history.
