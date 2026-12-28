# Deployment Guide

## 1. Prerequisites
- GitHub repository connected to Vercel (Node.js 22).
- MongoDB Atlas cluster (replica set required for atomic account deletion transactions).
- Dedicated isolated staging database (separate from production for Preview deployments).
- Resend API key for OTP and password-reset emails.
- Isolated `code-executor` host with `EXECUTOR_URL` and 32+ char `EXECUTOR_SECRET`.

## 2. Step-by-Step Production Rollout
1. Configure all required env vars in **Vercel → Settings → Environment Variables** (see [ENVIRONMENT-CONFIGURATION.md](./ENVIRONMENT-CONFIGURATION.md)). Scope Preview deployments to staging credentials.
2. Run the dry-run DB migration from a trusted workstation using `MIGRATION_MONGODB_URI`:
   - `node backend/scripts/migrate-phase3-db.mjs` (inspect counts — read-only)
   - `node backend/scripts/migrate-phase3-db.mjs --apply` (creates unique & TTL indexes non-destructively)
3. Verify CI passes on `main` (`npm ci`, `npm run typecheck`, `npm test`, `npm run build`, executor Dockerfile build).
4. Promote deployment on Vercel and probe `GET /api/health` (expect HTTP `200`, `checks.database: "connected"`, `auditFailures: 0`).
5. Smoke-test student signup/OTP, login, privacy toggles, college/recruiter verified access, and code execution.

## 3. Rollback
Revert to the previous Vercel Production deployment via **Deployments → Instant Rollback**. Schema validators use `validationLevel: "moderate"`, so code rollbacks remain compatible with existing documents.
