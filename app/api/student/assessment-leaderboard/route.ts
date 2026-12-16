/**
 * GET /api/student/assessment-leaderboard?company=tcs
 * Returns an anonymised top-50 leaderboard and the current user's rank.
 */
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { getDatabase } from "@/lib/database"

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const company = new URL(req.url).searchParams.get("company")?.trim() ?? ""
    if (!company) {
      return NextResponse.json({ leaderboard: [], userRank: null, totalParticipants: 0, company })
    }

    const db = await getDatabase()
    const collection = db.collection("assessment_history")
    const userId = user._id?.toString()

    const pipeline = [
      { $match: { company } },
      { $sort: { overallScore: -1, completedAt: -1 } },
      { $group: {
          _id: "$userId",
          bestScore: { $first: "$overallScore" },
          readinessScore: { $first: "$readinessScore" },
          attempts: { $sum: 1 },
          lastAttempt: { $max: "$completedAt" },
      }},
      { $sort: { bestScore: -1, _id: 1 } },
      { $limit: 50 },
    ]

    const top = await collection.aggregate(pipeline).toArray()
    const leaderboard = top.map((entry: any, index: number) => ({
      rank: index + 1,
      // Do not expose another student's account identifier or profile details.
      userName: entry._id === userId ? "You" : `Candidate #${index + 1}`,
      bestScore: Number(entry.bestScore) || 0,
      readinessScore: Number(entry.readinessScore) || 0,
      attempts: Number(entry.attempts) || 0,
      lastAttempt: entry.lastAttempt ?? null,
      isCurrentUser: entry._id === userId,
    }))

    const currentBest = await collection.aggregate([
      { $match: { company, userId } },
      { $sort: { overallScore: -1, completedAt: -1 } },
      { $group: {
          _id: null,
          bestScore: { $first: "$overallScore" },
          readinessScore: { $first: "$readinessScore" },
          attempts: { $sum: 1 },
      } },
    ]).toArray()

    const totalParticipants = await collection.distinct("userId", { company }).then((ids: any[]) => ids.length)
    let userRank: number | null = null
    if (currentBest.length > 0) {
      const better = await collection.aggregate([
        { $match: { company } },
        { $group: { _id: "$userId", bestScore: { $max: "$overallScore" } } },
        { $match: { bestScore: { $gt: Number(currentBest[0].bestScore) || 0 } } },
        { $count: "total" },
      ]).toArray()
      userRank = (better[0]?.total ?? 0) + 1
    }

    const currentUser = currentBest.length > 0 ? {
      bestScore: Number(currentBest[0].bestScore) || 0,
      readinessScore: Number(currentBest[0].readinessScore) || 0,
      attempts: Number(currentBest[0].attempts) || 0,
    } : null

    return NextResponse.json({ leaderboard, userRank, totalParticipants, currentUser, company })
  } catch (err) {
    console.error("Leaderboard error:", err)
    return NextResponse.json({ leaderboard: [], userRank: null, totalParticipants: 0 }, { status: 500 })
  }
}
