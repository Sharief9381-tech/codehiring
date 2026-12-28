# Environment Configuration

All secrets stay strictly server-side (no `NEXT_PUBLIC_` prefix for credentials). Never commit `.env` or `.env.local` (ignored by `.gitignore`).

| Variable | Scope | Required | Purpose |
|---|---|---|---|
| `MONGODB_URI` | Server | Yes (prod) | Least-privilege runtime Atlas URI (`readWrite` on app DB only; must use `mongodb+srv://` or `?tls=true`) |
| `MIGRATION_MONGODB_URI` | CLI only | Migration | Separate elevated DB credential used exclusively when running migration scripts |
| `NEXTAUTH_SECRET` | Server | Yes (prod) | Application secret (32+ random chars) |
| `NEXTAUTH_URL` | Server | Yes (prod) | Canonical HTTPS origin (e.g., `https://codehiring.vercel.app`) |
| `RESEND_API_KEY` | Server | Yes (prod) | OTP and password reset/notification email delivery |
| `CRON_SECRET` | Server | Yes (cron) | Bearer token for `/api/cron/*` (32+ chars; fails closed when unset) |
| `EXECUTOR_URL` | Server | Yes (code exec) | HTTPS base URL of isolated code-executor service |
| `EXECUTOR_SECRET` | Server | Yes (code exec) | Shared Bearer secret (32+ chars) for executor auth |
| `DATA_ENCRYPTION_KEYS` | Server | Recommended | JSON keyring for AES-256-GCM field encryption outside MongoDB |
| `DATA_ENCRYPTION_ACTIVE_KEY_ID` | Server | Recommended | Active key ID in `DATA_ENCRYPTION_KEYS` for zero-downtime rotation |
| `ALLOWED_ORIGINS` | Server | Optional | Explicit comma-separated trusted origins (never `*`) |
| `GROQ_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` | Server | Optional (AI) | Server-only AI provider keys |
| `RATE_LIMIT_<CATEGORY>_MAX` | Server | Optional | Override default per-window rate limit counts |
| `DAILY_QUOTA_<CATEGORY>` | Server | Optional | Override UTC daily quotas (`AI_CHAT`, `CODE_EXEC`, `AI_REQUEST`, `REPORT_GENERATE`) |
| `MALWARE_SCANNER_URL` | Server | Optional | External document scanner URL (unset = files marked `not_scanned`) |
| `DISABLE_*` | Server | Optional | Kill switches (`AI_FEATURES`, `CODE_EXECUTION`, `FILE_UPLOADS`, `BULK_EXPORTS`, `EXTERNAL_SYNC`, `OUTBOUND_EMAIL`, `NEW_REGISTRATIONS`, `JOB_PUBLISHING`) |

## Credential Rotation
Rotate secrets every 90 days or immediately on suspected exposure: generate with `openssl rand -hex 32`, update Vercel env vars, redeploy, and revoke old keys at the provider. For `DATA_ENCRYPTION_KEYS`, follow the zero-downtime dual-key rotation steps in [PHASE3-DATA-SECURITY.md](./PHASE3-DATA-SECURITY.md).
