import { NextResponse } from "next/server"
import { getCurrentUser } from "@/backend/lib/auth"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { enforceResourceBudget } from "@/backend/lib/api-security-policy"
import { UserModel } from "@/backend/lib/models/user"
import { PlatformSyncService } from "@/backend/lib/services/platform-sync"
import { aggregateStudentStats } from "@/backend/lib/services/stats-aggregator"

export async function POST() {
  const flagRes = requireFeatureEnabled("external_sync")
  if (flagRes) return flagRes
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const userId = user._id as string
    const budget = await enforceResourceBudget({
      action: "platforms-sync",
      category: "ai_request",
      userId,
      userRole: String((user as any).role ?? "student"),
      dailyUserLimit: 30,
      maxUserConcurrent: 1,
      maxGlobalConcurrent: 25,
      leaseTtlMs: 60_000,
    })
    if (!budget.allowed && budget.response) return budget.response
    try {
      const student = await UserModel.findById(userId)
      if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 })

      const linkedPlatforms = (student as any).linkedPlatforms || {}
      const total = Object.keys(linkedPlatforms).length

      if (total === 0) {
        return NextResponse.json({ success: true, results: [], summary: { total: 0, successful: 0, failed: 0 } })
      }

      const results = await PlatformSyncService.syncUserPlatforms(userId)
      let aggregatedStats = null
      try {
        aggregatedStats = await aggregateStudentStats(userId)
      } catch (e) {
        console.error("Aggregation error:", e)
      }
      const successful = results.filter((r: any) => r.success).length
      const updatedStudent = await UserModel.findById(userId)

      return NextResponse.json({
        success: true,
        results,
        syncedAt: new Date(),
        stats: aggregatedStats,
        summary: { total: results.length, successful, failed: results.length - successful },
        linkedPlatforms: (updatedStudent as any)?.linkedPlatforms || {},
      })
    } finally {
      await budget.release()
    }
  } catch (error) {
    console.error("Platform sync error:", error)
    return NextResponse.json({ error: "Failed to sync platforms" }, { status: 500 })
  }
}

export async function GET() {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const student = await UserModel.findById(user._id as string)
    return NextResponse.json({
      linkedPlatforms: (student as any)?.linkedPlatforms || {},
      stats: (student as any)?.stats || {},
      lastSync: (student as any)?.updatedAt || null,
    })
  } catch {
    return NextResponse.json({ linkedPlatforms: {}, stats: {}, lastSync: null })
  }
}
