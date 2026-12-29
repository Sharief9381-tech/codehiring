# Anti-Spam & Bot Protection Policy (Phase 19)

Source module: [`backend/lib/anti-spam.ts`](../backend/lib/anti-spam.ts)

## Configurable Starting Limits
All limits can be overridden via `SPAM_LIMIT_<CATEGORY_UPPER>_MAX` environment variables without code changes.

| Category | Default Limit | Window | Cooldown | Scope |
| --- | --- | --- | --- | --- |
| OTP requests | 3 | 15 minutes | 60s | Recipient |
| Password recovery | 3 | 1 hour | 60s | Recipient |
| Registration | 5 | 1 hour | 60s | IP |
| Login | 5 | 15 minutes | 30s | IP + Account |
| Contact form | 5 | 24 hours | 60s | IP |
| Recruiter connection requests | 20 | 24 hours | 5s | User |
| New conversations | 20 | 24 hours | 5s | User |
| Messages per conversation | 10 | 1 minute | 2s | Conversation |
| Contact info requests | 5 | 24 hours | 10s | User |
| Resume downloads | 20 | 24 hours | 2s | User |
| Job publishing | 10 | 1 hour | 30s | Org |
| Interview invitations | 30 | 24 hours | 5s | Org |
| Candidate searches | 30 | 1 minute | 2s | User |
| Support tickets | 5 | 24 hours | 60s | User |
| Abuse reports | 10 | 24 hours | 15s | User |

## Additional Abuse Defenses
- **Campus Wi-Fi fairness:** Per-user, per-recipient, per-conversation, and per-org scopes avoid blocking entire colleges sharing one NAT IP.
- **Duplicate message detection:** SHA-256 normalized fingerprints stored in TTL-expiring `spam_fingerprints` (5-minute window).
- **Progressive cooldowns:** `15s → 60s → 5m → 15m → 1h`.
- **Notification deduplication:** Deterministic bucket keys prevent notification storms.
- **Cloudflare Turnstile (optional):** Set `TURNSTILE_SECRET_KEY` to enforce server-side verification (`https://challenges.cloudflare.com/turnstile/v0/siteverify`). When unset, legitimate flows remain accessible.
