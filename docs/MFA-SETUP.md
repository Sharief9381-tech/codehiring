# Multi-Factor Authentication (MFA) & Account Security Setup (Phase 24)

Source modules: [`backend/lib/mfa.ts`](../backend/lib/mfa.ts), [`app/api/auth/mfa/route.ts`](../app/api/auth/mfa/route.ts), [`app/settings/security/page.tsx`](../app/settings/security/page.tsx)

## Library & Cryptographic Standards
- **TOTP (RFC 6238):** Powered by the maintained `otpauth` library (`SHA1`, 6 digits, 30-second window, ±1 step tolerance). No custom TOTP or cryptographic algorithms.
- **WebAuthn / Passkeys package:** `@simplewebauthn/server` is installed in `package.json`; UI passkey registration is reserved for post-domain RP ID configuration (`NEXTAUTH_URL`).
- **Recovery codes:** 8 CSPRNG one-time codes (`XXXX-XXXX`), stored exclusively as SHA-256 hashes and compared with `crypto.timingSafeEqual`.
- **At-rest secret encryption:** When `DATA_ENCRYPTION_KEYS` / `DATA_ENCRYPTION_KEY` is configured, TOTP secrets are sealed with AES-256-GCM before storage in `mfa_credentials`.

## Role Policy
- **Required:** `admin`, `super_admin`, `college`, `college_admin`, `placement_officer`, `recruiter`, `company_admin`.
- **Optional (encouraged):** `student`.
- **Safe migration:** Existing verified accounts see a clear enrollment banner on `/settings/security` rather than being hard-locked out during rollout.

## User Controls (`/settings/security`)
- Enroll authenticator app & verify 6-digit code.
- View and save one-time recovery codes (displayed once).
- Regenerate recovery codes with valid TOTP code.
- Disable MFA only after **password re-authentication**.
- View active sessions, sign out individual devices, or sign out all other devices.
- Inspect recent privacy-safe security activity (`security_events`).

## Lost-Device / Owner Lockout Recovery
1. Use a saved one-time recovery code.
2. If all recovery codes are lost, follow your verified institutional / platform owner recovery runbook using `MIGRATION_MONGODB_URI` directly on `mfa_credentials` (audit-logged manually).
