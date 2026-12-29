/**
 * Idempotent index creation for Phases 19–26 Trust & Safety collections.
 * Safe to run repeatedly; never inserts synthetic/demo records.
 */
import type { Db } from "mongodb"
import { TRUST_SAFETY_COLLECTIONS } from "../trust-safety-collections"

export async function ensureTrustSafetyIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection(TRUST_SAFETY_COLLECTIONS.userBlocks).createIndexes([
      { key: { blockerId: 1, blockedId: 1 }, unique: true },
      { key: { blockedId: 1, active: 1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.abuseReports).createIndexes([
      { key: { reportRef: 1 }, unique: true },
      { key: { reporterId: 1, createdAt: -1 } },
      { key: { status: 1, priority: -1, createdAt: -1 } },
      { key: { targetEntityId: 1, targetEntityType: 1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.moderationActions).createIndexes([
      { key: { targetUserId: 1, active: 1, actionType: 1 } },
      { key: { reportRef: 1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.moderationAppeals).createIndexes([
      { key: { appealId: 1 }, unique: true },
      { key: { appellantId: 1, createdAt: -1 } },
      { key: { status: 1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.contactPermissions).createIndexes([
      { key: { studentId: 1, recipientId: 1 }, unique: true },
      { key: { recipientId: 1, status: 1 } },
      { key: { expiresAt: 1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.consentHistory).createIndexes([
      { key: { studentId: 1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.conversations).createIndexes([
      { key: { conversationId: 1 }, unique: true },
      { key: { participants: 1, updatedAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.messages).createIndexes([
      { key: { conversationId: 1, createdAt: 1 } },
      { key: { senderId: 1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.messageRequests).createIndexes([
      { key: { fromUserId: 1, toUserId: 1 }, unique: true },
      { key: { toUserId: 1, status: 1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.securityEvents).createIndexes([
      { key: { userId: 1, createdAt: -1 } },
      { key: { severity: 1, createdAt: -1 } },
      { key: { createdAt: 1 }, expireAfterSeconds: 180 * 24 * 60 * 60 },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.safetyAlerts).createIndexes([
      { key: { alertId: 1 }, unique: true },
      { key: { status: 1, severity: -1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.mfaCredentials).createIndexes([
      { key: { userId: 1 }, unique: true },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.supportTickets).createIndexes([
      { key: { ticketRef: 1 }, unique: true },
      { key: { userId: 1, createdAt: -1 } },
      { key: { status: 1, createdAt: -1 } },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.notificationPreferences).createIndexes([
      { key: { userId: 1 }, unique: true },
    ]),
    db.collection(TRUST_SAFETY_COLLECTIONS.spamFingerprints).createIndexes([
      { key: { fingerprint: 1 }, unique: true },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
  ])
}
