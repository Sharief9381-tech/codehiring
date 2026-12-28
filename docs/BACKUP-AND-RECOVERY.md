# Backup & Disaster Recovery Plan

> **Status:** Code-level resilience is implemented; **cloud backups and restore drills require external MongoDB Atlas configuration** by the owner.

## Recovery Objectives (Recommended Targets)
- **RPO (Recovery Point Objective):** ≤ 1 hour (Continuous Cloud Backup / Point-in-Time Restore on MongoDB Atlas M10+); up to 24 hours if using daily snapshots only.
- **RTO (Recovery Time Objective):** ≤ 2 hours for full application + database restoration.

## What Must Be Backed Up Externally
1. **MongoDB Atlas Database**
   - Enable Automated Cloud Backup (snapshots) and Point-in-Time Restore if on M10+ tier.
   - Verify backup encryption at rest is enabled (Atlas default).
   - Export periodic encrypted backups off-cluster if institutional compliance requires it.
2. **Encryption Keyring (CRITICAL — stored outside MongoDB)**
   - Back up `DATA_ENCRYPTION_KEYS` and `DATA_ENCRYPTION_ACTIVE_KEY_ID` in a secure password manager / KMS vault.
   - **Losing `DATA_ENCRYPTION_KEYS` makes any encrypted fields permanently unrecoverable.**
3. **Environment Configuration**
   - Maintain a secure offline inventory of Vercel production environment variable names and rotation dates (never commit real values to Git).
4. **Source Code & Infrastructure Config**
   - Versioned in GitHub (`origin/main`), including `vercel.json`, `next.config.mjs`, `.github/workflows/ci.yml`, and `code-executor/Dockerfile`.

## Disaster Recovery Drill Procedure (Unverified — Must Run Before Prod)
1. Provision an isolated staging MongoDB Atlas cluster or database.
2. Restore the latest snapshot to the isolated target.
3. Verify document counts across `users`, `colleges`, `companies`, `drives`, `jobs`, `applications`, and membership collections.
4. Run `GET /api/health` against a preview deployment pointing at the restored DB.
5. Verify login, RBAC scoping, student data export, and audit log reads succeed.
6. Record measured restore duration and update this document with the drill date.

## Rollback Procedure (Application Code)
1. **Immediate rollback on Vercel:** Use Vercel Dashboard → Deployments → select last known-good production deployment → **Promote to Production**.
2. **Subsystem rollback without redeploy:** Use Phase 17 kill switches (e.g., `DISABLE_AI_FEATURES=true`, `DISABLE_CODE_EXECUTION=true`, `DISABLE_FILE_UPLOADS=true`) in Vercel Environment Variables and redeploy.
3. **Database rollback:** Never run destructive downward migrations against production; restore via Atlas Point-in-Time Restore only if data corruption occurred.
