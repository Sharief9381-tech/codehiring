/**
 * Phase 30.8 — Recruiter Offer Management API.
 * GET   /api/recruiter/offers — list offers belonging strictly to caller's verified company
 * POST  /api/recruiter/offers — issue a structured offer linked to real student/job IDs
 * PATCH /api/recruiter/offers — withdraw an issued offer (with audit log)
 */
import crypto from "crypto"
import type { UpdateFilter } from "mongodb"
import { NextResponse } from "next/server"
import { z } from "zod"

interface OfferHistoryEntry {
  status: string
  at: Date
  actorId: string
  note: string
}

interface OfferDoc {
  offerId: string
  companyId: string
  companyName: string
  recruiterId: string
  studentId: string
  jobId: string | null
  driveId: string | null
  roleTitle: string
  packageLpa: number | null
  compensationNote: string | null
  joiningDate: string | null
  expiresAt: Date | null
  status: string
  history: OfferHistoryEntry[]
  createdAt: Date
  updatedAt: Date
}

function getUserCompanyField(user: Record<string, unknown>, field: "companyId" | "companyName"): string {
  const val = user[field]
  return typeof val === "string" ? val : ""
}
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS, assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import { evaluateRecruitmentSafety } from "@/backend/lib/recruitment-safety"
import { NotificationModel } from "@/backend/lib/models/notification"
import { writeAuditLog } from "@/backend/lib/models/ecosystem"
import { safeLogError } from "@/backend/lib/token-security"

const CreateOfferSchema = z.object({
  studentId: z.string().trim().min(1).max(120),
  jobId: z.string().trim().max(120).optional(),
  driveId: z.string().trim().max(120).optional(),
  roleTitle: z.string().trim().min(2).max(160),
  packageLpa: z.number().finite().positive().max(500).nullable().optional(),
  compensationNote: z.string().trim().max(500).optional(),
  joiningDate: z.string().trim().max(40).optional(),
  expiresAt: z.string().trim().max(40).optional(),
})

const WithdrawOfferSchema = z.object({
  offerId: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(5).max(500),
})

export async function GET() {
  const { user, userId, response } = await requireRole(["recruiter", "company_admin"])
  if (response) return response
  const orgCheck = await requireVerifiedOrganization(user, "company")
  if (orgCheck) return orgCheck
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ offers: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const companyId = getUserCompanyField(user as unknown as Record<string, unknown>, "companyId")
    const query = companyId ? { companyId } : { recruiterId: userId }
    const offers = await db
      .collection("job_offers")
      .find(query, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray()
    return NextResponse.json({ offers }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("recruiter-offers-get", err)
    return NextResponse.json({ error: "Failed to load offers." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireRole(["recruiter", "company_admin"])
  if (response) return response
  const orgCheck = await requireVerifiedOrganization(user, "company")
  if (orgCheck) return orgCheck
  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request." }, { status: 400 })
      throw e
    }
    const parsed = CreateOfferSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid offer details." }, { status: 400 })
    }
    const safety = evaluateRecruitmentSafety(`${parsed.data.roleTitle}\n${parsed.data.compensationNote ?? ""}`)
    if (safety.requiresManualReview) {
      return NextResponse.json(
        { error: "Offer content flagged for recruitment safety policy violation (no fees or OTP requests permitted).", warning: safety.warningText },
        { status: 400 },
      )
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    const offerId = `OFR-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`
    const userRecord = user as unknown as Record<string, unknown>
    const companyId = getUserCompanyField(userRecord, "companyId")
    const expiresDate = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null
    if (expiresDate && !Number.isFinite(expiresDate.getTime())) {
      return NextResponse.json({ error: "Invalid offer expiration date." }, { status: 400 })
    }

    const doc: OfferDoc = {
      offerId,
      companyId,
      companyName: getUserCompanyField(userRecord, "companyName"),
      recruiterId: userId,
      studentId: parsed.data.studentId,
      jobId: parsed.data.jobId ?? null,
      driveId: parsed.data.driveId ?? null,
      roleTitle: parsed.data.roleTitle,
      packageLpa: parsed.data.packageLpa ?? null,
      compensationNote: parsed.data.compensationNote ?? null,
      joiningDate: parsed.data.joiningDate ?? null,
      expiresAt: expiresDate,
      status: "issued",
      history: [{ status: "issued", at: now, actorId: userId, note: "Offer issued." }],
      createdAt: now,
      updatedAt: now,
    }
    await db.collection("job_offers").insertOne(doc)

    void NotificationModel.create({
      userId: parsed.data.studentId,
      type: "application",
      title: `Offer received: ${parsed.data.roleTitle}`,
      message: `${doc.companyName || "A verified recruiter"} issued an offer for ${parsed.data.roleTitle}.`,
      href: "/student/offers",
    }).catch(() => {})

    await writeAuditLog({
      actorId: userId,
      actorRole: String(user.role ?? "recruiter"),
      action: "offer_issued",
      entityType: "company",
      entityId: companyId || userId,
      reason: `Issued offer ${offerId} to student ${parsed.data.studentId}.`,
    })

    return NextResponse.json({ success: true, offer: doc }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("recruiter-offers-post", err)
    return NextResponse.json({ error: "Failed to issue offer." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { user, userId, response } = await requireRole(["recruiter", "company_admin"])
  if (response) return response
  const orgCheck = await requireVerifiedOrganization(user, "company")
  if (orgCheck) return orgCheck
  try {
    const raw = await request.json().catch(() => ({}))
    const parsed = WithdrawOfferSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid request." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database temporarily unavailable." }, { status: 503 })
    }
    const db = await getDatabase()
    const companyId = getUserCompanyField(user as unknown as Record<string, unknown>, "companyId")
    const now = new Date()
    const update: UpdateFilter<OfferDoc> = {
      $set: { status: "withdrawn", updatedAt: now },
      $push: { history: { status: "withdrawn", at: now, actorId: userId, note: parsed.data.reason } },
    }
    const res = await db.collection<OfferDoc>("job_offers").updateOne(
      { offerId: parsed.data.offerId, ...(companyId ? { companyId } : { recruiterId: userId }), status: "issued" },
      update,
    )
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Actionable offer not found for your company." }, { status: 404 })
    }
    await writeAuditLog({
      actorId: userId,
      actorRole: String(user.role ?? "recruiter"),
      action: "offer_withdrawn",
      entityType: "company",
      entityId: companyId || userId,
      reason: parsed.data.reason,
    })
    return NextResponse.json({ success: true, status: "withdrawn" }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("recruiter-offers-patch", err)
    return NextResponse.json({ error: "Failed to withdraw offer." }, { status: 500 })
  }
}
