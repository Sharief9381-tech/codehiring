/**
 * GET / PATCH /api/student/privacy
 * Phase 20 — Independent Privacy & Communication controls.
 * Privacy by default: missing, null, or invalid values ALWAYS resolve to false.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { assertNoMongoOperators, DATA_RETENTION_POLICY, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { PRIVACY_COMMUNICATION_KEYS, normalizePrivacySettings } from "@/backend/lib/contact-privacy"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { TRUST_SAFETY_COLLECTIONS } from "@/backend/lib/trust-safety-collections"
import { safeLogError } from "@/backend/lib/token-security"

export async function GET() {
  try {
    const { userId, response } = await requireRole(["student"])
    if (response) return response
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }
    const student = (await UserModel.findById(userId)) as any
    if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 })

    const normalized = normalizePrivacySettings(student.privacySettings)
    // Maintain backward compatibility with legacy `showContactToRecruiters` field
    const legacyContact = student.privacySettings?.showContactToRecruiters === true
    return NextResponse.json({
      privacySettings: {
        ...normalized,
        allowPeerComparison: normalized.allowPeerComparison && student.showInCompare !== false,
        showContactToRecruiters: legacyContact || normalized.showEmailToRecruiters || normalized.showPhoneToRecruiters,
      },
      isOpenToWork: Boolean(student.isOpenToWork),
      retentionPolicy: DATA_RETENTION_POLICY,
    }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("student-privacy-get", err)
    return NextResponse.json({ error: "Failed to load privacy preferences." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["student"])
    if (response) return response
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(body)
    } catch (err) {
      if (err instanceof UnsafeQueryError) {
        return NextResponse.json({ error: "Invalid request payload." }, { status: 400 })
      }
      throw err
    }

    const updates: Record<string, any> = {}
    if (body.withdrawAllConsent === true) {
      const allFalse: Record<string, boolean> = { showContactToRecruiters: false }
      for (const k of PRIVACY_COMMUNICATION_KEYS) allFalse[k] = false
      updates.privacySettings = allFalse
      updates.showInCompare = false
      updates.isOpenToWork = false

      if (isDatabaseAvailable()) {
        const db = await getDatabase()
        const now = new Date()
        await db.collection(TRUST_SAFETY_COLLECTIONS.contactPermissions).updateMany(
          { studentId: userId, status: { $in: ["pending", "approved"] } },
          { $set: { status: "withdrawn", revokedAt: now, updatedAt: now } },
        )
        await db.collection(TRUST_SAFETY_COLLECTIONS.consentHistory).insertOne({
          studentId: userId,
          recipientId: "all",
          action: "withdraw_all_consent",
          fields: [],
          createdAt: now,
        })
      }
    } else {
      const existing = (await UserModel.findById(userId)) as any
      const current = (existing?.privacySettings && typeof existing.privacySettings === "object")
        ? { ...existing.privacySettings }
        : {}
      let changed = false
      for (const k of [...PRIVACY_COMMUNICATION_KEYS, "showContactToRecruiters" as const]) {
        if (typeof body[k] === "boolean") {
          current[k] = body[k]
          changed = true
        }
      }
      if (changed) updates.privacySettings = current
      if (typeof body.allowPeerComparison === "boolean") {
        updates.showInCompare = body.allowPeerComparison
      }
      if (typeof body.isOpenToWork === "boolean") {
        updates.isOpenToWork = body.isOpenToWork
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid privacy settings provided." }, { status: 400 })
    }

    await UserModel.update(userId, updates)

    void logAccessEvent({
      actorId: userId,
      actorRole: String(user.role ?? "student"),
      organizationId: (user as any).collegeId ?? null,
      action: body.withdrawAllConsent === true ? "student_consent_withdrawn" : "student_privacy_updated",
      entityType: "student",
      entityId: userId,
      outcome: "allowed",
    })

    return NextResponse.json({ success: true, updates }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("student-privacy-patch", err)
    return NextResponse.json({ error: "Failed to update privacy preferences." }, { status: 500 })
  }
}
