/**
 * GET / PATCH /api/student/privacy
 * Manages student visibility preferences and explicit consent withdrawal.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { assertNoMongoOperators, DATA_RETENTION_POLICY, UnsafeQueryError } from "@/backend/lib/db-security"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { UserModel } from "@/backend/lib/models/user"
import { safeLogError } from "@/backend/lib/token-security"

const PRIVACY_BOOLEAN_KEYS = [
  "allowPublicProfile",
  "allowPeerComparison",
  "allowCrossCollegeComparison",
  "allowRecruiterDiscovery",
  "showContactToRecruiters",
] as const

export async function GET() {
  try {
    const { userId, response } = await requireRole(["student"])
    if (response) return response
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }
    const student = (await UserModel.findById(userId)) as any
    if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 })

    const p = (student.privacySettings && typeof student.privacySettings === "object")
      ? student.privacySettings
      : {}

    // PRIVACY BY DEFAULT: missing, null, or invalid values return false
    return NextResponse.json({
      privacySettings: {
        allowPublicProfile: p.allowPublicProfile === true,
        allowPeerComparison: p.allowPeerComparison === true && student.showInCompare !== false,
        allowCrossCollegeComparison: p.allowCrossCollegeComparison === true,
        allowRecruiterDiscovery: p.allowRecruiterDiscovery === true,
        showContactToRecruiters: p.showContactToRecruiters === true,
      },
      isOpenToWork: Boolean(student.isOpenToWork),
      retentionPolicy: DATA_RETENTION_POLICY,
    })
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
      updates.privacySettings = {
        allowPublicProfile: false,
        allowPeerComparison: false,
        allowCrossCollegeComparison: false,
        allowRecruiterDiscovery: false,
        showContactToRecruiters: false,
      }
      updates.showInCompare = false
      updates.isOpenToWork = false
    } else {
      const existing = (await UserModel.findById(userId)) as any
      const current = (existing?.privacySettings && typeof existing.privacySettings === "object")
        ? { ...existing.privacySettings }
        : {}
      let changed = false
      for (const k of PRIVACY_BOOLEAN_KEYS) {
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

    return NextResponse.json({ success: true, updates })
  } catch (err) {
    safeLogError("student-privacy-patch", err)
    return NextResponse.json({ error: "Failed to update privacy preferences." }, { status: 500 })
  }
}
