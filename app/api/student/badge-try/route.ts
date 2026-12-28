/**
 * POST /api/student/badge-try
 * Called when a student clicks "Try" on a badge question.
 * Records a snapshot of their current problem count so we can
 * detect when they've solved a new problem after clicking.
 *
 * Body: { badgeId: string }
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase } from "@/backend/lib/database"
import { ObjectId } from "mongodb"

export async function POST(req: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const body = await req.json().catch(() => ({}))
    const badgeId = typeof body?.badgeId === "string" ? body.badgeId.trim() : ""
    if (!badgeId || !/^[a-zA-Z0-9_-]{1,64}$/.test(badgeId)) {
      return NextResponse.json({ error: "Valid badgeId required" }, { status: 400 })
    }

    const db  = await getDatabase()
    const uid = user._id?.toString() ?? ""
    if (!ObjectId.isValid(uid)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }

    // Get current problem count
    const student = await db.collection("users").findOne(
      { _id: new ObjectId(uid) },
      { projection: { stats: 1, linkedPlatforms: 1 } }
    )

    const easyProblems  = student?.stats?.easyProblems  ?? 0
    const totalProblems = student?.stats?.totalProblems ?? 0
    const lcEasy        = student?.linkedPlatforms?.leetcode?.stats?.easySolved  ?? 0
    const lcMedium      = student?.linkedPlatforms?.leetcode?.stats?.mediumSolved ?? 0
    const totalNow      = Math.max(totalProblems, easyProblems + lcMedium, lcEasy + lcMedium)

    // Record the snapshot - upsert so retrying overwrites
    await db.collection("first_year_progress").updateOne(
      { userId: uid },
      {
        $set: {
          [`badgeTried.${badgeId}`]: {
            totalAtClick: totalNow,
            clickedAt: new Date(),
          },
          updatedAt: new Date(),
        },
      }
    )

    return NextResponse.json({ success: true, totalAtClick: totalNow })
  } catch (err) {
    console.error("badge-try error:", err)
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}
