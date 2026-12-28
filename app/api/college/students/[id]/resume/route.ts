import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { canCollegeAccessStudent, isSafeHttpUrl, sanitizeSafeFilename } from "@/backend/lib/rbac"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"

/**
 * Authorized resume download/preview for a verified college viewing one of its own students.
 * Prefers authoritative collegeId / verified student_college_memberships over legacy collegeCode.
 * Records both allowed and denied document-access events in `audit_logs`.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, userId, response } = await requireRole(["college"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "college", { allowLegacyUnset: true })
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid student ID" }, { status: 400 })
    }

    const student = (await UserModel.findById(id)) as any
    if (!student || student.role !== "student") {
      return NextResponse.json({ error: "Student not found" }, { status: 404 })
    }

    // Check authoritative verified membership if present
    const db = await getDatabase()
    const membership = await db
      .collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships)
      .findOne({ studentId: id, status: "verified" }, { projection: { collegeId: 1 } })

    if (!canCollegeAccessStudent(user as any, student, membership?.collegeId ?? null)) {
      void logAccessEvent({
        actorId: userId,
        actorRole: String((user as any).role ?? "college"),
        organizationId: (user as any).collegeId ?? (user as any).collegeCode ?? null,
        action: "student_resume_access_denied",
        entityType: "resume",
        entityId: id,
        outcome: "denied",
        reason: "cross_college_resume_request",
      })
      return NextResponse.json({ error: "Forbidden — student belongs to another college." }, { status: 403 })
    }

    void logAccessEvent({
      actorId: userId,
      actorRole: String((user as any).role ?? "college"),
      organizationId: (user as any).collegeId ?? (user as any).collegeCode ?? null,
      action: "student_resume_viewed",
      entityType: "resume",
      entityId: id,
      outcome: "allowed",
    })

    const file = student.resumeFile
    if (file?.dataUri && typeof file.dataUri === "string") {
      const match = file.dataUri.match(/^data:([^;]+);base64,(.+)$/)
      if (match) {
        const contentType = match[1] || "application/pdf"
        const buffer = Buffer.from(match[2], "base64")
        const fileName = sanitizeSafeFilename(file.fileName || `${student.name || "student"}-resume.pdf`)
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Content-Disposition": `inline; filename="${fileName}"`,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        })
      }
    }

    if (student.resumeUrl && isSafeHttpUrl(student.resumeUrl)) {
      return NextResponse.redirect(student.resumeUrl)
    }

    return NextResponse.json({ error: "No resume uploaded for this student." }, { status: 404 })
  } catch (error) {
    console.error("GET /api/college/students/[id]/resume error:", error)
    return NextResponse.json({ error: "Failed to load resume" }, { status: 500 })
  }
}
