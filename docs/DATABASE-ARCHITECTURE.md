# Database Architecture (Phase 42.1)

CodeHiring uses MongoDB Atlas with TLS and strict certificate/hostname validation (`backend/lib/database.ts`, `backend/lib/db-security.ts`). **Production MongoDB is NOT connected yet during this phase.**

## Core Logical Collections
- **Identity & Auth:** `users`, `sessions`, `email_otps`, `password_resets`, `mfa_credentials`, `auth_audit_logs`
- **Organizations & Memberships:** `colleges`, `college_staff_memberships`, `student_college_memberships`, `student_import_invitations`, `student_import_batches`, `companies`, `recruiter_memberships`, `verification_requests`, `verification_documents`, `institutional_connections`, `drive_college_approvals`
- **Hiring & Outcomes:** `jobs`, `drives`, `applications`, `job_offers`, `placement_outcomes`, `shortlists`
- **Trust, Safety & Support:** `user_blocks`, `abuse_reports`, `moderation_actions`, `moderation_appeals`, `contact_permissions`, `consent_history`, `conversations`, `messages`, `message_requests`, `security_events` (180d TTL), `safety_alerts`, `support_tickets`, `notification_preferences`, `spam_fingerprints` (TTL)
- **Operational & Quotas:** `audit_logs`, `rate_limits`, `distributed_leases`, `daily_quotas`, `idempotency_keys`, `deletion_jobs`
- **Educational Content:** `company_problems`, `aptitude_questions`, `pyq_questions`, `blogs`, `site_config`

## Authoritative Relationship Rules
- Every student ↔ college link uses `student_college_memberships` (`collegeId` + `studentId`).
- Every recruiter ↔ company link uses `recruiter_memberships` (`companyId` + `userId`).
- Unique indexes & TTL cleanup rules prevent duplicates and unbounded growth.
