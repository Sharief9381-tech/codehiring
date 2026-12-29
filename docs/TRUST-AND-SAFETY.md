# CodeHiring — Trust & Safety Architecture (Phases 19–26)

This document summarizes CodeHiring's real-data-only Trust & Safety controls implemented across students, colleges, recruiters, administrators, and platform owners.

## Core Safeguards
- **Phase 19 (Anti-Spam & Bot Protection):** Centralized rate limits, progressive cooldowns, duplicate message fingerprinting, notification deduplication, link inspection, and optional server-side Cloudflare Turnstile verification (`backend/lib/anti-spam.ts`).
- **Phase 20 (Contact Privacy & Consent):** All personal contact details are private by default (`false`). Recipient-specific, purpose-specific, expiring consent grants with withdrawal & history (`/student/settings/privacy`, `/api/safety/contact-permissions`, `backend/lib/contact-privacy.ts`).
- **Phase 21 (Secure In-Platform Messaging):** TLS in transit and access-controlled MongoDB storage (explicitly **not** end-to-end encrypted). Supports requests, accept/reject, archive, mute, search, safety warnings, blocks, and reports (`/messages`, `/api/safety/messages`).
- **Phase 22 (Fake Recruiter & Job Scam Prevention):** Context-aware moderation rules (`backend/lib/recruitment-safety.ts`) integrated into job creation and messaging. Never permanently suspends accounts from keyword matches alone.
- **Phase 23 (Block, Report & Moderation):** Symmetric blocking that revokes future contact permissions, confidential `RPT-*` abuse reporting, and appeals (`/api/safety/blocks`, `/api/safety/reports`, `/api/safety/appeals`).
- **Phase 24 (MFA & Account Protection):** Standards-based TOTP via `otpauth` (RFC 6238), SHA-256 hashed single-use recovery codes, password-reauthenticated disable, active session revocation, and security activity feed (`/settings/security`, `/api/auth/mfa`).
- **Phase 25 (Admin Trust & Safety Console):** Real DB-backed enterprise dashboard (`/admin/trust-safety`, `/api/admin/trust-safety`) with 10 tabs and mandatory confirmation + recorded reason for moderation actions.
- **Phase 26 (Monitoring & Incident Response):** Privacy-safe security events, configurable alert severities (`informational` → `critical`), operational kill switches, and verified India safety resources (`/safety`).

## Founder & Support Contact Protection
- Hardcoded personal emails/phone numbers are intentionally excluded from public pages.
- Users contact CodeHiring through tracked support tickets (`/support`, `/api/support/tickets`).
- Optional public business inbox is read exclusively from `NEXT_PUBLIC_SUPPORT_EMAIL`.

> **Important:** No software platform can guarantee complete security. See [OWNER-SECURITY-SETUP.md](./OWNER-SECURITY-SETUP.md) for external firewall, bot-protection, monitoring, and backup steps.
