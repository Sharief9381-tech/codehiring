# Owner Security Setup Guide (External Infrastructure)

This guide covers security controls that **must** be configured externally by the platform owner because they require third-party dashboards, DNS, or credentials.

## 1. Firewall, WAF & Bot Protection
- **Recommended:** Place custom domain behind **Cloudflare** (free/Pro tier) with WAF managed rules, TLS Strict mode, and rate limiting on `/api/auth/*`.
- **Optional Cloudflare Turnstile:**
  1. Create a Turnstile widget in Cloudflare Dashboard for your production domain.
  2. Set `TURNSTILE_SECRET_KEY` (server) and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (client if rendering widget) in Vercel.
  3. Server-side verification is already implemented in `backend/lib/anti-spam.ts`.

## 2. Database Migration for Phases 19–26
Run idempotent index creation (never inserts dummy records):
```bash
# 1. Dry-run first (read-only)
MIGRATION_MONGODB_URI="<migration-uri>" node backend/scripts/migrate-trust-safety-db.mjs

# 2. Apply indexes on staging, verify, then production
MIGRATION_MONGODB_URI="<migration-uri>" node backend/scripts/migrate-trust-safety-db.mjs --apply
```

## 3. Environment Variables for Phases 19–26 (Names Only)
| Variable | Purpose | Required |
| --- | --- | --- |
| `DATA_ENCRYPTION_KEYS` | AES-256-GCM keyring to encrypt stored TOTP MFA secrets | Strongly recommended |
| `DATA_ENCRYPTION_ACTIVE_KEY_ID` | Active key ID in keyring | Strongly recommended |
| `TURNSTILE_SECRET_KEY` | Server-side Cloudflare Turnstile bot verification | Optional |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | Optional official business support inbox shown on `/contact` | Optional |
| `SPAM_LIMIT_*_MAX` | Override anti-spam caps (OTP, conversations, messages, downloads, etc.) | Optional |
| `DISABLE_RESUME_PROCESSING` | Kill switch pausing resume AI analysis | Optional |
| `DISABLE_OUTBOUND_EMAIL` | Kill switch pausing SMTP delivery | Optional |

## 4. Founder Privacy Hygiene
- Keep personal phone numbers, WhatsApp numbers, residential addresses, and personal Gmail addresses out of source code and public DNS/WHOIS records (enable WHOIS privacy at your registrar).
- Route user enquiries through `/support` (`TKT-*` tickets) and `/safety`.

## 5. Passkeys / WebAuthn Domain Readiness
- Once your final production custom domain is live (`NEXTAUTH_URL`), configure matching RP ID & origin before enabling passkey creation prompts via `@simplewebauthn/server`.
- Keep recovery codes and `DATA_ENCRYPTION_KEYS` backed up offline outside MongoDB.
