/**
 * Safe, READ-ONLY (dry-run by default) Database Synthetic Data Audit Script.
 *
 * Inspects collection-level record counts and explicitly marked synthetic/demo records
 * (`isDemo: true`, `isMock: true`, `isSample: true`, `synthetic: true`).
 * NEVER deletes records automatically and NEVER flags legitimate users by name/email pattern.
 *
 * Usage (requires an explicit backup before any manual cleanup):
 *   MIGRATION_MONGODB_URI="<uri>" node backend/scripts/audit-synthetic-data.mjs
 */
import { MongoClient } from "mongodb"

const uri = process.env.MIGRATION_MONGODB_URI || process.env.MONGODB_URI
if (!uri) {
  console.error("Set MIGRATION_MONGODB_URI or MONGODB_URI to run this read-only audit.")
  process.exit(1)
}
if (process.env.NODE_ENV === "production" && !uri.startsWith("mongodb+srv://") && !uri.includes("tls=true")) {
  console.error("Refusing non-TLS MongoDB connection in production.")
  process.exit(1)
}

const BUSINESS_COLLECTIONS = [
  "users",
  "colleges",
  "companies",
  "student_college_memberships",
  "college_staff_memberships",
  "recruiter_memberships",
  "jobs",
  "drives",
  "applications",
  "institutional_connections",
  "placement_outcomes",
  "notifications",
  "abuse_reports",
  "support_tickets",
  "conversations",
  "messages",
  "security_events",
  "audit_logs",
]

const SYNTHETIC_MARKER_QUERY = {
  $or: [
    { isDemo: true },
    { isMock: true },
    { isSample: true },
    { synthetic: true },
  ],
}

console.log("MODE: DRY-RUN READ-ONLY AUDIT (no records will be modified or deleted)")
console.log("NOTE: Always take a verified MongoDB Atlas backup before manually deleting any flagged records.\n")

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10_000,
  tls: uri.startsWith("mongodb+srv://") || uri.includes("tls=true"),
  tlsAllowInvalidCertificates: false,
  tlsAllowInvalidHostnames: false,
})

try {
  await client.connect()
  const db = client.db()
  const report = []

  for (const name of BUSINESS_COLLECTIONS) {
    const col = db.collection(name)
    const total = await col.countDocuments()
    const flaggedSynthetic = total > 0 ? await col.countDocuments(SYNTHETIC_MARKER_QUERY) : 0
    report.push({ collection: name, total, flaggedSynthetic })
  }

  console.log(JSON.stringify({ auditedAt: new Date().toISOString(), mode: "dry-run-read-only", collections: report }, null, 2))
} finally {
  await client.close()
}
