/**
 * GET /api/student/monthly-stats
 * Builds activity and coding insights only from dated, cached platform records.
 * LeetCode calendar values are submission counts (not accepted-solve counts);
 * Codeforces events count accepted submissions; GitHub values are contributions.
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

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export async function GET() {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    const doc = await UserModel.findById(user._id as string)
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 })

    const linkedPlatforms: Record<string, any> = (doc as any).linkedPlatforms || {}
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    start.setDate(start.getDate() - (WINDOW_DAYS - 1))
    const daily = Array(WINDOW_DAYS).fill(0) as number[]
    const sourceCounts: Record<string, number> = {}
    const monthly: Record<string, number> = {}
    const languages: Record<string, number> = {}
    const recentAccepted: Array<{ platform: string; title: string; language?: string; difficulty?: string; date: string }> = []
    const difficulty = { easy: 0, medium: 0, hard: 0 }
    let hasActivityHistory = false
    let leetcodeSubmissions = 0
    let codeforcesAccepted = 0
    let githubContributions = 0

    const addActivity = (platform: string, dateValue: unknown, countValue: unknown) => {
      const date = toDate(dateValue)
      const count = Math.max(0, Math.floor(Number(countValue) || 0))
      if (!date || date > now || count === 0) return
      const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate())
      const index = Math.floor((dateOnly.getTime() - start.getTime()) / DAY_MS)
      if (index >= 0 && index < WINDOW_DAYS) {
        daily[index] += count
        hasActivityHistory = true
        sourceCounts[platform] = (sourceCounts[platform] || 0) + count
      }
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
      monthly[monthKey] = (monthly[monthKey] || 0) + count
    }

    for (const [platformId, platformData] of Object.entries(linkedPlatforms)) {
      const stats = platformData && typeof platformData === "object" ? (platformData as any).stats : null
      if (!stats) continue
      const platform = platformId.toLowerCase()

      if (platform === "leetcode") {
        difficulty.easy += Number(stats.easySolved) || 0
        difficulty.medium += Number(stats.mediumSolved) || 0
        difficulty.hard += Number(stats.hardSolved) || 0
        const calendar = stats.submissionCalendar
        if (calendar && typeof calendar === "object" && !Array.isArray(calendar)) {
          for (const [timestamp, count] of Object.entries(calendar)) {
            const date = toDate(Number(timestamp))
            if (date) { leetcodeSubmissions += Number(count) || 0; addActivity("LeetCode submissions", date, count) }
          }
        }
        const recent: any[] = Array.isArray(stats.recentAcSubmissions) ? stats.recentAcSubmissions : []
        for (const sub of recent) {
          const date = toDate(sub.timestamp || sub.time || sub.date)
          if (!date) continue
          recentAccepted.push({
            platform: "LeetCode",
            title: String(sub.title || sub.titleSlug || "Accepted submission"),
            language: sub.lang || sub.language || undefined,
            difficulty: sub.difficulty || undefined,
            date: date.toISOString(),
          })
        }
      }

      if (platform === "codeforces") {
        const submissions: any[] = Array.isArray(stats.submissions) ? stats.submissions : []
        const seenAccepted = new Set<string>()
        for (const sub of submissions) {
          const date = toDate(sub.creationTimeSeconds)
          if (sub.verdict === "OK") {
            codeforcesAccepted++
            const problemKey = sub.problem?.name || `${sub.creationTimeSeconds}:${sub.problem?.rating || ""}`
            if (!seenAccepted.has(problemKey)) {
              seenAccepted.add(problemKey)
              recentAccepted.push({
                platform: "Codeforces",
                title: String(sub.problem?.name || "Accepted problem"),
                language: sub.language || undefined,
                difficulty: sub.problem?.rating ? String(sub.problem.rating) : undefined,
                date: date?.toISOString() || "",
              })
            }
          }
          if (date) addActivity("Codeforces submissions", date, 1)
        }
      }

      if (platform === "github") {
        const calendar = stats.contributionCalendar
        const weeks = Array.isArray(calendar?.weeks) ? calendar.weeks : []
        let hasFullContributionCalendar = false
        for (const week of weeks) {
          for (const day of week.contributionDays || []) {
            const count = Number(day.contributionCount) || 0
            if (day.date && Number.isFinite(count)) hasFullContributionCalendar = true
            githubContributions += count
            addActivity("GitHub contributions", day.date, count)
          }
        }

        // If GitHub GraphQL contribution-calendar data is unavailable, use only
        // dated public events returned by GitHub's events API. This is a limited
        // activity window, not a substitute for lifetime/yearly contribution totals.
        if (!hasFullContributionCalendar) {
          const publicDays = Array.isArray(stats.publicActivityCalendar?.days)
            ? stats.publicActivityCalendar.days
            : []
          for (const day of publicDays) {
            addActivity("GitHub public events", day.date, day.count)
          }
        }
        for (const [language, count] of Object.entries(stats.languages || {})) {
          languages[language] = (languages[language] || 0) + (Number(count) || 0)
        }
      }
    }

    recentAccepted.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    const monthKeys = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
    })
    const monthlyData = monthKeys.map(key => ({
      month: new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleString("en", { month: "short" }),
      activity: monthly[key] || 0,
    }))
    const languageData = Object.entries(languages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([language, repositories]) => ({ language, repositories }))

    return NextResponse.json({
      daily,
      monthly: monthlyData,
      hasActivityHistory,
      activityWindowDays: WINDOW_DAYS,
      activitySources: sourceCounts,
      difficulty,
      languageData,
      recentAccepted: recentAccepted.slice(0, 5),
      codingCounts: {
        leetcodeSubmissions,
        codeforcesAccepted,
        githubContributions,
      },
    })
  } catch (err) {
    console.error("monthly-stats error:", err)
    return NextResponse.json({ error: "Failed to load coding insights" }, { status: 500 })
  }
}
