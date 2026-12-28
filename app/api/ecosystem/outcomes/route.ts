/**
 * Authoritative Placement Outcomes API.
 * Synchronizes confirmed offers & hires across Student, College, and Recruiter portals.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS, writeAuditLog } from "@/backend/lib/models/ecosystem"
import { canCollegeAccessStudent } from "@/backend/lib/rbac"

const VALID_OUTCOMES = new Set(["offered", "accepted", "declined", "confirmed", "revoked"])

export async function GET() {
  try {
    const { user, userId, response } = await requireRole([
      "student",
      "college", "college_admin", "placement_officer",
      "recruiter", "company_admin",
      "admin", "super_admin",
    ])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ outcomes: [] })

    const db = await getDatabase()
    const role = String((user as any).role)
    const isAdmin = role === "admin" || role === "super_admin"
    const filter: Record<string, any> = isAdmin
      ? {}
      : role === "student"
        ? { studentId: userId }
        : ["college", "college_admin", "placement_officer"].includes(role)
          ? { collegeId: String((user as any).collegeId ?? "") }
          : { companyId: String((user as any).companyId ?? "") }

    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.placementOutcomes)
      .find(filter)
      .sort({ updatedAt: -1 })
      .limit(200)
      .toArray()

    return NextResponse.json({ outcomes: docs.map((d: any) => ({ ...d, _id: d._id?.toString() })) })
  } catch (error) {
    console.error("GET /api/ecosystem/outcomes error:", error)
    return NextResponse.json({ error: "Failed to load placement outcomes" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["recruiter", "company_admin", "college", "college_admin", "placement_officer"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const body = await request.json().catch(() => ({}))
    const actorRole = String((user as any).role)
    const isCollege = ["college", "college_admin", "placement_officer"].includes(actorRole)
    const orgCheck = await requireVerifiedOrganization(user, isCollege ? "college" : "company", {
      allowLegacyUnset: false,
    })
    if (orgCheck) return orgCheck

    const studentId = String(body?.studentId ?? "").trim()
    const callerCollegeId = String((user as any).collegeId ?? "").trim()
    const callerCompanyId = String((user as any).companyId ?? "").trim()
    const collegeId = isCollege ? callerCollegeId : String(body?.collegeId ?? "").trim()
    const companyId = isCollege ? String(body?.companyId ?? "").trim() : callerCompanyId
    const roleTitle = String(body?.roleTitle ?? "").trim()
    const packageLpa = body?.packageLpa !== undefined && body?.packageLpa !== "" ? Number(body.packageLpa) : null
    const status = VALID_OUTCOMES.has(String(body?.status)) ? String(body.status) : "offered"

    if (!studentId || !ObjectId.isValid(studentId) || !collegeId || !companyId || !roleTitle) {
      return NextResponse.json({ error: "Valid studentId, collegeId, companyId, and roleTitle are required." }, { status: 400 })
    }

    // Prevent client-supplied org ID override / cross-org outcome forgery
    if (isCollege && body?.collegeId && String(body.collegeId).trim() !== callerCollegeId) {
      void logAccessEvent({
        actorId: userId,
        actorRole,
        organizationId: callerCollegeId || null,
        action: "outcome_cross_college_denied",
        entityType: "placement_outcome",
        entityId: studentId,
        outcome: "denied",
        reason: "college_id_mismatch",
      })
      return NextResponse.json({ error: "Forbidden — cannot record outcomes for another college." }, { status: 403 })
    }
    if (!isCollege && body?.companyId && String(body.companyId).trim() !== callerCompanyId) {
      void logAccessEvent({
        actorId: userId,
        actorRole,
        organizationId: callerCompanyId || null,
        action: "outcome_cross_company_denied",
        entityType: "placement_outcome",
        entityId: studentId,
        outcome: "denied",
        reason: "company_id_mismatch",
      })
      return NextResponse.json({ error: "Forbidden — cannot record outcomes for another company." }, { status: 403 })
    }

    const db = await getDatabase()
    const student = await db.collection("users").findOne(
      { _id: new ObjectId(studentId), role: "student" },
      { projection: { _id: 1, collegeId: 1, collegeCode: 1 } },
    )
    if (!student) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 })
    }
    if (isCollege) {
      const membership = await db
        .collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships)
        .findOne({ studentId, status: "verified" }, { projection: { collegeId: 1 } })
      if (!canCollegeAccessStudent(user as any, student as any, membership?.collegeId ?? null)) {
        void logAccessEvent({
          actorId: userId,
          actorRole,
          organizationId: callerCollegeId || null,
          action: "outcome_student_mismatch_denied",
          entityType: "placement_outcome",
          entityId: studentId,
          outcome: "denied",
          reason: "student_lacks_verified_membership_for_college",
        })
        return NextResponse.json({ error: "Forbidden — student does not have a verified membership with your institution." }, { status: 403 })
      }
    }
    if (!isCollege) {
      // Recruiter must have an actual application from this student on a job/drive owned by their company
      const ownerFilter = { $or: [{ recruiterId: userId }, { companyId: callerCompanyId }] }
      const [jobApp, driveApp] = await Promise.all([
        db.collection("jobs").findOne({ ...ownerFilter, "applicants.studentId": studentId }, { projection: { _id: 1 } }),
        db.collection("drives").findOne({ ...ownerFilter, "applicants.studentId": studentId }, { projection: { _id: 1 } }),
      ])
      if (!jobApp && !driveApp) {
        void logAccessEvent({
          actorId: userId,
          actorRole,
          organizationId: callerCompanyId || null,
          action: "outcome_unrelated_student_denied",
          entityType: "placement_outcome",
          entityId: studentId,
          outcome: "denied",
          reason: "no_application_for_company",
        })
        return NextResponse.json(
          { error: "Forbidden — student has no application with your organization." },
          { status: 403 },
        )
      }
    }
    const now = new Date()
    const doc = {
      studentId,
      collegeId,
      companyId,
      driveId: String(body?.driveId ?? "").trim() || null,
      jobId: String(body?.jobId ?? "").trim() || null,
      roleTitle,
      packageLpa: Number.isFinite(packageLpa) ? packageLpa : null,
      status,
      recordedBy: userId,
      confirmedAt: status === "confirmed" ? now : null,
      createdAt: now,
      updatedAt: now,
    }
    const res = await db.collection(ECOSYSTEM_COLLECTIONS.placementOutcomes).insertOne(doc)

    // Synchronize placement outcome on student user document for college analytics
    if (status === "confirmed" && ObjectId.isValid(studentId)) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(studentId) },
        {
          $set: {
            placementStatus: "placed",
            placedCompanyId: companyId,
            placedRole: roleTitle,
            ...(doc.packageLpa !== null ? { packageLpa: doc.packageLpa } : {}),
            updatedAt: now,
          },
        },
      )
    }

    await writeAuditLog({
      actorId: userId,
      actorRole: String((user as any).role),
      action: `outcome_${status}`,
      entityType: "placement_outcome",
      entityId: res.insertedId.toString(),
      metadata: { studentId, collegeId, companyId, roleTitle },
    })

    return NextResponse.json({ success: true, outcome: { ...doc, _id: res.insertedId.toString() } }, { status: 201 })
  } catch (error) {
    console.error("POST /api/ecosystem/outcomes error:", error)
    return NextResponse.json({ error: "Failed to record placement outcome" }, { status: 500 })
  }
}
