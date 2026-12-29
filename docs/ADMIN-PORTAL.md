# Admin Portal & Verification Console (Phase 31)

## Implemented Routes & Controls
- **Admin Console:** `/admin` (strictly `requireRole(["admin", "super_admin"])` — denies all non-admin roles server-side).
- **Trust & Safety Console:** `/admin/trust-safety` (`/api/admin/trust-safety`) — 10 tabs backed exclusively by MongoDB (`Overview`, `Reports`, `Suspicious Activity`, `Recruiter Verification`, `College Verification`, `Reported Jobs`, `Spam Management`, `Suspended Accounts`, `Appeals`, `Audit History`).
- **Verification Console:** `/api/admin/verifications` — supports `pending_verification`, `under_review`, `additional_info_required`, `verified`, `rejected`, `suspended`, `revoked`. Requires recorded reasons for rejections/suspensions/revocations. Never auto-approves organizations by email domain alone.
- **Accountability:** Consequential moderation actions require explicit confirmation, documented reason (min 5 chars), and immutable `audit_logs` entry.
