/**
 * Phase 23 — Moderation Appeals API.
 * GET  /api/safety/appeals — caller's own appeals
 * POST /api/safety/appeals — submit an appeal against a report or account restriction
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { assertNoMongoOperators, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { TRUST_SAFETY_COLLECTIONS, generateReferenceId } from "@/backend/lib/trust-safety-collections"
import { safeLogError } from "@/backend/lib/token-security"

const AppealSchema = z.object({
  reportRef: z.string().trim().min(4).max(40),
  reason: z.string().trim().min(15, "Please explain why you are appealing (minimum 15 characters).").max(2000),
})

export async function GET() {
  const { userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ appeals: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const appeals = await db
      .collection(TRUST_SAFETY_COLLECTIONS.moderationAppeals)
      .find(
        { appellantId: userId },
        { projection: { _id: 0, appealId: 1, reportRef: 1, status: 1, decisionNote: 1, createdAt: 1, updatedAt: 1 } },
      )
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()
    return NextResponse.json({ appeals }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-appeals-get", err)
    return NextResponse.json({ error: "Failed to load appeals." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  const rl = await rateLimitDistributed(`appeal:${userId}`, "safety-appeal", 5, 24 * 60 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Daily appeal submission limit reached." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } },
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
    const parsed = AppealSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid appeal." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    const appealId = generateReferenceId("RPT").replace("RPT-", "APL-")
    await db.collection(TRUST_SAFETY_COLLECTIONS.moderationAppeals).insertOne({
      appealId,
      reportRef: parsed.data.reportRef,
      appellantId: userId,
      appellantRole: String(user.role ?? "user"),
      reason: parsed.data.reason,
      status: "submitted",
      decisionNote: null,
      createdAt: now,
      updatedAt: now,
    })

    await db.collection(TRUST_SAFETY_COLLECTIONS.abuseReports).updateOne(
      { reportRef: parsed.data.reportRef },
      {
        $set: { status: "appealed", updatedAt: now },
        $push: { decisionHistory: { status: "appealed", at: now, actorId: userId, note: `Appeal ${appealId} submitted.` } } as any,
      },
    )

    return NextResponse.json({ success: true, appealId, status: "submitted" }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-appeals-post", err)
    return NextResponse.json({ error: "Failed to submit appeal." }, { status: 500 })
  }
}
