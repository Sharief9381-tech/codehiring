/**
 * GET /api/student/monthly-stats?year=2026
 * Returns activity only when dated submission events are available.
 * Lifetime totals are deliberately not spread across months because that
 * would invent historical activity.
 */
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { UserModel } from "@/lib/models/user"

const DAY_MS = 24 * 60 * 60 * 1000
const WINDOW_DAYS = 126

function toDate(value: unknown): Date | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value < 1e12 ? value * 1000 : value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (typeof value === "string" && value.trim()) {
    const numeric = Number(value)
    const date = new Date(Number.isFinite(numeric) ? (numeric < 1e12 ? numeric * 1000 : numeric) : value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const requestedYear = Number.parseInt(searchParams.get("year") || String(new Date().getFullYear()), 10)
    const year = Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 2100
      ? requestedYear
      : new Date().getFullYear()

    const doc = await UserModel.findById(user._id as string)
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 })

    const linkedPlatforms: Record<string, any> = (doc as any).linkedPlatforms || {}
    const monthly: Record<string, number> = {}
    const daily: number[] = Array(WINDOW_DAYS).fill(0)
    const now = new Date()
    const windowStart = new Date(now.getTime() - (WINDOW_DAYS - 1) * DAY_MS)
    const rollingMonthStart = new Date(now.getFullYear(), now.getMonth() - 11, 1)
    const seen = new Set<string>()
    let datedEvents = 0

    const addEvent = (platform: string, problemId: unknown, dateValue: unknown) => {
      const date = toDate(dateValue)
      if (!date || date > now) return
      const problem = String(problemId ?? "").trim()
      if (!problem) return
      const key = `${platform}:${problem}`
      if (seen.has(key)) return
      seen.add(key)
      datedEvents++

      if (date >= rollingMonthStart && date <= now) {
        const monthKey = `${year}-${String(date.getMonth() + 1).padStart(2, "0")}`
        monthly[monthKey] = (monthly[monthKey] || 0) + 1
      }
      if (date >= windowStart) {
        const dayIndex = Math.floor((new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
          new Date(windowStart.getFullYear(), windowStart.getMonth(), windowStart.getDate()).getTime()) / DAY_MS)
        if (dayIndex >= 0 && dayIndex < WINDOW_DAYS) daily[dayIndex]++
      }
    }

    for (const [platformId, platformData] of Object.entries(linkedPlatforms)) {
      const stats = platformData && typeof platformData === "object" ? (platformData as any).stats : null
      if (!stats) continue

      if (platformId === "leetcode") {
        // recentAcSubmissions is an accepted-only collection in the platform
        // adapter. Generic recentSubmissions must carry an explicit accepted status.
        const acceptedOnly: any[] = Array.isArray(stats.recentAcSubmissions) ? stats.recentAcSubmissions : []
        const recent: any[] = Array.isArray(stats.recentSubmissions) ? stats.recentSubmissions : []
        for (const sub of acceptedOnly) {
          addEvent(platformId, sub.titleSlug || sub.title || sub.id, sub.timestamp || sub.time || sub.date)
        }
        for (const sub of recent) {
          if (sub.statusDisplay === "Accepted" || sub.status === "AC" || sub.verdict === "OK") {
            addEvent(platformId, sub.titleSlug || sub.title || sub.id, sub.timestamp || sub.time || sub.date)
          }
        }
      } else if (platformId === "codeforces") {
        const submissions: any[] = Array.isArray(stats.submissions) ? stats.submissions : []
        for (const sub of submissions) {
          if (sub.verdict !== "OK") continue
          const problemId = sub.problem?.contestId && sub.problem?.index
            ? `${sub.problem.contestId}-${sub.problem.index}`
            : sub.problem?.name
          addEvent(platformId, problemId, sub.creationTimeSeconds)
        }
      }
    }

    const availableYears = [year]
    const responseData = Array.from({ length: 12 }, (_, month) => {
      const key = `${year}-${String(month + 1).padStart(2, "0")}`
      return { month: new Date(year, month, 1).toLocaleString("en", { month: "short" }), problems: monthly[key] || 0 }
    })

    return NextResponse.json({
      year,
      monthly,
      daily,
      data: responseData,
      hasHistoricalData: datedEvents > 0,
      availableYears,
      activityWindowDays: WINDOW_DAYS,
    })
  } catch (err) {
    console.error("monthly-stats error:", err)
    return NextResponse.json({ error: "Failed to load monthly stats" }, { status: 500 })
  }
}
