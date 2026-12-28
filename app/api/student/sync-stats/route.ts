import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { enforceResourceBudget } from "@/backend/lib/api-security-policy"
import { UserModel } from "@/backend/lib/models/user"
import { PlatformAggregator } from "@/backend/lib/services/platform-aggregator"

export async function POST() {
  const flagRes = requireFeatureEnabled("external_sync")
  if (flagRes) return flagRes
  const { user, userId, response: _authRes } = await requireRole(["student"])
  if (_authRes) return _authRes

  const budget = await enforceResourceBudget({
    action: "sync-stats",
    category: "report_generate",
    userId,
    userRole: String(user.role ?? "student"),
    dailyUserLimit: 30,
    maxUserConcurrent: 1,
    maxGlobalConcurrent: 30,
    leaseTtlMs: 90_000,
  })
  if (!budget.allowed && budget.response) return budget.response

  try {
    const student = await UserModel.findById(userId)
    if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 })

    const linkedPlatforms = ((student as any).linkedPlatforms || {}) as Record<string, any>

    if (Object.keys(linkedPlatforms).length === 0) {
      return NextResponse.json({ error: "No platforms linked" }, { status: 400 })
    }

    // Pass full platform data (including cached stats) so aggregator can use them
    const aggregatedStats = await PlatformAggregator.updateUserAggregatedStats(userId, linkedPlatforms)
    return NextResponse.json({ success: true, stats: aggregatedStats, message: "Stats synchronized successfully" })
  } catch (error) {
    console.error("Sync stats error:", error)
    return NextResponse.json({ error: "Failed to sync stats" }, { status: 500 })
  } finally {
    await budget.release()
  }
}

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const student = await UserModel.findById(user._id as string)
    return NextResponse.json({
      stats: (student as any)?.aggregatedStats || null,
      lastUpdate: (student as any)?.lastStatsUpdate || null,
      hasStats: !!(student as any)?.aggregatedStats,
    })
  } catch {
    return NextResponse.json({ stats: null, lastUpdate: null, hasStats: false })
  }
}
