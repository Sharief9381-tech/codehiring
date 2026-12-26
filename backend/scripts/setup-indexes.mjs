/**
 * Creates recommended MongoDB indexes for performance and TTL cleanup.
 * Safe and idempotent to re-run. Never modifies user data.
 *
 * Usage:
 *   MONGODB_URI="mongodb://..." node backend/scripts/setup-indexes.mjs
 */
import { MongoClient } from "mongodb"

const uri = process.env.MONGODB_URI?.trim()
if (!uri) {
  console.error("Error: MONGODB_URI environment variable is required.")
  process.exit(1)
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 })

try {
  await client.connect()
  const db = client.db()

  const specs = [
    ["users", { email: 1 }, { unique: true, name: "users_email_unique" }],
    ["users", { role: 1, collegeCode: 1 }, { name: "users_role_college" }],
    ["users", { resetTokenHash: 1 }, { sparse: true, name: "users_reset_token_hash" }],
    ["users", { emailVerificationTokenHash: 1 }, { sparse: true, name: "users_verify_token_hash" }],
    ["sessions", { token: 1 }, { unique: true, name: "sessions_token_unique" }],
    ["sessions", { userId: 1 }, { name: "sessions_user_id" }],
    ["sessions", { expiresAt: 1 }, { expireAfterSeconds: 0, name: "sessions_expires_ttl" }],
    ["email_otps", { email: 1 }, { unique: true, name: "email_otps_email_unique" }],
    ["email_otps", { otpExpires: 1 }, { expireAfterSeconds: 0, name: "email_otps_expires_ttl" }],
    ["rate_limits", { expiresAt: 1 }, { expireAfterSeconds: 0, name: "rate_limits_expires_ttl" }],
    ["drives", { recruiterId: 1, createdAt: -1 }, { name: "drives_recruiter_created" }],
    ["drives", { status: 1, createdAt: -1 }, { name: "drives_status_created" }],
    ["jobs", { recruiterId: 1, status: 1 }, { name: "jobs_recruiter_status" }],
    ["jobs", { status: 1, createdAt: -1 }, { name: "jobs_status_created" }],
    ["assessment_history", { userId: 1, completedAt: -1 }, { name: "assessment_history_user_date" }],
    ["questions_cache", { createdAt: 1 }, { expireAfterSeconds: 86400, name: "questions_cache_ttl" }],
  ]

  for (const [col, keys, opts] of specs) {
    await db.collection(col).createIndex(keys, opts)
    console.log(`OK ${col}.${opts.name}`)
  }

  console.log("All indexes verified.")
} finally {
  await client.close()
}
