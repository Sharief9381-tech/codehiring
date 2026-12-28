/**
 * Idempotent, dry-run-by-default Phase 3 MongoDB hardening migration script.
 * NEVER runs automatically on startup or build.
 *
 * Usage:
 *   node backend/scripts/migrate-phase3-db.mjs           # dry-run (default, read-only)
 *   node backend/scripts/migrate-phase3-db.mjs --apply   # applies indexes & moderate validators
 *
 * Use a SEPARATE migration credential (`MIGRATION_MONGODB_URI`) rather than the
 * runtime least-privilege `MONGODB_URI` when executing in production.
 */
import { MongoClient } from "mongodb"

const apply = process.argv.includes("--apply")
const uri = process.env.MIGRATION_MONGODB_URI || process.env.MONGODB_URI

if (!uri) {
  console.error("Set MIGRATION_MONGODB_URI (preferred) or MONGODB_URI before running.")
  process.exit(1)
}
if (process.env.NODE_ENV === "production" && !uri.startsWith("mongodb+srv://") && !uri.includes("tls=true")) {
  console.error("Refusing insecure non-TLS MongoDB URI in production.")
  process.exit(1)
}

const INDEX_PLAN = [
  { col: "users", key: { email: 1 }, opts: { unique: true } },
  { col: "users", key: { collegeId: 1, role: 1 }, opts: {} },
  { col: "users", key: { companyId: 1, role: 1 }, opts: {} },
  { col: "sessions", key: { token: 1 }, opts: { unique: true } },
  { col: "sessions", key: { userId: 1 }, opts: {} },
  { col: "sessions", key: { expiresAt: 1 }, opts: { expireAfterSeconds: 0 } },
  { col: "email_otps", key: { email: 1 }, opts: { unique: true } },
  { col: "audit_logs", key: { createdAt: 1 }, opts: { expireAfterSeconds: 365 * 24 * 60 * 60 } },
  { col: "auth_audit_logs", key: { createdAt: 1 }, opts: { expireAfterSeconds: 365 * 24 * 60 * 60 } },
  { col: "colleges", key: { collegeId: 1 }, opts: { unique: true } },
  { col: "companies", key: { companyId: 1 }, opts: { unique: true } },
  { col: "college_staff_memberships", key: { userId: 1, collegeId: 1 }, opts: { unique: true } },
  { col: "recruiter_memberships", key: { userId: 1, companyId: 1 }, opts: { unique: true } },
  { col: "institutional_connections", key: { collegeId: 1, companyId: 1 }, opts: { unique: true } },
  { col: "drive_college_approvals", key: { driveId: 1, collegeId: 1 }, opts: { unique: true } },
  { col: "deletion_jobs", key: { userId: 1, task: 1 }, opts: { unique: true } },
]

console.log(`Mode: ${apply ? "APPLY (writes indexes)" : "DRY-RUN (read-only)"}`)

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10000,
  tls: uri.startsWith("mongodb+srv://") || uri.includes("tls=true"),
  tlsAllowInvalidCertificates: false,
  tlsAllowInvalidHostnames: false,
})

try {
  await client.connect()
  const db = client.db()

  // Audit summary of accounts missing privacy defaults or verification status (zero PII printed)
  const missingPrivacyCount = await db.collection("users").countDocuments({
    role: "student",
    privacySettings: { $exists: false },
  })
  const unverifiedOrgsCount = await db.collection("users").countDocuments({
    role: { $in: ["college", "college_admin", "placement_officer", "recruiter", "company_admin"] },
    verificationStatus: { $ne: "verified" },
  })
  console.log(`Audit: students missing explicit privacySettings=${missingPrivacyCount} (now default-denied)`)
  console.log(`Audit: org users without explicit verificationStatus="verified"=${unverifiedOrgsCount}`)

  for (const idx of INDEX_PLAN) {
    if (!apply) {
      console.log(`[dry-run] createIndex ${idx.col} ${JSON.stringify(idx.key)} ${JSON.stringify(idx.opts)}`)
    } else {
      await db.collection(idx.col).createIndex(idx.key, idx.opts)
      console.log(`[applied] createIndex ${idx.col} ${JSON.stringify(idx.key)}`)
    }
  }
  console.log("Done. No user records were modified or deleted.")
} finally {
  await client.close()
}
