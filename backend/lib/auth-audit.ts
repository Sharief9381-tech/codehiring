/**
 * Structured authentication security audit logger.
 * Writes sanitized security events into MongoDB `auth_audit_logs`.
 *
 * NEVER logs passwords, password hashes, OTPs, session tokens, reset tokens,
 * recovery codes, or raw emails (emails are stored as SHA-256 digests only).
 */
import crypto from "crypto"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { safeLogError } from "@/backend/lib/token-security"

let authAuditFailureCount = 0

export function getAuthAuditFailureCount(): number {
  return authAuditFailureCount
}

export type AuthAuditEvent =
  | "login_success"
  | "login_failed"
  | "login_suspended"
  | "login_throttled"
  | "signup_success"
  | "signup_failed"
  | "otp_sent"
  | "otp_verified"
  | "otp_failed"
  | "otp_throttled"
  | "password_reset_requested"
  | "password_reset_completed"
  | "logout"
  | "logout_all_devices"
  | "session_expired_idle"
  | "session_superseded"
  | "email_verified"

function hashIdentifier(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== "string") return undefined
  const normalized = raw.trim().toLowerCase()
  if (!normalized) return undefined
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex").slice(0, 24)
}

export async function logAuthEvent(params: {
  event: AuthAuditEvent
  outcome: "success" | "failure" | "blocked"
  userId?: string | null
  role?: string | null
  email?: string | null
  ip?: string | null
  reason?: string | null
}): Promise<void> {
  if (!isDatabaseAvailable()) {
    authAuditFailureCount += 1
    safeLogError("auth-audit:db-unavailable", new Error("DatabaseUnavailable"))
    return
  }
  try {
    const db = await getDatabase()
    await db.collection("auth_audit_logs").insertOne({
      event: params.event,
      outcome: params.outcome,
      userId: params.userId || null,
      role: params.role || null,
      emailDigest: hashIdentifier(params.email) || null,
      ip: params.ip ? String(params.ip).slice(0, 64) : null,
      reason: params.reason ? String(params.reason).slice(0, 120) : null,
      createdAt: new Date(),
    })
  } catch (err) {
    authAuditFailureCount += 1
    safeLogError("auth-audit:write-failed", err)
  }
}
