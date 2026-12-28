import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { isAdminRole } from "@/backend/lib/access-control"
import { evaluateStudentDiscoveryAccess, sanitizeRecruiterStudentView } from "@/backend/lib/rbac"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { extractAllPlatformSnapshots } from "@/shared/recruiter-utils"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, userId, response } = await requireRole(["recruiter", "admin"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const adminCaller = isAdminRole(user.role)
    if (!adminCaller) {
      const orgCheck = await requireVerifiedOrganization(user, "company", { allowLegacyUnset: true })
      if (orgCheck) return orgCheck
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid student ID" }, { status: 400 })
    }

    const student = await UserModel.findById(id)
    if (!student || student.role !== "student") {
      return NextResponse.json({ error: "Student not found" }, { status: 404 })
    }

    // Check whether this student applied to a job/drive owned by this recruiter or their company
    let isOwnApplicant = false
    if (!adminCaller) {
      const db = await getDatabase()
      const callerCompanyId = String((user as any).companyId ?? "").trim()
      const ownerFilter: Record<string, any> = callerCompanyId
        ? { $or: [{ recruiterId: userId }, { companyId: callerCompanyId }] }
        : { recruiterId: userId }

      const [jobMatch, driveMatch] = await Promise.all([
        db.collection("jobs").findOne(
          { ...ownerFilter, "applicants.studentId": id },
          { projection: { _id: 1 } },
        ),
        db.collection("drives").findOne(
          { ...ownerFilter, "applicants.studentId": id },
          { projection: { _id: 1 } },
        ),
      ])
      isOwnApplicant = Boolean(jobMatch || driveMatch)
    }

    const access = evaluateStudentDiscoveryAccess(student as any, {
      isOwnApplicant,
      isAdmin: adminCaller,
    })

    if (!access.allowed) {
      void logAccessEvent({
        actorId: userId,
        actorRole: String(user.role ?? "recruiter"),
        organizationId: (user as any).companyId ?? null,
        action: "student_profile_access_denied",
        entityType: "student",
        entityId: id,
        outcome: "denied",
        reason: access.reason ?? "privacy_restricted",
      })
      return NextResponse.json(
        { error: "This candidate's profile is not available for viewing." },
        { status: 403 },
      )
    }

    const linkedPlatforms = ((student as any).linkedPlatforms ?? {}) as Record<string, any>
    const platformSnapshots = extractAllPlatformSnapshots(linkedPlatforms)

    const connectedKeys = Object.keys(linkedPlatforms).filter(
      (k) => linkedPlatforms[k]?.isActive !== false,
    )
    const lastSyncTimes = connectedKeys
      .map((k) => linkedPlatforms[k]?.lastSync)
      .filter(Boolean)
      .map((t) => new Date(t).getTime())
      .filter((ms) => !Number.isNaN(ms))
    const latestSync =
      lastSyncTimes.length > 0 ? new Date(Math.max(...lastSyncTimes)).toISOString() : null

    return NextResponse.json({
      student: sanitizeRecruiterStudentView(student as any, {
        canViewPrivateContact: access.canViewPrivateContact,
        platformSnapshots,
        latestSync,
      }),
    })
  } catch (error) {
    console.error("GET /api/recruiter/students/[id] error:", error)
    return NextResponse.json({ error: "Failed to fetch student" }, { status: 500 })
  }
}
