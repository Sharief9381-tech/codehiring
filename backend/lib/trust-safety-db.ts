/**
 * Phases 19–26 — Shared MongoDB Trust & Safety Helpers.
 * Reuses existing database connection, PII redaction, and safe logging.
 */
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { redactPII, safeLogError } from "@/backend/lib/token-security"
import {
  TRUST_SAFETY_COLLECTIONS,
  generateReferenceId,
  type AlertSeverity,
} from "@/backend/lib/trust-safety-collections"

/**
 * Checks whether either user has blocked the other (symmetric interaction block).
 * Returns false only when DB confirms no active block exists.
 */
export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  if (!userA || !userB || userA === userB) return false
  if (!isDatabaseAvailable()) return false
  try {
    const db = await getDatabase()
    const doc = await db.collection(TRUST_SAFETY_COLLECTIONS.userBlocks).findOne(
      {
        $or: [
          { blockerId: userA, blockedId: userB, active: true },
          { blockerId: userB, blockedId: userA, active: true },
        ],
      },
      { projection: { _id: 1 } },
    )
    return Boolean(doc)
  } catch (err) {
    safeLogError("trust-safety:isBlockedBetween", err)
    // Fail-closed: prevent unsolicited interaction if block state cannot be confirmed
    return true
  }
}

export async function listBlockedUserIds(userId: string): Promise<Set<string>> {
  const out = new Set<string>()
  if (!userId || !isDatabaseAvailable()) return out
  try {
    const db = await getDatabase()
    const rows = await db
      .collection(TRUST_SAFETY_COLLECTIONS.userBlocks)
      .find(
        {
          active: true,
          $or: [{ blockerId: userId }, { blockedId: userId }],
        },
        { projection: { blockerId: 1, blockedId: 1 } },
      )
      .limit(500)
      .toArray()
    for (const r of rows) {
      if (String(r.blockerId) === userId) out.add(String(r.blockedId))
      if (String(r.blockedId) === userId) out.add(String(r.blockerId))
    }
  } catch (err) {
    safeLogError("trust-safety:listBlockedUserIds", err)
  }
  return out
}

/**
 * Checks if a user currently has an active messaging or posting restriction.
 */
export async function getUserModerationRestriction(
  userId: string,
): Promise<{ restrictedMessaging: boolean; restrictedPosting: boolean; suspended: boolean; reason?: string }> {
  if (!userId || !isDatabaseAvailable()) {
    return { restrictedMessaging: false, restrictedPosting: false, suspended: false }
  }
  try {
    const db = await getDatabase()
    const now = new Date()
    const active = await db
      .collection(TRUST_SAFETY_COLLECTIONS.moderationActions)
      .find({
        targetUserId: userId,
        active: true,
        actionType: { $in: ["restrict_messaging", "restrict_posting", "suspend_account"] },
        $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
      })
      .toArray()
    const types = new Set(active.map((a) => String(a.actionType)))
    return {
      restrictedMessaging: types.has("restrict_messaging") || types.has("suspend_account"),
      restrictedPosting: types.has("restrict_posting") || types.has("suspend_account"),
      suspended: types.has("suspend_account"),
      reason: active[0]?.reason ? String(active[0].reason) : undefined,
    }
  } catch (err) {
    safeLogError("trust-safety:getUserModerationRestriction", err)
    return { restrictedMessaging: false, restrictedPosting: false, suspended: false }
  }
}

/**
 * Phase 26 — Records a privacy-safe security event and optionally opens an operational safety alert.
 * Never stores passwords, OTPs, session tokens, or raw resume contents.
 */
export async function recordSecurityEvent(params: {
  userId?: string | null
  actorRole?: string | null
  eventType: string
  severity: AlertSeverity
  summary: string
  requestId?: string | null
  meta?: Record<string, unknown>
  createAlert?: boolean
}): Promise<void> {
  if (!isDatabaseAvailable()) return
  try {
    const db = await getDatabase()
    const now = new Date()
    const safeMeta = params.meta ? redactPII(params.meta) : {}
    await db.collection(TRUST_SAFETY_COLLECTIONS.securityEvents).insertOne({
      userId: params.userId ?? null,
      actorRole: params.actorRole ?? null,
      eventType: params.eventType,
      severity: params.severity,
      summary: String(params.summary).slice(0, 280),
      requestId: params.requestId ?? null,
      meta: safeMeta,
      createdAt: now,
    })

    const shouldAlert =
      params.createAlert ?? (params.severity === "high" || params.severity === "critical")
    if (shouldAlert) {
      await db.collection(TRUST_SAFETY_COLLECTIONS.safetyAlerts).insertOne({
        alertId: generateReferenceId("ALT"),
        eventType: params.eventType,
        severity: params.severity,
        summary: String(params.summary).slice(0, 280),
        userId: params.userId ?? null,
        status: "open",
        createdAt: now,
        updatedAt: now,
      })
    }
  } catch (err) {
    safeLogError("trust-safety:recordSecurityEvent", err)
  }
}
