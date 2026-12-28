# Infrastructure Costs & Tier Planning

> Estimates below are planning ranges only (verify current vendor pricing before purchasing).

## Core Services
| Service | Staging / Small Pilot | Early Production (1–5 Colleges) | Growth (10+ Colleges) |
| --- | --- | --- | --- |
| **Vercel** | Hobby (free, non-commercial limits) or Pro (~$20/seat/mo) | **Pro recommended** (~$20/seat/mo — supports `maxDuration` up to 60s+, commercial use, preview isolation) | Pro + usage-based bandwidth/function overages |
| **MongoDB Atlas** | M0 (shared, no PITR backups) | **M10 dedicated recommended** (~$57+/mo — VPC peering, automated backups, PITR, dedicated RAM) | M20/M30 as active users & indexes grow |
| **Code Executor Host** | Local Docker / Fly.io small VM | Dedicated isolated VM / container host (Fly.io / Railway / AWS ECS / Hetzner, ~$5–$25/mo) | Auto-scaled worker pool with strict cgroups/seccomp |
| **Transactional Email (Resend)** | Free tier (low daily cap) | Pro (~$20/mo) with verified custom domain SPF/DKIM/DMARC | Volume tier |
| **AI Providers (Groq / OpenAI / Gemini)** | Free/pay-as-you-go dev keys | Bounded via `DAILY_QUOTA_AI_CHAT` & `DAILY_QUOTA_AI_REQUEST` | Monitor token spend weekly |
| **File Storage (future migration)** | Currently stored in MongoDB `users.resumeFile` (5 MB max) | Move to S3 / Cloudflare R2 (~$1–$5/mo) before large student scale | S3 / R2 with signed URLs & ClamAV scan |
| **Monitoring / Uptime** | Free tier (UptimeRobot / Better Stack) | Free–$25/mo for alerts & log drain | Team tier + Sentry |

## Cost-Control Protections Already Implemented
- Per-minute fail-closed rate limits (`rate-limit-policy.ts`).
- Daily UTC resource quotas (`DAILY_QUOTA_AI_CHAT`, `DAILY_QUOTA_CODE_EXEC`, `DAILY_QUOTA_AI_REQUEST`, `DAILY_QUOTA_REPORT_GENERATE`).
- Distributed concurrency leases (`distributed-lease.ts`) preventing parallel burst abuse.
- Operational kill switches (`DISABLE_AI_FEATURES`, `DISABLE_CODE_EXECUTION`, `DISABLE_EXTERNAL_SYNC`) to halt spend immediately if a spike occurs.
