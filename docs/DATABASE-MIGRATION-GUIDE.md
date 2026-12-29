# Database Migration Guide (Phase 42.2)

All migration and audit scripts are **idempotent** and **dry-run (read-only) by default**. Always take a verified MongoDB Atlas snapshot before passing `--apply`. Use a separate `MIGRATION_MONGODB_URI` credential rather than the least-privilege runtime `MONGODB_URI`.

## Recommended Execution Order (Staging First, Then Production)
1. **Read-only synthetic-data audit:**
   ```bash
   MIGRATION_MONGODB_URI="<uri>" node backend/scripts/audit-synthetic-data.mjs
   ```
2. **Phase 3 core indexes & schema validators:**
   ```bash
   MIGRATION_MONGODB_URI="<uri>" node backend/scripts/migrate-phase3-db.mjs
   MIGRATION_MONGODB_URI="<uri>" node backend/scripts/migrate-phase3-db.mjs --apply
   ```
3. **Phases 19–26 Trust & Safety indexes:**
   ```bash
   MIGRATION_MONGODB_URI="<uri>" node backend/scripts/migrate-trust-safety-db.mjs
   MIGRATION_MONGODB_URI="<uri>" node backend/scripts/migrate-trust-safety-db.mjs --apply
   ```

## Rollback Strategy
- Never run destructive downward migrations in production.
- Restore from MongoDB Atlas Point-in-Time Restore snapshot if data corruption ever occurs.
- Application code rolls back via Vercel Deployment Promotion or Phase 17/26 kill switches (`DISABLE_*`).
