/**
 * Phase 23 — Block & Unblock API.
 * GET    /api/safety/blocks   — list users blocked by the caller (never reveals who blocked the caller)
 * POST   /api/safety/blocks   — block a user; revokes future contact permissions immediately
 * DELETE /api/safety/blocks   — unblock a user
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { assertNoMongoOperators, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getSpamLimitRule } from "@/backend/lib/anti-spam"
import { TRUST_SAFETY_COLLECTIONS } from "@/backend/lib/trust-safety-collections"
import { recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import { safeLogError } from "@/backend/lib/token-security"

const BlockBodySchema = z.object({
  targetUserId: z.string().trim().min(1).max(120),
  reason: z.string().trim().max(300).optional(),
})

export async function GET() {
  const { userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ blocks: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const blocks = await db
      .collection(TRUST_SAFETY_COLLECTIONS.userBlocks)
      .find(
        { blockerId: userId, active: true },
        { projection: { _id: 0, blockedId: 1, reason: 1, createdAt: 1 } },
      )
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray()
    return NextResponse.json({ blocks }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-blocks-get", err)
    return NextResponse.json({ error: "Failed to load blocked accounts." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  const rule = getSpamLimitRule("report_submit")
  const rl = await rateLimitDistributed(`block:${userId}`, "safety-block", 30, rule.windowMs)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many block requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } },
    )
  }
  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request payload." }, { status: 400 })
      throw e
    }
    const parsed = BlockBodySchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid request." }, { status: 400 })
    }
    const { targetUserId, reason } = parsed.data
    if (targetUserId === userId) {
      return NextResponse.json({ error: "You cannot block your own account." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    await db.collection(TRUST_SAFETY_COLLECTIONS.userBlocks).updateOne(
      { blockerId: userId, blockedId: targetUserId },
      {
        $set: { active: true, reason: reason ?? null, updatedAt: now },
        $setOnInsert: { blockerId: userId, blockedId: targetUserId, createdAt: now },
      },
      { upsert: true },
    )

    // Automatically revoke future contact permissions granted by caller to target
    await db.collection(TRUST_SAFETY_COLLECTIONS.contactPermissions).updateMany(
      {
        $or: [
          { studentId: userId, recipientId: targetUserId },
          { studentId: targetUserId, recipientId: userId },
        ],
        status: { $in: ["pending", "approved"] },
      },
      { $set: { status: "withdrawn", revokedAt: now, updatedAt: now } },
    )

    await db.collection(TRUST_SAFETY_COLLECTIONS.consentHistory).insertOne({
      studentId: userId,
      recipientId: targetUserId,
      action: "revoked_on_block",
      fields: [],
      createdAt: now,
    })

    await recordSecurityEvent({
      userId,
      actorRole: String(user.role ?? "user"),
      eventType: "user_blocked",
      severity: "informational",
      summary: "User blocked another account and revoked applicable future contact permissions.",
    })

    return NextResponse.json({ success: true, blocked: true }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-blocks-post", err)
    return NextResponse.json({ error: "Failed to block user." }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { userId, response } = await requireAuth()
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    const targetUserId = String(raw?.targetUserId ?? new URL(request.url).searchParams.get("targetUserId") ?? "").trim()
    if (!targetUserId) {
      return NextResponse.json({ error: "targetUserId is required." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }
    const db = await getDatabase()
    await db.collection(TRUST_SAFETY_COLLECTIONS.userBlocks).updateOne(
      { blockerId: userId, blockedId: targetUserId },
      { $set: { active: false, unblockedAt: new Date(), updatedAt: new Date() } },
    )
    return NextResponse.json({ success: true, blocked: false }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-blocks-delete", err)
    return NextResponse.json({ error: "Failed to unblock user." }, { status: 500 })
  }
}
