import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { AnalyticsService } from "@/backend/lib/services/analytics"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    const analytics = await AnalyticsService.getEnhancedStudentAnalytics(user._id as string)

    return NextResponse.json({
      ...analytics,
      college: {
        name: (user as any).collegeName,
        code: (user as any).collegeCode
      }
    })
  } catch (error) {
    console.error("Get college analytics error:", error)
    return NextResponse.json(
      { error: "Failed to get analytics" },
      { status: 500 }
    )
  }
}
