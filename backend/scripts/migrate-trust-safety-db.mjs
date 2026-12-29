/**
 * Idempotent, dry-run-by-default Phases 19–26 Trust & Safety MongoDB Migration.
 * NEVER inserts dummy/synthetic records.
 *
 * Usage:
 *   node backend/scripts/migrate-trust-safety-db.mjs           # dry-run (read-only)
 *   node backend/scripts/migrate-trust-safety-db.mjs --apply   # creates indexes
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
  { col: "user_blocks", key: { blockerId: 1, blockedId: 1 }, opts: { unique: true } },
  { col: "user_blocks", key: { blockedId: 1, active: 1 }, opts: {} },
  { col: "abuse_reports", key: { reportRef: 1 }, opts: { unique: true } },
  { col: "abuse_reports", key: { reporterId: 1, createdAt: -1 }, opts: {} },
  { col: "abuse_reports", key: { status: 1, priority: -1, createdAt: -1 }, opts: {} },
  { col: "abuse_reports", key: { targetEntityId: 1, targetEntityType: 1 }, opts: {} },
  { col: "moderation_actions", key: { targetUserId: 1, active: 1, actionType: 1 }, opts: {} },
  { col: "moderation_actions", key: { reportRef: 1, createdAt: -1 }, opts: {} },
  { col: "moderation_appeals", key: { appealId: 1 }, opts: { unique: true } },
  { col: "moderation_appeals", key: { appellantId: 1, createdAt: -1 }, opts: {} },
  { col: "contact_permissions", key: { studentId: 1, recipientId: 1 }, opts: { unique: true } },
  { col: "contact_permissions", key: { recipientId: 1, status: 1 }, opts: {} },
  { col: "contact_permissions", key: { expiresAt: 1 }, opts: {} },
  { col: "consent_history", key: { studentId: 1, createdAt: -1 }, opts: {} },
  { col: "conversations", key: { conversationId: 1 }, opts: { unique: true } },
  { col: "conversations", key: { participants: 1, updatedAt: -1 }, opts: {} },
  { col: "messages", key: { conversationId: 1, createdAt: 1 }, opts: {} },
  { col: "messages", key: { senderId: 1, createdAt: -1 }, opts: {} },
  { col: "message_requests", key: { fromUserId: 1, toUserId: 1 }, opts: { unique: true } },
  { col: "security_events", key: { userId: 1, createdAt: -1 }, opts: {} },
  { col: "security_events", key: { createdAt: 1 }, opts: { expireAfterSeconds: 180 * 24 * 60 * 60 } },
  { col: "safety_alerts", key: { alertId: 1 }, opts: { unique: true } },
  { col: "safety_alerts", key: { status: 1, severity: -1, createdAt: -1 }, opts: {} },
  { col: "mfa_credentials", key: { userId: 1 }, opts: { unique: true } },
  { col: "support_tickets", key: { ticketRef: 1 }, opts: { unique: true } },
  { col: "support_tickets", key: { userId: 1, createdAt: -1 }, opts: {} },
  { col: "notification_preferences", key: { userId: 1 }, opts: { unique: true } },
  { col: "spam_fingerprints", key: { fingerprint: 1 }, opts: { unique: true } },
  { col: "spam_fingerprints", key: { expiresAt: 1 }, opts: { expireAfterSeconds: 0 } },
]

console.log(`Mode: ${apply ? "APPLY (creates indexes)" : "DRY-RUN (read-only)"}`)
const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10_000,
  tls: uri.startsWith("mongodb+srv://") || uri.includes("tls=true"),
  tlsAllowInvalidCertificates: false,
  tlsAllowInvalidHostnames: false,
})

try {
  await client.connect()
  const db = client.db()
  for (const idx of INDEX_PLAN) {
    if (apply) {
      await db.collection(idx.col).createIndex(idx.key, idx.opts)
      console.log(`APPLIED index ${idx.col} ${JSON.stringify(idx.key)}`)
    } else {
      console.log(`PLAN index ${idx.col} ${JSON.stringify(idx.key)} ${JSON.stringify(idx.opts)}`)
    }
  }
  console.log(`Done. Total planned indexes: ${INDEX_PLAN.length}`)
} finally {
  await client.close()
}
