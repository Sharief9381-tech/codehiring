/**
 * Super Admin Verification Console API.
 * Strictly restricted to admin / super_admin roles.
 * Requires a recorded reason for rejection, suspension, or verification revocation.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import {
  ECOSYSTEM_COLLECTIONS,
  detectDuplicateColleges,
  writeAuditLog,
} from "@/backend/lib/models/ecosystem"
import type { VerificationStatus } from "@/shared/types"

const VALID_STATUSES = new Set<VerificationStatus | "revoked">([
  "pending_verification",
  "under_review",
  "additional_info_required",
  "verified",
  "rejected",
  "suspended",
  "revoked",
])

const REASON_REQUIRED_STATUSES = new Set<VerificationStatus | "revoked">([
  "rejected",
  "suspended",
  "revoked",
  "additional_info_required",
])

export async function GET() {
  try {
    const { response } = await requireRole(["admin", "super_admin"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({
        colleges: [],
        companies: [],
        recruiterMemberships: [],
        duplicateColleges: [],
        auditLogs: [],
      })
    }

    const db = await getDatabase()
    const [colleges, companies, recruiterMemberships, auditLogs] = await Promise.all([
      db.collection(ECOSYSTEM_COLLECTIONS.colleges).find({}).sort({ createdAt: -1 }).limit(200).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.companies).find({}).sort({ createdAt: -1 }).limit(200).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.recruiterMemberships).find({}).sort({ createdAt: -1 }).limit(200).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).find({}).sort({ createdAt: -1 }).limit(100).toArray(),
    ])

    const duplicateColleges = detectDuplicateColleges(colleges as any[])

    return NextResponse.json({
      colleges: colleges.map((c: any) => ({ ...c, _id: c._id?.toString() })),
      companies: companies.map((c: any) => ({ ...c, _id: c._id?.toString() })),
      recruiterMemberships: recruiterMemberships.map((r: any) => ({ ...r, _id: r._id?.toString() })),
      duplicateColleges,
      auditLogs: auditLogs.map((a: any) => ({ ...a, _id: a._id?.toString() })),
    })
  } catch (error) {
    console.error("GET /api/admin/verifications error:", error)
    return NextResponse.json({ error: "Failed to load verification console" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["admin", "super_admin"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const body = await request.json().catch(() => ({}))
    const entityType = String(body?.entityType ?? "")
    const entityId = String(body?.entityId ?? "").trim()
    const status = String(body?.status ?? "") as VerificationStatus
    const reason = String(body?.reason ?? "").trim()

    if (!["college", "company", "recruiter_membership"].includes(entityType) || !entityId) {
      return NextResponse.json({ error: "Valid entityType and entityId are required." }, { status: 400 })
    }
    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json({ error: "Invalid verification status." }, { status: 400 })
    }
    if (REASON_REQUIRED_STATUSES.has(status) && reason.length < 5) {
      return NextResponse.json(
        { error: `A clear reason (at least 5 characters) is required when marking an entity as ${status.replace(/_/g, " ")}.` },
        { status: 400 },
      )
    }

    const db = await getDatabase()
    const now = new Date()
    const collectionName =
      entityType === "college"
        ? ECOSYSTEM_COLLECTIONS.colleges
        : entityType === "company"
          ? ECOSYSTEM_COLLECTIONS.companies
          : ECOSYSTEM_COLLECTIONS.recruiterMemberships

    const idField =
      entityType === "college"
        ? "collegeId"
        : entityType === "company"
          ? "companyId"
          : "_id"

    const query =
      idField === "_id" && ObjectId.isValid(entityId)
        ? { _id: new ObjectId(entityId) }
        : { [idField]: entityId }

    const updateDoc: Record<string, any> = {
      verificationStatus: status,
      verificationNote: reason,
      updatedAt: now,
    }
    if (status === "verified") {
      updateDoc.verifiedBy = userId
      updateDoc.verifiedAt = now
    }
    if (entityType === "recruiter_membership") {
      updateDoc.status = status === "verified" ? "approved" : status
      if (status === "verified") updateDoc.approvedBy = userId
    }

    const res = await db.collection(collectionName).updateOne(query, { $set: updateDoc })
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Entity not found." }, { status: 404 })
    }

    // Propagate suspension or revocation immediately to associated users and revoke active sessions
    if ((status === "suspended" || (status as string) === "revoked") && (entityType === "college" || entityType === "company")) {
      const fk = entityType === "college" ? "collegeId" : "companyId"
      const affected = await db.collection("users").find({ [fk]: entityId }, { projection: { _id: 1 } }).toArray()
      await db.collection("users").updateMany(
        { [fk]: entityId },
        {
          $set: {
            verificationStatus: status,
            ...(status === "suspended" ? { accountStatus: "suspended" } : {}),
            updatedAt: now,
          },
          $inc: { sessionSeq: 1 },
        },
      )
      const affectedIds = affected.map((u: any) => String(u._id))
      if (affectedIds.length > 0) {
        await db.collection("sessions").deleteMany({ userId: { $in: affectedIds } })
      }
    }

    await writeAuditLog({
      actorId: userId,
      actorRole: String((user as any).role ?? "admin"),
      action: `set_${status}`,
      entityType: entityType as any,
      entityId,
      reason,
      metadata: { updatedByName: (user as any).name ?? "" },
    })

    return NextResponse.json({ success: true, entityType, entityId, status })
  } catch (error) {
    console.error("PATCH /api/admin/verifications error:", error)
    return NextResponse.json({ error: "Failed to update verification status" }, { status: 500 })
  }
}
