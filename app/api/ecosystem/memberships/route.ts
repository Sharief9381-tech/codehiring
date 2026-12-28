/**
 * Student–College Membership API.
 * - Students request membership to a VERIFIED college using unique collegeId
 *   (cannot self-claim verified status).
 * - Duplicate active memberships & duplicate enrollment numbers per college are blocked.
 * - College Admin / Placement Officer reviews, approves, rejects, or performs audited transfers.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds } from "@/backend/lib/rate-limit-policy"
import { sanitizeIdempotencyKey, beginIdempotentOperation, completeIdempotentOperation } from "@/backend/lib/idempotency"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import {
  ECOSYSTEM_COLLECTIONS,
  isOrganizationVerified,
  normalizeOrgCode,
  writeAuditLog,
} from "@/backend/lib/models/ecosystem"

export async function GET() {
  try {
    const { user, userId, response } = await requireRole(["student", "college", "college_admin", "placement_officer", "admin", "super_admin"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ memberships: [] })

    const db = await getDatabase()
    const role = String((user as any).role)
    const query: Record<string, any> =
      role === "student"
        ? { studentId: userId }
        : ["admin", "super_admin"].includes(role)
          ? {}
          : { collegeId: String((user as any).collegeId ?? "") }

    if (!query.studentId && !["admin", "super_admin"].includes(role) && !query.collegeId) {
      return NextResponse.json({ memberships: [] })
    }

    const docs = await db
      .collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships)
      .find(query)
      .sort({ createdAt: -1 })
      .limit(250)
      .toArray()

    return NextResponse.json({
      memberships: docs.map((d: any) => ({ ...d, _id: d._id?.toString() })),
    })
  } catch (error) {
    console.error("GET /api/ecosystem/memberships error:", error)
    return NextResponse.json({ error: "Failed to load memberships" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["student"])
    if (response) return response
    const rlPol = getRateLimitPolicy("job_or_drive_create")
    const rl = await rateLimitDistributed(userId, "membership-request", rlPol.limit, rlPol.windowMs, { failClosed: rlPol.failClosed })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: rl.unavailable ? "Service temporarily unavailable." : "Too many membership requests." },
        { status: rl.unavailable ? 503 : 429, headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) } },
      )
    }
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const body = await request.json().catch(() => ({}))
    const idemKey = sanitizeIdempotencyKey(request.headers.get("idempotency-key"))
    let idemRecordId: string | undefined
    if (idemKey) {
      const idem = await beginIdempotentOperation({
        actorId: userId,
        operation: "membership_request",
        key: idemKey,
        payload: { collegeId: body?.collegeId, enrollmentNumber: body?.enrollmentNumber },
      })
      if (idem.conflict) return NextResponse.json({ error: "Idempotency key conflict." }, { status: 409 })
      if (!idem.proceed) return NextResponse.json(idem.cachedBody ?? { success: true }, { status: idem.cachedStatus ?? 200 })
      idemRecordId = idem.recordId
    }
    const collegeId = String(body?.collegeId ?? "").trim()
    const enrollmentNumber = String(body?.enrollmentNumber ?? "").trim().toUpperCase()
    const department = String(body?.department ?? "").trim()
    const degree = String(body?.degree ?? "").trim()
    const graduationYear = Number(body?.graduationYear ?? 0)
    const inviteCode = normalizeOrgCode(String(body?.inviteCode ?? ""))

    if (!collegeId || !enrollmentNumber || !department || !degree || !graduationYear) {
      return NextResponse.json(
        { error: "collegeId, enrollmentNumber, department, degree, and graduationYear are required." },
        { status: 400 },
      )
    }

    const collegeVerified = await isOrganizationVerified("college", collegeId)
    if (!collegeVerified) {
      return NextResponse.json(
        { error: "Selected college is not verified yet. Submit a registration request or wait for verification." },
        { status: 400 },
      )
    }

    const db = await getDatabase()
    // Block duplicate active membership for same student
    const existingActive = await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).findOne({
      studentId: userId,
      status: { $in: ["pending", "verified"] },
    })
    if (existingActive) {
      return NextResponse.json(
        { error: "You already have a pending or verified college membership. Request a transfer through your placement office." },
        { status: 409 },
      )
    }

    // Block duplicate enrollment number within same college
    const duplicateEnrollment = await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).findOne({
      collegeId,
      enrollmentNumber,
      status: { $in: ["pending", "verified"] },
    })
    if (duplicateEnrollment) {
      return NextResponse.json(
        { error: "This enrollment number is already registered with this college." },
        { status: 409 },
      )
    }

    const college = await db.collection(ECOSYSTEM_COLLECTIONS.colleges).findOne({ collegeId })
    const inviteMatches = Boolean(inviteCode && college?.inviteCode && inviteCode === college.inviteCode)

    const now = new Date()
    const doc = {
      studentId: userId,
      studentName: (user as any).name ?? "",
      studentEmail: (user as any).email ?? "",
      collegeId,
      enrollmentNumber,
      department,
      degree,
      graduationYear,
      verificationMethod: inviteMatches ? "invite_code_submitted" : "placement_officer_approval",
      // Always require explicit review unless verified via matched record/officer
      status: "pending" as const,
      inviteCodeMatched: inviteMatches,
      auditHistory: [
        {
          status: "pending",
          actorId: userId,
          at: now.toISOString(),
          note: inviteMatches ? "Submitted with valid invite code — awaiting officer confirmation" : "Submitted for placement officer verification",
        },
      ],
      createdAt: now,
      updatedAt: now,
    }

    const res = await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).insertOne(doc)
    await writeAuditLog({
      actorId: userId,
      actorRole: "student",
      action: "membership_requested",
      entityType: "student_membership",
      entityId: res.insertedId.toString(),
      metadata: { collegeId, enrollmentNumber, inviteMatches },
    })

    const memBody = { success: true, membership: { ...doc, _id: res.insertedId.toString() } }
    await completeIdempotentOperation(idemRecordId, 201, memBody)
    return NextResponse.json(memBody, { status: 201 })
  } catch (error) {
    console.error("POST /api/ecosystem/memberships error:", error)
    return NextResponse.json({ error: "Failed to submit membership request" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["college", "college_admin", "placement_officer", "admin", "super_admin"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const body = await request.json().catch(() => ({}))
    const membershipId = String(body?.membershipId ?? "")
    const action = String(body?.status ?? "")
    const reason = String(body?.reason ?? "").trim()

    if (!ObjectId.isValid(membershipId) || !["verified", "rejected", "transferred"].includes(action)) {
      return NextResponse.json({ error: "Valid membershipId and status (verified/rejected/transferred) required." }, { status: 400 })
    }
    if ((action === "rejected" || action === "transferred") && reason.length < 3) {
      return NextResponse.json({ error: "A reason is required for rejections or transfers." }, { status: 400 })
    }

    const db = await getDatabase()
    const existing = await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).findOne({
      _id: new ObjectId(membershipId),
    })
    if (!existing) return NextResponse.json({ error: "Membership not found." }, { status: 404 })

    const role = String((user as any).role)
    const isAdmin = role === "admin" || role === "super_admin"
    if (!isAdmin) {
      const orgCheck = await requireVerifiedOrganization(user, "college")
      if (orgCheck) return orgCheck
      const callerCollegeId = String((user as any).collegeId ?? "")
      if (!callerCollegeId || callerCollegeId !== existing.collegeId) {
        void logAccessEvent({
          actorId: userId,
          actorRole: role,
          organizationId: callerCollegeId || null,
          action: "membership_cross_college_denied",
          entityType: "student_membership",
          entityId: membershipId,
          outcome: "denied",
          reason: "cross_college_membership_review",
        })
        return NextResponse.json({ error: "Forbidden — membership belongs to another institution." }, { status: 403 })
      }
    }

    const now = new Date()
    await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).updateOne(
      { _id: new ObjectId(membershipId) },
      {
        $set: { status: action, reviewedBy: userId, updatedAt: now },
        $push: {
          auditHistory: {
            status: action,
            actorId: userId,
            at: now.toISOString(),
            note: reason || `Marked ${action}`,
          },
        } as any,
      },
    )

    // Synchronize student user record when membership is verified
    if (action === "verified" && ObjectId.isValid(existing.studentId)) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(existing.studentId) },
        {
          $set: {
            collegeId: existing.collegeId,
            branch: existing.department,
            degree: existing.degree,
            graduationYear: existing.graduationYear,
            rollNumber: existing.enrollmentNumber,
            collegeMembershipStatus: "verified",
            updatedAt: now,
          },
        },
      )
    }

    await writeAuditLog({
      actorId: userId,
      actorRole: role,
      action: `membership_${action}`,
      entityType: "student_membership",
      entityId: membershipId,
      reason,
      metadata: { collegeId: existing.collegeId, studentId: existing.studentId },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/ecosystem/memberships error:", error)
    return NextResponse.json({ error: "Failed to update membership" }, { status: 500 })
  }
}
