/**
 * Authoritative Placement Outcomes API.
 * Synchronizes confirmed offers & hires across Student, College, and Recruiter portals.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS, writeAuditLog } from "@/backend/lib/models/ecosystem"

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
    const studentId = String(body?.studentId ?? "").trim()
    const collegeId = String(body?.collegeId ?? (user as any).collegeId ?? "").trim()
    const companyId = String(body?.companyId ?? (user as any).companyId ?? "").trim()
    const roleTitle = String(body?.roleTitle ?? "").trim()
    const packageLpa = body?.packageLpa !== undefined && body?.packageLpa !== "" ? Number(body.packageLpa) : null
    const status = VALID_OUTCOMES.has(String(body?.status)) ? String(body.status) : "offered"

    if (!studentId || !collegeId || !companyId || !roleTitle) {
      return NextResponse.json({ error: "studentId, collegeId, companyId, and roleTitle are required." }, { status: 400 })
    }

    const db = await getDatabase()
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
