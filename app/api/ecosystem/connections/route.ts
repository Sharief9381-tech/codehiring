/**
 * College–Recruiter Institutional Connectivity & Multi-College Drive Approval API.
 * Strictly requires VERIFIED college and VERIFIED company organizations.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { notifyOrgUsers } from "@/backend/lib/college-notify"
import {
  ECOSYSTEM_COLLECTIONS,
  isOrganizationVerified,
  writeAuditLog,
} from "@/backend/lib/models/ecosystem"

const VALID_CONNECTION_STATUSES = new Set([
  "pending",
  "accepted",
  "rejected",
  "modification_requested",
  "suspended",
])

export async function GET() {
  try {
    const { user, response } = await requireRole([
      "college", "college_admin", "placement_officer",
      "recruiter", "company_admin",
      "admin", "super_admin",
    ])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ connections: [], driveApprovals: [] })

    const db = await getDatabase()
    const role = String((user as any).role)
    const isAdmin = role === "admin" || role === "super_admin"
    const isCollege = ["college", "college_admin", "placement_officer"].includes(role)

    const filter: Record<string, any> = isAdmin
      ? {}
      : isCollege
        ? { collegeId: String((user as any).collegeId ?? "") }
        : { companyId: String((user as any).companyId ?? "") }

    if (!isAdmin && !filter.collegeId && !filter.companyId) {
      return NextResponse.json({ connections: [], driveApprovals: [] })
    }

    const [connections, driveApprovals] = await Promise.all([
      db.collection(ECOSYSTEM_COLLECTIONS.institutionalConnections).find(filter).sort({ updatedAt: -1 }).limit(200).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.driveCollegeApprovals).find(isCollege ? filter : {}).sort({ updatedAt: -1 }).limit(200).toArray(),
    ])

    return NextResponse.json({
      connections: connections.map((c: any) => ({ ...c, _id: c._id?.toString() })),
      driveApprovals: driveApprovals.map((d: any) => ({ ...d, _id: d._id?.toString() })),
    })
  } catch (error) {
    console.error("GET /api/ecosystem/connections error:", error)
    return NextResponse.json({ error: "Failed to load institutional connections" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, userId, response } = await requireRole([
      "college", "college_admin", "placement_officer",
      "recruiter", "company_admin",
    ])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const body = await request.json().catch(() => ({}))
    const role = String((user as any).role)
    const isCollege = ["college", "college_admin", "placement_officer"].includes(role)
    const collegeId = isCollege ? String((user as any).collegeId ?? "") : String(body?.collegeId ?? "").trim()
    const companyId = isCollege ? String(body?.companyId ?? "").trim() : String((user as any).companyId ?? "")

    if (!collegeId || !companyId) {
      return NextResponse.json({ error: "Both verified collegeId and companyId are required." }, { status: 400 })
    }

    const [collegeOk, companyOk] = await Promise.all([
      isOrganizationVerified("college", collegeId),
      isOrganizationVerified("company", companyId),
    ])
    if (!collegeOk || !companyOk) {
      return NextResponse.json(
        { error: "Institutional connections require both a verified college and a verified company." },
        { status: 403 },
      )
    }

    const db = await getDatabase()
    const now = new Date()
    const existing = await db.collection(ECOSYSTEM_COLLECTIONS.institutionalConnections).findOne({
      collegeId,
      companyId,
    })
    if (existing) {
      return NextResponse.json({ error: "Connection request already exists between these organizations." }, { status: 409 })
    }

    const doc = {
      collegeId,
      companyId,
      initiatedBy: isCollege ? "college" : "company",
      status: "pending",
      proposal: {
        message: String(body?.message ?? "").trim(),
        roles: Array.isArray(body?.roles) ? body.roles.map(String) : [],
        eligibleDepartments: Array.isArray(body?.eligibleDepartments) ? body.eligibleDepartments.map(String) : [],
        graduationBatches: Array.isArray(body?.graduationBatches) ? body.graduationBatches.map(Number).filter(Boolean) : [],
      },
      history: [{ status: "pending", actorId: userId, at: now.toISOString(), note: "Connection request created" }],
      createdAt: now,
      updatedAt: now,
    }
    const res = await db.collection(ECOSYSTEM_COLLECTIONS.institutionalConnections).insertOne(doc)
    await writeAuditLog({
      actorId: userId,
      actorRole: role,
      action: "connection_requested",
      entityType: "institutional_connection",
      entityId: res.insertedId.toString(),
      metadata: { collegeId, companyId },
    })
    try {
      await notifyOrgUsers({
        orgType: isCollege ? "company" : "college",
        orgId: isCollege ? companyId : collegeId,
        type: "announcement",
        title: isCollege ? "New campus invitation from a college" : "New recruiter campus request",
        message: doc.proposal.message || "Review and respond to the institutional partnership request.",
        href: isCollege ? "/recruiter/drives" : "/college/companies",
      })
    } catch (notifyErr) {
      console.error("Connection POST notification error:", notifyErr)
    }
    return NextResponse.json({ success: true, connection: { ...doc, _id: res.insertedId.toString() } }, { status: 201 })
  } catch (error) {
    console.error("POST /api/ecosystem/connections error:", error)
    return NextResponse.json({ error: "Failed to create connection request" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, userId, response } = await requireRole([
      "college", "college_admin", "placement_officer",
      "recruiter", "company_admin",
      "admin", "super_admin",
    ])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const body = await request.json().catch(() => ({}))
    const targetType = body?.targetType === "drive_approval" ? "drive_approval" : "connection"
    const note = String(body?.note ?? "").trim()
    const status = String(body?.status ?? "")
    const db = await getDatabase()
    const now = new Date()

    if (targetType === "drive_approval") {
      const driveId = String(body?.driveId ?? "").trim()
      const collegeId = String((user as any).collegeId ?? body?.collegeId ?? "").trim()
      if (!driveId || !collegeId || !["approved", "rejected", "modification_requested"].includes(status)) {
        return NextResponse.json({ error: "Valid driveId, collegeId, and approval status required." }, { status: 400 })
      }
      await db.collection(ECOSYSTEM_COLLECTIONS.driveCollegeApprovals).updateOne(
        { driveId, collegeId },
        {
          $set: { status, note, reviewedBy: userId, updatedAt: now },
          $setOnInsert: { driveId, collegeId, createdAt: now },
        },
        { upsert: true },
      )
      await writeAuditLog({
        actorId: userId,
        actorRole: String((user as any).role),
        action: `drive_college_${status}`,
        entityType: "drive_college_approval",
        entityId: `${driveId}:${collegeId}`,
        reason: note,
      })
      return NextResponse.json({ success: true })
    }

    const id = String(body?.id ?? "")
    if (!ObjectId.isValid(id) || !VALID_CONNECTION_STATUSES.has(status)) {
      return NextResponse.json({ error: "Valid connection id and status required." }, { status: 400 })
    }
    const existing = await db.collection(ECOSYSTEM_COLLECTIONS.institutionalConnections).findOne({ _id: new ObjectId(id) })
    if (!existing) return NextResponse.json({ error: "Connection not found." }, { status: 404 })

    await db.collection(ECOSYSTEM_COLLECTIONS.institutionalConnections).updateOne(
      { _id: new ObjectId(id) },
      {
        $set: { status, updatedAt: now },
        $push: { history: { status, actorId: userId, at: now.toISOString(), note } } as any,
      },
    )
    await writeAuditLog({
      actorId: userId,
      actorRole: String((user as any).role),
      action: `connection_${status}`,
      entityType: "institutional_connection",
      entityId: id,
      reason: note,
    })
    try {
      const actorRole = String((user as any).role)
      const fromCollege = ["college", "college_admin", "placement_officer"].includes(actorRole)
      await notifyOrgUsers({
        orgType: fromCollege ? "company" : "college",
        orgId: fromCollege ? String(existing.companyId) : String(existing.collegeId),
        type: "announcement",
        title: `Partnership request ${status.replace(/_/g, " ")}`,
        message: note || `Status updated to ${status.replace(/_/g, " ")}.`,
        href: fromCollege ? "/recruiter/drives" : "/college/companies",
      })
    } catch (notifyErr) {
      console.error("Connection PATCH notification error:", notifyErr)
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/ecosystem/connections error:", error)
    return NextResponse.json({ error: "Failed to update connection" }, { status: 500 })
  }
}
