/**
 * DELETE /api/student/account
 * Atomic, idempotent, re-authenticated self-service account deletion.
 *
 * - Requires password re-authentication + explicit confirmation phrase.
 * - Uses MongoDB multi-document transaction (`session.withTransaction`) to delete/anonymize
 *   user data atomically across related collections and queue durable external cleanup.
 * - Fails securely (`500`) if any mandatory cleanup step cannot complete.
 * - Never logs emails, names, phones, passwords, or tokens in security audit records.
 */
import { NextResponse } from "next/server"
import { ObjectId, type ClientSession } from "mongodb"
import { cookies } from "next/headers"
import { verifyPassword } from "@/backend/lib/auth"
import { requireRole } from "@/backend/lib/auth-guards"
import { buildCookieOptions } from "@/backend/lib/auth-security"
import { assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { getDatabase, getMongoClient, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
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
        { error: `Please confirm by typing "${REQUIRED_PHRASE}".` },
        { status: 400 },
      )
    }

    const currentPassword = String(body?.currentPassword ?? "")
    if (!currentPassword) {
      return NextResponse.json({ error: "Current password is required to delete your account." }, { status: 400 })
    }

    const db = await getDatabase()
    const oid = new ObjectId(userId)
    const student = (await db.collection("users").findOne({ _id: oid })) as any

    // Idempotent: if already removed, clear cookies cleanly
    if (!student || student.accountStatus === "deleted") {
      const cookieStore = await cookies()
      cookieStore.set("session_token", "", buildCookieOptions(request, 0, true))
      cookieStore.set("session_role", "", buildCookieOptions(request, 0, false))
      return NextResponse.json({ success: true, alreadyDeleted: true })
    }

    if (student.role !== "student") {
      return NextResponse.json({ error: "Self-service deletion is only available for student accounts here." }, { status: 403 })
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

    const now = new Date()
    const client = await getMongoClient()
    const session: ClientSession = client.startSession()
    const hasResumeArtifact = Boolean(student.resumeUrl || student.resumeFile?.fileName)

    try {
      await session.withTransaction(async () => {
        // 1. Lock account against concurrent writes and revoke all active sessions immediately
        const lockRes = await db.collection("users").findOneAndUpdate(
          { _id: oid, role: "student", accountStatus: { $ne: "deleted" } },
          {
            $set: {
              accountStatus: "deleted",
              verificationStatus: "revoked",
              updatedAt: now,
            },
            $inc: { sessionSeq: 1 },
          },
          { session, returnDocument: "before" },
        )
        if (!lockRes) return

        // 2. Delete sessions & personal notifications
        await db.collection("sessions").deleteMany({ userId }, { session })
        await db.collection("notifications").deleteMany({ userId }, { session })

        // 3. Revoke & strip PII from college memberships
        await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).updateMany(
          { studentId: userId },
          {
            $set: { status: "revoked", updatedAt: now },
            $unset: { studentName: "", studentEmail: "" },
          },
          { session },
        )

        // 4. Remove student from recruiter shortlists & anonymize interview records
        await db.collection("shortlists").updateMany(
          { "candidates.studentId": userId },
          { $pull: { candidates: { studentId: userId } } as any },
          { session },
        )
        await db.collection("recruiter_interviews").updateMany(
          { candidateId: userId },
          {
            $set: {
              candidateName: "Deleted User",
              candidateEmail: "",
              notes: "",
              feedback: "",
              status: "cancelled",
              updatedAt: now,
            },
          },
          { session },
        )

        // 5. Anonymize embedded applicant PII while keeping non-identifying aggregate counts
        await db.collection("jobs").updateMany(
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
          { session, arrayFilters: [{ "elem.studentId": userId }] },
        )
        await db.collection("drives").updateMany(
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
          { session, arrayFilters: [{ "elem.studentId": userId }] },
        )

        // 6. Queue durable, retryable external-storage deletion job if external artifacts exist
        if (hasResumeArtifact) {
          await db.collection("deletion_jobs").updateOne(
            { userId, task: "purge_external_resume" },
            {
              $setOnInsert: {
                userId,
                task: "purge_external_resume",
                status: "pending",
                attempts: 0,
                createdAt: now,
              },
              $set: { updatedAt: now },
            },
            { session, upsert: true },
          )
        }

        // 7. Delete the primary user document
        await db.collection("users").deleteOne({ _id: oid }, { session })
      })
    } finally {
      await session.endSession()
    }

    // Clear authentication cookies only after transaction commits cleanly
    const cookieStore = await cookies()
    cookieStore.set("session_token", "", buildCookieOptions(request, 0, true))
    cookieStore.set("session_role", "", buildCookieOptions(request, 0, false))

    // Minimized anonymized security audit event (zero email/name/phone)
    await logAccessEvent({
      actorId: userId,
      actorRole: "student",
      organizationId: student.collegeId ?? null,
      action: "account_deleted",
      entityType: "user",
      entityId: userId,
      outcome: "allowed",
      reason: "self_service_atomic_deletion",
    })

    return NextResponse.json({
      success: true,
      message: "Your account and personal data have been permanently deleted.",
    })
  } catch (err) {
    safeLogError("student-account-delete", err)
    return NextResponse.json(
      { error: "Account deletion could not be completed safely. No partial success was recorded." },
      { status: 500 },
    )
  }
}
