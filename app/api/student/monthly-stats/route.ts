
import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DAY_MS = 24 * 60 * 60 * 1000
const HEATMAP_DAYS = 18 * 7

function toDate(value: unknown): Date | null {
  if (typeof value !== "number" && typeof value !== "string") return null

  const numeric = typeof value === "number" ? value : Number(value)
  const date = Number.isFinite(numeric)
    ? new Date(numeric < 1e12 ? numeric * 1000 : numeric)
    : new Date(String(value))

  return Number.isNaN(date.getTime()) ? null : date
}

function isAcceptedLeetCodeSubmission(submission: any): boolean {
  return submission?.statusDisplay === "Accepted" || submission?.status === "AC"
}

export async function GET(request: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const { searchParams } = new URL(request.url)
    const requestedYear = Number(searchParams.get("year") || new Date().getUTCFullYear())
    const currentYear = new Date().getUTCFullYear()

    if (!Number.isInteger(requestedYear) || requestedYear < 2000 || requestedYear > currentYear + 1) {
      return NextResponse.json({ error: "Invalid year" }, { status: 400 })
    }

    const doc = ObjectId.isValid(String(user._id ?? ""))
      ? await UserModel.findById(user._id as string)
      : user
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 })

    const linkedPlatforms: Record<string, any> = (doc as any).linkedPlatforms || {}
    const monthly: Record<string, number> = {}
    const dailyCounts = new Map<string, number>()
    const sources: string[] = []
    const seen = new Set<string>()

    const addVerifiedActivity = (platform: string, problemKey: string, date: Date) => {
      if (date.getUTCFullYear() !== requestedYear) return

      const uniqueKey = `${platform}:${problemKey}`
      if (seen.has(uniqueKey)) return
      seen.add(uniqueKey)

      const monthKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
      monthly[monthKey] = (monthly[monthKey] || 0) + 1

      const dayKey = date.toISOString().slice(0, 10)
      dailyCounts.set(dayKey, (dailyCounts.get(dayKey) || 0) + 1)

      if (!sources.includes(platform)) sources.push(platform)
    }

    for (const [platformId, platformData] of Object.entries(linkedPlatforms)) {
      const stats = platformData && typeof platformData === "object"
        ? (platformData as any).stats
        : null

      if (!stats) continue

      if (platformId === "leetcode") {
        const submissions: any[] = stats.recentSubmissions || stats.recentAcSubmissions || []

        for (const submission of submissions) {
          if (!isAcceptedLeetCodeSubmission(submission)) continue

          const date = toDate(submission.timestamp ?? submission.time)
          const problemKey = submission.titleSlug || submission.title || submission.id

          if (date && problemKey != null) {
            addVerifiedActivity("leetcode", String(problemKey), date)
          }
        }
      }

      if (platformId === "codeforces") {
        const submissions: any[] = stats.submissions || []

        for (const submission of submissions) {
          if (submission.verdict !== "OK" || !submission.creationTimeSeconds) continue

          const date = toDate(submission.creationTimeSeconds)
          const problemKey = submission.problem?.contestId && submission.problem?.index
            ? `${submission.problem.contestId}-${submission.problem.index}`
            : submission.problem?.name

          if (date && problemKey) {
            addVerifiedActivity("codeforces", String(problemKey), date)
          }
        }
      }
    }

    const now = new Date()
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    const daily = Array.from({ length: HEATMAP_DAYS }, (_, index) => {
      const date = new Date(todayUtc - (HEATMAP_DAYS - 1 - index) * DAY_MS)
      const key = date.toISOString().slice(0, 10)
      return dailyCounts.get(key) || 0
    })

    const data = MONTH_NAMES.map((month, index) => {
      const key = `${requestedYear}-${String(index + 1).padStart(2, "0")}`
      return { month, problems: monthly[key] || 0 }
    })

    return NextResponse.json({
      year: requestedYear,
      monthly,
      daily,
      data,
      hasHistoricalData: seen.size > 0,
      sources,
      availableYears: [currentYear],
    })
  } catch (error) {
    console.error("monthly-stats error:", error)
    return NextResponse.json({ error: "Failed to load monthly statistics" }, { status: 500 })
  }
}
