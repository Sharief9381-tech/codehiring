"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import { Flame, Activity, Hash, Calendar, Link2 } from "lucide-react"

interface ActivityHeatmapProps {
  linkedPlatforms?: Record<string, any>
  lcCalendar?: Record<string, number>
  cfSubmissions?: { creationTimeSeconds: number; verdict: string }[]
  recentActivity?: { platform: string; timestamp: string | Date; type: string }[]
  streak?: number
  ghContributions?: number
  dailyActivity?: Record<string, number>
}

interface DayData {
  date: Date
  dateStr: string
  total: number
  platforms: Record<string, number>
}

const PLATFORM_COLORS: Record<string, string> = {
  leetcode: "#FFA116",
  codeforces: "#1890FF",
  github: "#238636",
  codechef: "#f97316",
  hackerrank: "#00EA64",
  geeksforgeeks: "#2F8D46",
  hackerearth: "#6366f1",
  atcoder: "#8b5cf6",
  spoj: "#f97316",
  kattis: "#a855f7",
  codehiring: "#7c3aed",
}

const PLATFORM_LABELS: Record<string, string> = {
  leetcode: "LeetCode",
  codeforces: "Codeforces",
  github: "GitHub",
  codechef: "CodeChef",
  hackerrank: "HackerRank",
  geeksforgeeks: "GeeksforGeeks",
  hackerearth: "HackerEarth",
  atcoder: "AtCoder",
  spoj: "SPOJ",
  kattis: "Kattis",
  codehiring: "CodeHiring",
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function toDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

function levelColor(n: number): string {
  if (n === 0) return "bg-zinc-200 dark:bg-zinc-800"
  if (n <= 1) return "bg-emerald-200 dark:bg-emerald-950"
  if (n <= 3) return "bg-emerald-400 dark:bg-emerald-700"
  if (n <= 7) return "bg-emerald-500"
  return "bg-emerald-700 dark:bg-emerald-300"
}

function buildMap(
  linkedPlatforms: Record<string, any>,
  lcCalendar?: Record<string, number>,
  cfSubmissions?: { creationTimeSeconds: number; verdict: string }[],
  recentActivity?: { platform: string; timestamp: string | Date; type: string }[],
  dailyActivity?: Record<string, number>,
): Record<string, DayData> {
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  const start = new Date(end)
  start.setDate(start.getDate() - 364)

  const map: Record<string, DayData> = {}
  const cur = new Date(start)
  while (cur <= end) {
    const s = toDateStr(cur)
    map[s] = { date: new Date(cur), dateStr: s, total: 0, platforms: {} }
    cur.setDate(cur.getDate() + 1)
  }

  Object.entries(linkedPlatforms).forEach(([pid, pd]) => {
    if (!pd || typeof pd !== "object") return
    const s = pd.stats
    if (!s) return

    if (pid === "leetcode" && s.submissionCalendar && typeof s.submissionCalendar === "object") {
      Object.entries(s.submissionCalendar as Record<string, number>).forEach(([ts, cnt]) => {
        const d = new Date(Number(ts) * 1000)
        d.setHours(0, 0, 0, 0)
        const k = toDateStr(d)
        if (map[k] && Number(cnt) > 0) {
          map[k].platforms.leetcode = (map[k].platforms.leetcode || 0) + Number(cnt)
          map[k].total += Number(cnt)
        }
      })
    }

    if (pid === "codeforces") {
      const subs: any[] = s.submissions || []
      subs
        .filter((x: any) => x.verdict === "OK")
        .forEach((sub: any) => {
          const d = new Date(sub.creationTimeSeconds * 1000)
          d.setHours(0, 0, 0, 0)
          const k = toDateStr(d)
          if (map[k]) {
            map[k].platforms.codeforces = (map[k].platforms.codeforces || 0) + 1
            map[k].total += 1
          }
        })
    }

    if (pid === "github" && Array.isArray(s.contributionCalendar?.weeks)) {
      s.contributionCalendar.weeks.forEach((w: any) => {
        ;(w.contributionDays || []).forEach((day: any) => {
          const k: string = day.date
          const cnt = Number(day.contributionCount || 0)
          if (k && map[k] && cnt > 0) {
            map[k].platforms.github = (map[k].platforms.github || 0) + cnt
            map[k].total += cnt
          }
        })
      })
    }

    if (pid === "codechef" && s.heatMap && typeof s.heatMap === "object") {
      Object.entries(s.heatMap as Record<string, number>).forEach(([date, cnt]) => {
        const k = date.slice(0, 10)
        if (map[k] && Number(cnt) > 0) {
          map[k].platforms.codechef = (map[k].platforms.codechef || 0) + Number(cnt)
          map[k].total += Number(cnt)
        }
      })
    }

    if (pid === "atcoder" && Array.isArray(s.acSubmissions)) {
      s.acSubmissions.forEach((sub: any) => {
        if (!sub.epoch_second) return
        const d = new Date(sub.epoch_second * 1000)
        d.setHours(0, 0, 0, 0)
        const k = toDateStr(d)
        if (map[k]) {
          map[k].platforms.atcoder = (map[k].platforms.atcoder || 0) + 1
          map[k].total += 1
        }
      })
    }
  })

  if (lcCalendar && !linkedPlatforms.leetcode) {
    Object.entries(lcCalendar).forEach(([ts, cnt]) => {
      const d = new Date(Number(ts) * 1000)
      d.setHours(0, 0, 0, 0)
      const k = toDateStr(d)
      if (map[k] && Number(cnt) > 0) {
        map[k].platforms.leetcode = (map[k].platforms.leetcode || 0) + Number(cnt)
        map[k].total += Number(cnt)
      }
    })
  }
  if (cfSubmissions && !linkedPlatforms.codeforces) {
    cfSubmissions
      .filter((x) => x.verdict === "OK")
      .forEach((sub) => {
        const d = new Date(sub.creationTimeSeconds * 1000)
        d.setHours(0, 0, 0, 0)
        const k = toDateStr(d)
        if (map[k]) {
          map[k].platforms.codeforces = (map[k].platforms.codeforces || 0) + 1
          map[k].total += 1
        }
      })
  }
  if (recentActivity) {
    recentActivity.forEach((act) => {
      if (act.type !== "problem_solved" && act.type !== "contribution") return
      const d = new Date(act.timestamp)
      d.setHours(0, 0, 0, 0)
      const k = toDateStr(d)
      if (map[k] && !map[k].platforms[act.platform]) {
        map[k].platforms[act.platform] = 1
        map[k].total += 1
      }
    })
  }
  if (dailyActivity) {
    Object.entries(dailyActivity).forEach(([dateStr, cnt]) => {
      const k = dateStr.slice(0, 10)
      if (map[k] && cnt > 0) {
        map[k].platforms.codehiring = (map[k].platforms.codehiring || 0) + cnt
        map[k].total += cnt
      }
    })
  }

  return map
}

export function ActivityHeatmap({
  linkedPlatforms = {},
  lcCalendar,
  cfSubmissions,
  recentActivity = [],
  streak = 0,
  dailyActivity = {},
}: ActivityHeatmapProps) {
  const [tooltip, setTooltip] = useState<{ day: DayData; x: number; y: number } | null>(null)

  const hasAnyConnected = useMemo(() => {
    const lpConnected = Object.values(linkedPlatforms || {}).some(
      (p: any) => p && typeof p === "object" && (p.username || p.stats),
    )
    const legacyConnected =
      Boolean(lcCalendar && Object.keys(lcCalendar).length > 0) ||
      Boolean(cfSubmissions && cfSubmissions.length > 0) ||
      Boolean(dailyActivity && Object.keys(dailyActivity).length > 0)
    return lpConnected || legacyConnected
  }, [linkedPlatforms, lcCalendar, cfSubmissions, dailyActivity])

  const { weeks, months, totalActive, totalActivity, platformTotals } = useMemo(() => {
    const map = buildMap(linkedPlatforms, lcCalendar, cfSubmissions, recentActivity, dailyActivity)
    const allDays = Object.values(map).sort((a, b) => a.date.getTime() - b.date.getTime())

    const startPad = allDays[0]?.date.getDay() ?? 0
    const padded: (DayData | null)[] = [...Array(startPad).fill(null), ...allDays]

    const wks: (DayData | null)[][] = []
    for (let i = 0; i < padded.length; i += 7) wks.push(padded.slice(i, i + 7))

    const monthLabels: { label: string; col: number }[] = []
    let lastMonth = -1
    wks.forEach((week, wi) => {
      const first = week.find((d) => d !== null)
      if (first && first.date.getMonth() !== lastMonth) {
        lastMonth = first.date.getMonth()
        monthLabels.push({ label: MONTH_NAMES[lastMonth], col: wi })
      }
    })

    const totals: Record<string, number> = {}
    let active = 0
    let activity = 0
    for (const day of allDays) {
      if (day.total > 0) {
        active += 1
        activity += day.total
      }
      for (const [pid, cnt] of Object.entries(day.platforms)) {
        totals[pid] = (totals[pid] || 0) + cnt
      }
    }

    return { weeks: wks, months: monthLabels, totalActive: active, totalActivity: activity, platformTotals: totals }
  }, [linkedPlatforms, lcCalendar, cfSubmissions, recentActivity, dailyActivity])

  if (!hasAnyConnected) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center space-y-2">
        <Calendar className="h-8 w-8 mx-auto text-muted-foreground/50" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground">No coding platforms connected</p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          Connect GitHub, LeetCode, CodeChef, Codeforces, or AtCoder to populate your 365-day contribution heatmap. Disconnected accounts are never shown as zero activity.
        </p>
        <Link
          href="/student/platforms"
          className="inline-flex items-center gap-1.5 mt-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
        >
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          Connect Platforms
        </Link>
      </div>
    )
  }

  const weekCount = Math.max(weeks.length, 1)
  const platformEntries = Object.entries(platformTotals)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])

  const openTip = (day: DayData, el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    setTooltip({ day, x: r.left + r.width / 2, y: r.top })
  }

  return (
    <div className="select-none w-full space-y-3">
      {/* Responsive full-year grid: fits 100% width on desktop, horizontal scroll only on narrow screens */}
      <div className="flex items-start gap-2 w-full">
        {/* Weekday labels */}
        <div className="hidden sm:grid grid-rows-7 gap-[3px] pt-5 w-8 shrink-0 text-right pr-1">
          {["", "Mon", "", "Wed", "", "Fri", ""].map((lbl, i) => (
            <span key={i} className="text-xs leading-none text-muted-foreground flex items-center justify-end">
              {lbl}
            </span>
          ))}
        </div>

        <div className="flex-1 min-w-0 overflow-x-auto pb-1">
          <div className="min-w-[640px] md:min-w-0 w-full">
            {/* Month labels row positioned proportionally */}
            <div className="relative h-5 mb-1">
              {months.map(({ label, col }, idx) => (
                <span
                  key={`${label}-${idx}`}
                  className="absolute text-xs text-muted-foreground leading-none whitespace-nowrap"
                  style={{ left: `${(col / weekCount) * 100}%` }}
                >
                  {label}
                </span>
              ))}
            </div>

            {/* 53-column responsive grid */}
            <div
              className="grid gap-[2px] lg:gap-[3px] w-full"
              style={{ gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))` }}
              role="grid"
              aria-label="365-day coding activity heatmap"
            >
              {weeks.map((week, wi) => (
                <div key={wi} className="grid grid-rows-7 gap-[2px] lg:gap-[3px]">
                  {week.map((day, di) =>
                    !day ? (
                      <div key={di} className="aspect-square w-full" aria-hidden="true" />
                    ) : (
                      <button
                        key={di}
                        type="button"
                        aria-label={`${day.date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}: ${day.total} activity entries`}
                        className={`aspect-square w-full rounded-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-transform hover:scale-125 ${levelColor(day.total)}`}
                        onMouseEnter={(e) => openTip(day, e.currentTarget)}
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => openTip(day, e.currentTarget)}
                        onBlur={() => setTooltip(null)}
                      />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Platform breakdown badges */}
      {platformEntries.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {platformEntries.map(([pid, cnt]) => (
            <div key={pid} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary border border-border text-xs">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PLATFORM_COLORS[pid] || "#64748b" }} />
              <span className="text-muted-foreground">{PLATFORM_LABELS[pid] || pid}</span>
              <span className="font-semibold text-foreground tabular-nums">{cnt.toLocaleString("en-US")}</span>
            </div>
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span>Less</span>
        {[0, 1, 3, 5, 9].map((n, i) => (
          <span key={i} className={`w-3 h-3 rounded-[2px] shrink-0 ${levelColor(n)}`} aria-hidden="true" />
        ))}
        <span>More</span>
      </div>

      {/* Footer stats */}
      <div className="flex flex-wrap gap-6 pt-3 border-t border-border">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-orange-500 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-foreground tabular-nums">{streak} Days</p>
            <p className="text-xs text-muted-foreground">Current Streak</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-foreground tabular-nums">{totalActive}</p>
            <p className="text-xs text-muted-foreground">Active Days (365d)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Hash className="h-4 w-4 text-blue-500 shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-bold text-foreground tabular-nums">{totalActivity.toLocaleString("en-US")}</p>
            <p className="text-xs text-muted-foreground">Activity Events (not unique solves)</p>
          </div>
        </div>
      </div>

      {/* Accessible floating tooltip */}
      {tooltip && (
        <div
          role="tooltip"
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full"
          style={{ left: Math.max(90, Math.min(window.innerWidth - 90, tooltip.x)), top: Math.max(8, tooltip.y - 8) }}
        >
          <div className="bg-popover border border-border rounded-xl shadow-xl px-3 py-2 min-w-[165px] text-xs">
            <p className="font-semibold text-foreground mb-1">
              {tooltip.day.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
            </p>
            {tooltip.day.total === 0 ? (
              <p className="text-muted-foreground">No recorded activity</p>
            ) : (
              <div className="space-y-1">
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {tooltip.day.total} activity {tooltip.day.total === 1 ? "entry" : "entries"}
                </p>
                {Object.entries(tooltip.day.platforms).map(([pid, cnt]) => (
                  <div key={pid} className="flex items-center justify-between gap-4">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PLATFORM_COLORS[pid] || "#64748b" }} />
                      {PLATFORM_LABELS[pid] || pid}
                    </span>
                    <span className="font-semibold text-foreground tabular-nums">{cnt}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
