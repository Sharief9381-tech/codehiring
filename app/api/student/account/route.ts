/**
 * DELETE /api/student/account
 * Secure self-service account deletion with password re-authentication,
 * cascading cleanup across related collections, cookie clearing, and
 * anonymized security audit logging (zero PII retained in the audit event).
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { cookies } from "next/headers"
import { verifyPassword } from "@/backend/lib/auth"
import { requireRole } from "@/backend/lib/auth-guards"
import { buildCookieOptions } from "@/backend/lib/auth-security"
import { assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
import { UserModel } from "@/backend/lib/models/user"
import { safeLogError } from "@/backend/lib/token-security"

const REQUIRED_PHRASE = "DELETE MY ACCOUNT"

export async function DELETE(request: Request) {
  try {
    const { userId, response } = await requireRole(["student"])
    if (response) return response
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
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

    if (String(body?.confirmation ?? "").trim() !== REQUIRED_PHRASE) {
      return NextResponse.json(
        { error: `Please confirm by sending confirmation: "${REQUIRED_PHRASE}".` },
        { status: 400 },
      )
    }

    const currentPassword = String(body?.currentPassword ?? "")
    if (!currentPassword) {
      return NextResponse.json({ error: "Current password is required to delete your account." }, { status: 400 })
    }

    const student = (await UserModel.findById(userId)) as any
    if (!student || student.role !== "student") {
      return NextResponse.json({ error: "Account not found" }, { status: 404 })
    }

    const passwordValid = await verifyPassword(currentPassword, student.password || "")
    if (!passwordValid) {
      void logAccessEvent({
        actorId: userId,
        actorRole: "student",
        action: "account_deletion_reauth_failed",
        entityType: "user",
        entityId: userId,
        outcome: "denied",
        reason: "invalid_password",
      })
      return NextResponse.json({ error: "Incorrect password." }, { status: 403 })
    }

    const db = await getDatabase()
    const now = new Date()

    // Cascading cleanup & PII anonymization across related collections
    await Promise.all([
      db.collection("sessions").deleteMany({ userId }),
      db.collection("notifications").deleteMany({ userId }),
      db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).updateMany(
        { studentId: userId },
        {
          $set: { status: "revoked", updatedAt: now },
          $unset: { studentName: "", studentEmail: "" },
        },
      ),
      db.collection("shortlists").updateMany(
        { "candidates.studentId": userId },
        { $pull: { candidates: { studentId: userId } } as any },
      ),
      // Anonymize embedded applicant PII while keeping drive/job counts intact
      db.collection("jobs").updateMany(
        { "applicants.studentId": userId },
        {
          $set: {
            "applicants.$[elem].name": "Deleted User",
            "applicants.$[elem].email": "",
            "applicants.$[elem].phone": "",
            "applicants.$[elem].linkedinUrl": null,
            "applicants.$[elem].status": "withdrawn",
          },
        },
        { arrayFilters: [{ "elem.studentId": userId }] },
      ),
      db.collection("drives").updateMany(
        { "applicants.studentId": userId },
        {
          $set: {
            "applicants.$[elem].name": "Deleted User",
            "applicants.$[elem].email": "",
            "applicants.$[elem].phone": "",
            "applicants.$[elem].rollNumber": "",
            "applicants.$[elem].resumeUrl": null,
            "applicants.$[elem].resumeFileName": null,
            "applicants.$[elem].coverNote": null,
            "applicants.$[elem].status": "withdrawn",
          },
        },
        { arrayFilters: [{ "elem.studentId": userId }] },
      ),
    ])

    // Finally delete the primary user document
    await UserModel.delete(userId)

    // Clear authentication cookies
    const cookieStore = await cookies()
    cookieStore.set("session_token", "", buildCookieOptions(request, 0, true))
    cookieStore.set("session_role", "", buildCookieOptions(request, 0, false))

    // Minimized anonymized security audit event (zero email/name/phone)
    void logAccessEvent({
      actorId: userId,
      actorRole: "student",
      organizationId: student.collegeId ?? null,
      action: "account_deleted",
      entityType: "user",
      entityId: userId,
      outcome: "allowed",
      reason: "self_service_deletion",
    })

    return NextResponse.json({
      success: true,
      message: "Your account and personal data have been deleted.",
    })
  } catch (err) {
    safeLogError("student-account-delete", err)
    return NextResponse.json({ error: "Failed to delete account." }, { status: 500 })
  }
}
