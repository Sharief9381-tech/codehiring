import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { AnalyticsService } from "@/backend/lib/services/analytics"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const analytics = await AnalyticsService.getPersonalAnalytics(user._id as string)
    return NextResponse.json(analytics)
  } catch (error) {
    console.error("Get analytics error:", error)
    return NextResponse.json({
      hasStats: false,
      message: "Connect platforms and sync stats to see detailed analytics",
      linkedPlatforms: [],
      totalPlatforms: 0,
    })
  }
}
