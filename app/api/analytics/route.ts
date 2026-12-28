import { NextResponse } from "next/server"
import { Analytics } from "@/backend/lib/analytics"
import { requireAdmin } from "@/backend/lib/auth-guards"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"

const ALLOWED_EVENT_TYPES = new Set([
  "page_view",
  "user_action",
  "feature_use",
  "button_click",
  "search",
  "signup_funnel",
])

export async function GET(request: Request) {
  try {
    const { response } = await requireAdmin()
    if (response) return response
    const { searchParams } = new URL(request.url)
    const timeRange = searchParams.get('timeRange') as 'today' | 'week' | 'month' | 'all' || 'week'

    const analytics = await Analytics.getAnalytics(timeRange)

    return NextResponse.json({
      success: true,
      data: analytics,
      generatedAt: new Date().toISOString()
    })
  } catch (error) {
    console.error("Analytics API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch analytics data" },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    const ip = getIP(request)
    const rl = await rateLimitDistributed(`analytics:${ip}`, "analytics-track", 60, 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many events" },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
        },
      )
    }
    const body = await request.json().catch(() => ({}))
    const rawType = String(body?.type ?? "page_view")
    const type = ALLOWED_EVENT_TYPES.has(rawType) ? rawType : "user_action"
    const page = typeof body?.page === "string" ? body.page.slice(0, 200) : undefined
    const action = typeof body?.action === "string" ? body.action.slice(0, 120) : undefined
    const metadata = body?.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {}
    const userAgent = request.headers.get('user-agent') || 'unknown'

    await Analytics.track({
      type: type as any,
      page,
      action,
      metadata,
    }, {
      ip,
      userAgent,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Analytics tracking error:", error)
    return NextResponse.json(
      { error: "Failed to track event" },
      { status: 500 }
    )
  }
}
