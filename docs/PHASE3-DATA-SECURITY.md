# CodeHiring — Phase 3 Database Security & Student Data Privacy Guide

## 1. Role-Based Student Data Visibility Matrix

| Field / Category | Classification | Public | Peer Compare | Recruiter (Discovery) | Recruiter (Own Applicant) | Verified College (Own Member) | Self | Super Admin (Investigation) |
|---|---|---|---|---|---|---|---|---|
| `name`, `branch`, `graduationYear`, `skills`, `isOpenToWork`, safe `linkedinUrl` | Public (opt-in) | If `allowPublicProfile != false` | If `allowPeerComparison != false` | If `allowRecruiterDiscovery != false` | Yes | Yes | Yes | Yes |
| `collegeId`, `collegeCode`, `collegeName`, `cgpa`, `backlogs`, `rollNumber`, `placementStatus`, `packageLpa` | Restricted | No | No (membership badge only) | `collegeName` + `collegeVerified` only | Yes (as supplied in application) | Yes (verified `college_id` membership only) | Yes | Minimal (`collegeId`, status) |
| `email`, `phone`, `location` | Confidential | No | No | Only if `showContactToRecruiters === true` | Yes | Yes | Yes | No (unless investigation requires) |
| `resumeFile.dataUri`, `resumeUrl` | Confidential | No | No | No (`resumeAvailable` bool only) | Yes (authorized URL/download) | Yes (audited) | Yes | No |
| `password`, `resetTokenHash`, `emailVerificationTokenHash`, `otpHash`, `sessionSeq` | Secret | **NEVER** | **NEVER** | **NEVER** | **NEVER** | **NEVER** | **NEVER** | **NEVER** |

## 2. MongoDB Least-Privilege Access & TLS

- **Production connections** require `mongodb+srv://` or explicit `?tls=true` (`backend/lib/database.ts`). Plaintext `mongodb://` URIs are rejected in production.
- **Database user principle of least privilege:** Create a dedicated application role on Atlas with `readWrite` **only** on the `codetrack` database — never `atlasAdmin` or `dbAdminAnyDatabase`. Separate migration/index management credentials from the runtime Vercel `MONGODB_URI`.

## 3. Field-Level Encryption & Key Rotation (`backend/lib/field-crypto.ts`)

Sensitive integration tokens/credentials use **AES-256-GCM** envelopes:
`enc:v1:<keyId>:<iv_b64>:<authTag_b64>:<ciphertext_b64>`

### Environment Configuration (keys stay strictly outside MongoDB)
- Single key: `DATA_ENCRYPTION_KEY` (64 hex chars or 44-char base64 = 32 bytes).
- Keyring (recommended for zero-downtime rotation):
  - `DATA_ENCRYPTION_KEYS='{"k1":"<old_32byte_key>","k2":"<new_32byte_key>"}'`
  - `DATA_ENCRYPTION_ACTIVE_KEY_ID=k2`

### Zero-Downtime Rotation Procedure
1. Generate a new 32-byte random key (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
2. Add it to `DATA_ENCRYPTION_KEYS` alongside the previous key and set `DATA_ENCRYPTION_ACTIVE_KEY_ID` to the new key ID.
3. Deploy — new writes use `k2` while existing `k1` records continue decrypting cleanly.
4. Run a maintenance script calling `rotateEncryptedField(envelope)` across encrypted fields to re-encrypt `k1` envelopes to `k2`.
5. Once zero `enc:v1:k1:` documents remain, remove `k1` from `DATA_ENCRYPTION_KEYS` and redeploy.

## 4. Schema Validation & Indexes Migration

Run `ensureEcosystemIndexes()` (`backend/lib/migrations/ensure-ecosystem-indexes.ts`) against an isolated staging DB first, then production. It is **idempotent and non-destructive** (`validationLevel: "moderate"` preserves existing documents while validating all new/updated writes):
- Unique indexes: `users.email`, `sessions.token`, `email_otps.email`, `colleges.collegeId`, `companies.companyId`, `college_staff_memberships(userId, collegeId)`, `recruiter_memberships(userId, companyId)`, `student_college_memberships(collegeId, enrollmentNumber)` (active partial unique), `institutional_connections(collegeId, companyId)`, `drive_college_approvals(driveId, collegeId)`.
- TTL indexes: `sessions.expiresAt` (`0s`), `audit_logs.createdAt` (365 days), `auth_audit_logs.createdAt` (365 days).

## 5. Data Retention, Export & Deletion Policy

- **OTPs:** 5 min TTL (30 min verified signup grace window).
- **Password reset tokens:** 15 min TTL, single-use hashed.
- **Sessions:** Student 7d / College & Recruiter 24h / Admin 12h (plus role idle timeouts).
- **Audit logs (`audit_logs`, `auth_audit_logs`):** 365 days, PII-minimized (SHA-256 `emailDigest`, zero passwords/OTPs/tokens).
- **Self-service Export:** `GET /api/student/data-export` (rate-limited 3/hr, `private, no-store`, audited).
- **Consent Withdrawal:** `PATCH /api/student/privacy` with `{ withdrawAllConsent: true }`.
- **Self-service Account Deletion:** `DELETE /api/student/account` (requires password re-auth + `"DELETE MY ACCOUNT"` phrase; cascades across `sessions`, `notifications`, `student_college_memberships`, `shortlists`, anonymizes embedded `jobs`/`drives` applicant PII, clears cookies, deletes `users` doc, writes anonymized audit event).
