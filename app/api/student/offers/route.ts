/**
 * Phase 28.7 & 30.8 — Student Offers API.
 * GET   /api/student/offers — list offers addressed strictly to caller
 * PATCH /api/student/offers — accept or decline an issued, unexpired offer;
 *                             acceptance records a confirmed `placement_outcomes` entry.
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS } from "@/backend/lib/db-security"
import { isOfferActionable } from "@/shared/ats-workflow"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
import { safeLogError } from "@/backend/lib/token-security"

const RespondSchema = z.object({
  offerId: z.string().trim().min(1).max(64),
  decision: z.enum(["accept", "decline"]),
  note: z.string().trim().max(400).optional(),
})

export async function GET() {
  const { userId, response } = await requireRole(["student"])
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ offers: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const offers = await db
      .collection("job_offers")
      .find({ studentId: userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray()
    return NextResponse.json({ offers }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("student-offers-get", err)
    return NextResponse.json({ error: "Failed to load offers." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { user, userId, response } = await requireRole(["student"])
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    const parsed = RespondSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid decision." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const offer = await db.collection("job_offers").findOne({ offerId: parsed.data.offerId, studentId: userId })
    if (!offer) {
      return NextResponse.json({ error: "Offer not found." }, { status: 404 })
    }

    const check = isOfferActionable({ status: offer.status, expiresAt: offer.expiresAt })
    if (!check.actionable) {
      return NextResponse.json({ error: check.reason ?? "Offer is no longer actionable." }, { status: 409 })
    }

    const now = new Date()
    const newStatus = parsed.data.decision === "accept" ? "accepted" : "declined"
    const res = await db.collection("job_offers").updateOne(
      { offerId: parsed.data.offerId, studentId: userId, status: "issued" },
      {
        $set: { status: newStatus, respondedAt: now, updatedAt: now },
        $push: {
          history: {
            status: newStatus,
            at: now,
            actorId: userId,
            note: parsed.data.note ?? `Offer ${newStatus} by student.`,
          },
        } as any,
      },
    )
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Offer was already updated." }, { status: 409 })
    }

    if (newStatus === "accepted") {
      await db.collection(ECOSYSTEM_COLLECTIONS.placementOutcomes).updateOne(
        { studentId: userId, offerId: parsed.data.offerId },
        {
          $set: {
            collegeId: (user as any).collegeId ?? null,
            companyId: offer.companyId ?? null,
            companyName: offer.companyName ?? null,
            roleTitle: offer.roleTitle ?? null,
            packageLpa: offer.packageLpa ?? null,
            status: "accepted",
            updatedAt: now,
          },
          $setOnInsert: { studentId: userId, offerId: parsed.data.offerId, createdAt: now },
        },
        { upsert: true },
      )
    }

    return NextResponse.json({ success: true, status: newStatus }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("student-offers-patch", err)
    return NextResponse.json({ error: "Failed to respond to offer." }, { status: 500 })
  }
}
