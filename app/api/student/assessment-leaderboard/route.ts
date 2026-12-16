/**
 * GET /api/student/assessment-leaderboard?company=tcs&metric=readiness
 * Returns an anonymised top-50 leaderboard and the current user's rank.
 */
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { getDatabase } from "@/lib/database"

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const params = new URL(req.url).searchParams
    const company = params.get("company")?.trim() ?? ""
    const metric = params.get("metric") === "score" ? "score" : "readiness"
    const rankField = metric === "score" ? "bestScore" : "bestReadiness"
    if (!company) {
      return NextResponse.json({ leaderboard: [], userRank: null, totalParticipants: 0, company, metric })
    }

    const db = await getDatabase()
    const collection = db.collection("assessment_history")
    const userId = user._id?.toString()

    const grouped = [
      { $match: { company } },
      { $group: {
          _id: "$userId",
          bestScore: { $max: "$overallScore" },
          bestReadiness: { $max: "$readinessScore" },
          attempts: { $sum: 1 },
          lastAttempt: { $max: "$completedAt" },
      } },
    ]
    const top = await collection.aggregate([
      ...grouped,
      { $sort: { [rankField]: -1, _id: 1 } },
      { $limit: 50 },
    ]).toArray()

    const leaderboard = top.map((entry: any) => ({
      // Competition ranking: tied metric values share a rank.
      rank: top.filter((candidate: any) =>
        (Number(candidate[rankField]) || 0) > (Number(entry[rankField]) || 0)
      ).length + 1,
      // Never expose another student's account identifier or profile details.
      userName: entry._id === userId ? "You" : `Candidate #${index + 1}`,
      bestScore: Number(entry.bestScore) || 0,
      readinessScore: Number(entry.bestReadiness) || 0,
      attempts: Number(entry.attempts) || 0,
      lastAttempt: entry.lastAttempt ?? null,
      isCurrentUser: entry._id === userId,
    }))

    const currentBest = await collection.aggregate([
      { $match: { company, userId } },
      { $group: {
          _id: null,
          bestScore: { $max: "$overallScore" },
          bestReadiness: { $max: "$readinessScore" },
          attempts: { $sum: 1 },
      } },
    ]).toArray()

    const totalParticipants = await collection.distinct("userId", { company }).then((ids: any[]) => ids.length)
    let userRank: number | null = null
    if (currentBest.length > 0) {
      const currentValue = Number(currentBest[0][rankField]) || 0
      const better = await collection.aggregate([
        ...grouped,
        { $match: { [rankField]: { $gt: currentValue } } },
        { $count: "total" },
      ]).toArray()
      userRank = (better[0]?.total ?? 0) + 1
    }

    const currentUser = currentBest.length > 0 ? {
      bestScore: Number(currentBest[0].bestScore) || 0,
      readinessScore: Number(currentBest[0].bestReadiness) || 0,
      attempts: Number(currentBest[0].attempts) || 0,
    } : null

    return NextResponse.json({ leaderboard, userRank, totalParticipants, currentUser, company, metric })
  } catch (err) {
    console.error("Leaderboard error:", err)
    return NextResponse.json({ leaderboard: [], userRank: null, totalParticipants: 0, metric: "readiness" }, { status: 500 })
  }
}
