/**
 * Phase 20 — Recipient-Specific, Purpose-Specific Contact Privacy & Consent API.
 * GET   /api/safety/contact-permissions — student sees requests/grants + history; recruiter sees their own requests
 * POST  /api/safety/contact-permissions — verified recruiter requests contact fields (5/day anti-spam limit)
 * PATCH /api/safety/contact-permissions — student approves selected fields (with optional expiry), rejects, or withdraws
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth, requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { assertNoMongoOperators, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getSpamLimitRule } from "@/backend/lib/anti-spam"
import { TRUST_SAFETY_COLLECTIONS } from "@/backend/lib/trust-safety-collections"
import { isBlockedBetween } from "@/backend/lib/trust-safety-db"
import { safeLogError } from "@/backend/lib/token-security"

const CONTACT_FIELDS = ["phone", "email", "whatsapp", "address", "resume"] as const

const RequestSchema = z.object({
  studentId: z.string().trim().min(1).max(120),
  fields: z.array(z.enum(CONTACT_FIELDS)).min(1).max(5),
  purpose: z.string().trim().min(5).max(300),
})

const DecisionSchema = z.object({
  recipientId: z.string().trim().min(1).max(120),
  action: z.enum(["approve", "reject", "withdraw"]),
  approvedFields: z.array(z.enum(CONTACT_FIELDS)).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
})

export async function GET() {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ permissions: [], history: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const isStudent = user.role === "student"
    const query = isStudent ? { studentId: userId } : { recipientId: userId }
    const permissions = await db
      .collection(TRUST_SAFETY_COLLECTIONS.contactPermissions)
      .find(query, { projection: { _id: 0 } })
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray()

    const history = isStudent
      ? await db
          .collection(TRUST_SAFETY_COLLECTIONS.consentHistory)
          .find({ studentId: userId }, { projection: { _id: 0 } })
          .sort({ createdAt: -1 })
          .limit(100)
          .toArray()
      : []

    return NextResponse.json({ permissions, history }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("contact-permissions-get", err)
    return NextResponse.json({ error: "Failed to load contact permissions." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireRole(["recruiter", "company_admin"])
  if (response) return response
  const rule = getSpamLimitRule("contact_request")
  const rl = await rateLimitDistributed(`contact-req:${userId}`, "contact-request", rule.limit, rule.windowMs, { failClosed: true })
  if (!rl.allowed) {
    return NextResponse.json(
      { error: rl.unavailable ? "Service temporarily unavailable." : `Daily contact request limit (${rule.limit}/day) reached.` },
      {
        status: rl.unavailable ? 503 : 429,
        headers: rl.unavailable ? undefined : { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
      },
    )
  }
  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request." }, { status: 400 })
      throw e
    }
    const parsed = RequestSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid request." }, { status: 400 })
    }
    if (await isBlockedBetween(userId, parsed.data.studentId)) {
      return NextResponse.json({ error: "Unable to send contact request to this user." }, { status: 403 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }
    const db = await getDatabase()
    const now = new Date()
    await db.collection(TRUST_SAFETY_COLLECTIONS.contactPermissions).updateOne(
      { studentId: parsed.data.studentId, recipientId: userId },
      {
        $set: {
          recipientOrgId: (user as any).companyId ?? null,
          fields: parsed.data.fields,
          purpose: parsed.data.purpose,
          status: "pending",
          revokedAt: null,
          updatedAt: now,
        },
        $setOnInsert: { studentId: parsed.data.studentId, recipientId: userId, createdAt: now },
      },
      { upsert: true },
    )
    await db.collection(TRUST_SAFETY_COLLECTIONS.consentHistory).insertOne({
      studentId: parsed.data.studentId,
      recipientId: userId,
      action: "requested",
      fields: parsed.data.fields,
      purpose: parsed.data.purpose,
      createdAt: now,
    })
    return NextResponse.json({ success: true, status: "pending" }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("contact-permissions-post", err)
    return NextResponse.json({ error: "Failed to request contact information." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { userId, response } = await requireRole(["student"])
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request." }, { status: 400 })
      throw e
    }
    const parsed = DecisionSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid decision." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    const statusMap = { approve: "approved", reject: "rejected", withdraw: "withdrawn" } as const
    const status = statusMap[parsed.data.action]
    const expiresAt =
      parsed.data.action === "approve" && parsed.data.expiresInDays
        ? new Date(now.getTime() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000)
        : null

    const setFields: Record<string, unknown> = { status, updatedAt: now }
    if (parsed.data.action === "approve") {
      if (parsed.data.approvedFields?.length) setFields.fields = parsed.data.approvedFields
      setFields.expiresAt = expiresAt
      setFields.revokedAt = null
    }
    if (parsed.data.action === "withdraw") {
      setFields.revokedAt = now
    }

    const res = await db.collection(TRUST_SAFETY_COLLECTIONS.contactPermissions).updateOne(
      { studentId: userId, recipientId: parsed.data.recipientId },
      { $set: setFields },
    )
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Contact permission record not found." }, { status: 404 })
    }

    await db.collection(TRUST_SAFETY_COLLECTIONS.consentHistory).insertOne({
      studentId: userId,
      recipientId: parsed.data.recipientId,
      action: status,
      fields: parsed.data.approvedFields ?? [],
      expiresAt,
      createdAt: now,
    })

    return NextResponse.json({
      success: true,
      status,
      expiresAt,
      note:
        parsed.data.action === "withdraw"
          ? "Future access revoked immediately. Previously downloaded information cannot be automatically recalled."
          : undefined,
    }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("contact-permissions-patch", err)
    return NextResponse.json({ error: "Failed to update contact permission." }, { status: 500 })
  }
}
