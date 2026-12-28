/**
 * Centralized Phase 2 Authorization & Access Audit Logger with failure monitoring.
 *
 * Writes append-only, sanitized security/access records into `audit_logs`.
 * NEVER stores passwords, tokens, OTPs, or unnecessary personal information.
 * Failures are counted and logged safely (never silently swallowed).
 */
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
import { redactPII, safeLogError } from "@/backend/lib/token-security"

let auditFailureCount = 0

export function getAccessAuditFailureCount(): number {
  return auditFailureCount
}

export interface AccessAuditEntry {
  actorId: string
  actorRole: string
  organizationId?: string | null
  action: string
  entityType:
    | "college"
    | "company"
    | "recruiter_membership"
    | "student_membership"
    | "verification_request"
    | "institutional_connection"
    | "drive_college_approval"
    | "placement_outcome"
    | "user"
    | "student"
    | "resume"
    | "job"
    | "drive"
    | "report"
    | "peer_comparison"
    | "route"
  entityId: string
  outcome: "allowed" | "denied"
  reason?: string
  metadata?: Record<string, unknown>
}

export async function logAccessEvent(entry: AccessAuditEntry): Promise<boolean> {
  if (!isDatabaseAvailable()) {
    auditFailureCount += 1
    safeLogError("access-audit:db-unavailable", new Error("DatabaseUnavailable"))
    return false
  }
  try {
    const db = await getDatabase()
    await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).insertOne({
      actorId: String(entry.actorId || "anonymous"),
      actorRole: String(entry.actorRole || "unknown"),
      organizationId: entry.organizationId ? String(entry.organizationId) : null,
      action: String(entry.action).slice(0, 120),
      entityType: entry.entityType,
      entityId: String(entry.entityId || "").slice(0, 120),
      outcome: entry.outcome,
      reason: String(entry.reason ?? "").trim().slice(0, 240),
      metadata: redactPII((entry.metadata ?? {}) as Record<string, any>),
      createdAt: new Date(),
    })
    return true
  } catch (err) {
    auditFailureCount += 1
    safeLogError("access-audit:write-failed", err)
    return false
  }
}
