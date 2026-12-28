# Monitoring, Logging & Alerting Guide

## What Is Implemented in Code
1. **Structured Privacy-Safe Logger (`backend/lib/logger.ts`)**
   - Emits JSON lines containing `timestamp`, `level`, `service` (`"codehiring-web"`), `category`, `requestId`, `message`, and redacted `meta`.
   - Automatically redacts `password`, `token`, `sessionToken`, `resetToken`, `otp`, `cookie`, `authorization`, `apiKey`, `secret`, `clientSecret`, `resumeFile`, `dataUri`, `email`, `phone`, `rollNumber`, and `stdin`.
2. **Correlation IDs (`middleware.ts`)**
   - Propagates / generates `x-request-id` across API requests to trace incidents end-to-end.
3. **Readiness Endpoint (`GET /api/health`)**
   - Reports database connectivity, `executorConfigured`, `emailConfigured`, `encryptionConfigured`, operational `features` snapshot, and in-process `auditFailures` counter.
   - Configured with `Cache-Control: no-store`.
4. **Access Audit Log (`backend/lib/access-audit.ts`)**
   - Records sensitive reads, permission denials, verification transitions, and membership changes in `audit_logs`.

## External Monitoring Still Required (Manual Setup)
Because external SaaS monitoring accounts are not configured inside the repository, the owner must set up:
1. **Uptime Check:** Poll `https://<prod-domain>/api/health` every 1–5 minutes using UptimeRobot, Better Stack, or Vercel Monitoring. Alert on non-200 status or `auditFailures > 0`.
2. **Error Tracking:** Optionally wire Sentry (or Vercel Log Drains → Datadog / Axiom / Better Stack) with PII scrubbing enabled.
3. **MongoDB Atlas Alerts:** Enable alerts for:
   - Connections > 80% of tier limit
   - CPU / Disk utilization > 80%
   - Replication lag or primary failover
   - Backup failures
4. **Alert Thresholds to Configure:**
   - HTTP 5xx rate > 2% over 5 minutes
   - HTTP 429 spike on `/api/auth/login` or `/api/auth/otp` (credential stuffing / OTP bombing)
   - Daily AI / code-execution quota exhaustion warnings
   - Cron job failures (`/api/cron/generate-blog`, `/api/cron/add-daily-problem`)
