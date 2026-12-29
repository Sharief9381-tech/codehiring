/**
 * Phase 25 — Admin Trust & Safety Dashboard API.
 * Strictly restricted to admin / super_admin roles.
 * Returns ONLY real database-backed counts and records — zero synthetic stats.
 * All consequential moderation actions require explicit confirmation + recorded reason.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { z } from "zod"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS, assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import {
  MODERATION_ACTIONS,
  REPORT_STATUSES,
  TRUST_SAFETY_COLLECTIONS,
} from "@/backend/lib/trust-safety-collections"
import { ECOSYSTEM_COLLECTIONS, writeAuditLog } from "@/backend/lib/models/ecosystem"
import { recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import { safeLogError } from "@/backend/lib/token-security"

const ModerationActionSchema = z.object({
  actionType: z.enum(MODERATION_ACTIONS),
  reportRef: z.string().trim().max(40).optional(),
  targetUserId: z.string().trim().max(120).optional(),
  appealId: z.string().trim().max(40).optional(),
  reason: z.string().trim().min(5, "A documented reason (min 5 chars) is required.").max(1000),
  durationHours: z.number().int().min(1).max(24 * 365).optional(),
  newStatus: z.enum(REPORT_STATUSES).optional(),
  confirmed: z.literal(true, { errorMap: () => ({ message: "Explicit moderator confirmation is required." }) }),
})

export async function GET(request: Request) {
  const { response } = await requireRole(["admin", "super_admin"])
  if (response) return response

  if (!isDatabaseAvailable()) {
    return NextResponse.json({
      metrics: {
        pendingReports: 0,
        reportsToday: 0,
        awaitingReview: 0,
        reportedRecruiters: 0,
        reportedCompanies: 0,
        reportedJobs: 0,
        spamComplaints: 0,
        suspendedAccounts: 0,
        pendingAppeals: 0,
        resolvedReports: 0,
      },
      reports: [],
      alerts: [],
      appeals: [],
      suspendedAccounts: [],
      auditLogs: [],
      colleges: [],
      companies: [],
    }, { headers: PRIVATE_NO_STORE_HEADERS })
  }

  try {
    const db = await getDatabase()
    const { searchParams } = new URL(request.url)
    const statusFilter = searchParams.get("status")?.trim()
    const q = searchParams.get("q")?.trim().slice(0, 80)

    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const reportQuery: Record<string, unknown> = {}
    if (statusFilter && (REPORT_STATUSES as readonly string[]).includes(statusFilter)) {
      reportQuery.status = statusFilter
    }
    if (q) {
      const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      reportQuery.$or = [
        { reportRef: { $regex: safe, $options: "i" } },
        { category: { $regex: safe, $options: "i" } },
        { targetLabel: { $regex: safe, $options: "i" } },
      ]
    }

    const rCol = db.collection(TRUST_SAFETY_COLLECTIONS.abuseReports)
    const [
      pendingReports,
      reportsToday,
      awaitingReview,
      reportedRecruiters,
      reportedCompanies,
      reportedJobs,
      spamComplaints,
      suspendedAccountsCount,
      pendingAppeals,
      resolvedReports,
      reports,
      alerts,
      appeals,
      suspendedAccounts,
      auditLogs,
      colleges,
      companies,
    ] = await Promise.all([
      rCol.countDocuments({ status: { $in: ["submitted", "under_review", "additional_info_required"] } }),
      rCol.countDocuments({ createdAt: { $gte: todayStart } }),
      rCol.countDocuments({ status: "submitted" }),
      rCol.countDocuments({ category: "recruiter" }),
      rCol.countDocuments({ category: "fake_company" }),
      rCol.countDocuments({ category: "fake_job" }),
      rCol.countDocuments({ category: "spam_message" }),
      db.collection("users").countDocuments({ accountStatus: "suspended" }),
      db.collection(TRUST_SAFETY_COLLECTIONS.moderationAppeals).countDocuments({ status: "submitted" }),
      rCol.countDocuments({ status: { $in: ["resolved", "action_taken"] } }),
      rCol.find(reportQuery, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(100).toArray(),
      db.collection(TRUST_SAFETY_COLLECTIONS.safetyAlerts).find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(50).toArray(),
      db.collection(TRUST_SAFETY_COLLECTIONS.moderationAppeals).find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(50).toArray(),
      db.collection("users").find(
        { accountStatus: "suspended" },
        { projection: { _id: 1, name: 1, role: 1, accountStatus: 1, suspendedReason: 1, updatedAt: 1 } },
      ).limit(50).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(80).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.colleges).find({}, { projection: { _id: 0, collegeId: 1, officialName: 1, emailDomain: 1, verificationStatus: 1, createdAt: 1 } }).limit(50).toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.companies).find({}, { projection: { _id: 0, companyId: 1, legalName: 1, corporateEmailDomain: 1, verificationStatus: 1, createdAt: 1 } }).limit(50).toArray(),
    ])

    return NextResponse.json({
      metrics: {
        pendingReports,
        reportsToday,
        awaitingReview,
        reportedRecruiters,
        reportedCompanies,
        reportedJobs,
        spamComplaints,
        suspendedAccounts: suspendedAccountsCount,
        pendingAppeals,
        resolvedReports,
      },
      reports,
      alerts,
      appeals,
      suspendedAccounts: suspendedAccounts.map((u) => ({
        userId: String(u._id),
        name: String(u.name ?? "Account"),
        role: String(u.role ?? "user"),
        reason: u.suspendedReason ? String(u.suspendedReason) : null,
        updatedAt: u.updatedAt ?? null,
      })),
      auditLogs,
      colleges,
      companies,
    }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("admin-trust-safety-get", err)
    return NextResponse.json({ error: "Failed to load Trust & Safety overview." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireRole(["admin", "super_admin"])
  if (response) return response

  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request payload." }, { status: 400 })
      throw e
    }
    const parsed = ModerationActionSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid moderation action." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    const { actionType, reportRef, targetUserId, appealId, reason, durationHours, newStatus } = parsed.data
    const expiresAt = durationHours ? new Date(now.getTime() + durationHours * 60 * 60 * 1000) : null

    await db.collection(TRUST_SAFETY_COLLECTIONS.moderationActions).insertOne({
      actionType,
      reportRef: reportRef ?? null,
      targetUserId: targetUserId ?? null,
      appealId: appealId ?? null,
      moderatorId: userId,
      moderatorRole: String(user.role ?? "admin"),
      reason,
      active: ["restrict_messaging", "restrict_posting", "suspend_account"].includes(actionType),
      expiresAt,
      createdAt: now,
    })

    if (actionType === "suspend_account" && targetUserId && ObjectId.isValid(targetUserId)) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(targetUserId) },
        { $set: { accountStatus: "suspended", suspendedReason: reason, updatedAt: now } },
      )
      await db.collection("sessions").deleteMany({ userId: targetUserId })
    }

    if (actionType === "restore_account" && targetUserId && ObjectId.isValid(targetUserId)) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(targetUserId) },
        { $set: { accountStatus: "active", updatedAt: now }, $unset: { suspendedReason: "" } },
      )
      await db.collection(TRUST_SAFETY_COLLECTIONS.moderationActions).updateMany(
        { targetUserId, active: true },
        { $set: { active: false, liftedAt: now, liftedBy: userId } },
      )
    }

    if (reportRef) {
      const targetStatus =
        newStatus ??
        (actionType === "resolve_report"
          ? "resolved"
          : actionType === "reject_report"
            ? "dismissed"
            : actionType === "request_clarification"
              ? "additional_info_required"
              : "action_taken")
      await db.collection(TRUST_SAFETY_COLLECTIONS.abuseReports).updateOne(
        { reportRef },
        {
          $set: { status: targetStatus, resolutionSummary: reason, assignedModeratorId: userId, updatedAt: now },
          $push: {
            decisionHistory: { status: targetStatus, actionType, at: now, actorId: userId, note: reason },
          } as any,
        },
      )
    }

    if (appealId && actionType === "review_appeal") {
      await db.collection(TRUST_SAFETY_COLLECTIONS.moderationAppeals).updateOne(
        { appealId },
        { $set: { status: "reviewed", decisionNote: reason, reviewedBy: userId, updatedAt: now } },
      )
    }

    await writeAuditLog({
      actorId: userId,
      actorRole: String(user.role ?? "admin"),
      action: `moderation:${actionType}`,
      entityType: "verification_request",
      entityId: reportRef || targetUserId || appealId || "trust_safety",
      reason,
    })

    await recordSecurityEvent({
      userId: targetUserId ?? userId,
      actorRole: String(user.role ?? "admin"),
      eventType: `moderation_${actionType}`,
      severity: actionType === "suspend_account" || actionType === "revoke_verification" ? "high" : "low",
      summary: `Moderator executed ${actionType}.`,
      createAlert: false,
    })

    return NextResponse.json({ success: true, actionType, recordedAt: now.toISOString() }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("admin-trust-safety-post", err)
    return NextResponse.json({ error: "Failed to record moderation action." }, { status: 500 })
  }
}
