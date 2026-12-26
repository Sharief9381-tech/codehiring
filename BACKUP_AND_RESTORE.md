# Backup and Restore Guide

## Recommended Targets
- **Backups:** Daily automated snapshots (MongoDB Atlas Continuous/Scheduled Backup or daily `mongodump` cron to encrypted object storage)
- **Retention:** 7 daily, 4 weekly, 3 monthly snapshots
- **Verification:** Test restoring into a disposable staging database at least once per month

## Manual Backup (`mongodump`)
```bash
export MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
mongodump --uri="$MONGODB_URI" --archive="codehiring-${STAMP}.gz" --gzip
```
Store the `.gz` archive encrypted at rest outside the application repo and server disk. Never commit backups to git.

## Restore to a Staging/Disposable Database (Test First)
```bash
export RESTORE_URI="mongodb://127.0.0.1:27017/codehiring_restore_test"
mongorestore --uri="$RESTORE_URI" --archive="codehiring-<STAMP>.gz" --gzip --drop
```
Verify key collection counts (`users`, `drives`, `jobs`, `assessment_history`, `blogs`) and smoke-test login before promoting any restore.

## Restore Indexes After Fresh Restore
```bash
MONGODB_URI="$RESTORE_URI" node backend/scripts/setup-indexes.mjs
```

## Notes
- `sessions`, `rate_limits`, `email_otps`, and `questions_cache` are ephemeral TTL collections and do not need to be restored.
- Keep `NEXTAUTH_SECRET`, `CRON_SECRET`, and `EXECUTOR_SECRET` backed up separately in your password manager / hosting vault (never inside the database dump).
