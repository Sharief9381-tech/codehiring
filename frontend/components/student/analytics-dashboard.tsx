"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts"
import {
  RefreshCw,
  Code2,
  Activity,
  CheckCircle2,
  TrendingUp,
  Trophy,
  Award,
  Flame,
  CalendarDays,
  ExternalLink,
  AlertCircle,
  FileCode2,
  Info,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { PlatformLogo } from "@/frontend/components/student/platform-logo"
import {
  extractDashboardMetrics,
  formatDateTime,
} from "@/frontend/components/student/dashboard/helpers"
import {
  DATE_RANGE_LABELS,
  buildActivitySeries,
  computeDsaTopics,
  computeOverallKpis,
  computePeriodMetrics,
  extractDatedData,
  type DateRangeKey,
} from "@/frontend/components/student/analytics/helpers"
import { RATING_BENCHMARKS } from "@/shared/score"
import type { StudentProfile } from "@/shared/types"

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const GUEST_PROFILE_KEY = "codehiring-guest-profile"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i

const PLATFORM_LEFT_ACCENT: Record<string, string> = {
  leetcode: "border-l-[4px] border-l-orange-500",
  hackerrank: "border-l-[4px] border-l-emerald-500",
  geeksforgeeks: "border-l-[4px] border-l-lime-600",
  codechef: "border-l-[4px] border-l-amber-800 dark:border-l-amber-600",
  codeforces: "border-l-[4px] border-l-rose-500",
  atcoder: "border-l-[4px] border-l-violet-500",
  hackerearth: "border-l-[4px] border-l-fuchsia-500",
  github: "border-l-[4px] border-l-zinc-700 dark:border-l-zinc-300",
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--foreground)",
}

export function AnalyticsDashboard({ student: initialStudent }: { student: StudentProfile }) {
  const isGuestMode = !MONGO_ID_RE.test(String(initialStudent?._id ?? ""))
  const [student, setStudent] = useState<any>(initialStudent)
  const [dailyActivity, setDailyActivity] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [range, setRange] = useState<DateRangeKey>("30d")
  const [granularity, setGranularity] = useState<"daily" | "monthly">("daily")

  // Hydrate guest-connected platforms & profile edits so Analytics stays in sync with Dashboard & Profile
  useEffect(() => {
    if (!isGuestMode) return
    try {
      const rawProfile = window.localStorage.getItem(GUEST_PROFILE_KEY)
      const guestProfile = rawProfile ? JSON.parse(rawProfile) : null
      const rawPlatforms = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
      const guestPlatforms = rawPlatforms ? JSON.parse(rawPlatforms) : null

      if ((guestProfile && typeof guestProfile === "object") || (guestPlatforms && typeof guestPlatforms === "object")) {
        setStudent((prev: any) => ({
          ...prev,
          ...(guestProfile && typeof guestProfile === "object" ? guestProfile : {}),
          linkedPlatforms: {
            ...(prev?.linkedPlatforms || {}),
            ...(guestPlatforms && typeof guestPlatforms === "object" ? guestPlatforms : {}),
          },
        }))
      }
    } catch {
      // Ignore malformed storage
    }
  }, [isGuestMode])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/student/first-year-progress", { cache: "no-store" })
      if (res.ok) {
        const json = await res.json().catch(() => null)
        if (json?.dailyActivity && typeof json.dailyActivity === "object") {
          setDailyActivity(json.dailyActivity)
        }
      } else if (res.status >= 500) {
        setError("Could not load backend activity history. Showing connected platform data only.")
      }
    } catch {
      setError("Network error loading activity history. Showing connected platform data only.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleSync = async () => {
    const entries = Object.entries(student?.linkedPlatforms || {}).filter(
      ([, data]) => data && typeof data === "object" && (data as any).username,
    )
    if (entries.length === 0) return

    setSyncing(true)
    setError(null)
    try {
      if (isGuestMode) {
        const updated: Record<string, any> = { ...(student?.linkedPlatforms || {}) }
        let okCount = 0
        await Promise.all(
          entries.map(async ([pid, data]) => {
            const username = (data as any).username
            try {
              const res = await fetch("/api/platforms/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ platform: pid, username, includeStats: true }),
              })
              const json = await res.json().catch(() => null)
              if (res.ok && json?.verified && json?.fullStats) {
                updated[pid] = {
                  ...(data as any),
                  stats: json.fullStats,
                  lastSync: new Date().toISOString(),
                  error: undefined,
                }
                okCount++
              }
            } catch {
              // Keep existing stats
            }
          }),
        )
        try {
          window.localStorage.setItem(GUEST_PLATFORMS_KEY, JSON.stringify(updated))
        } catch {
          // Ignore storage errors
        }
        setStudent((prev: any) => ({ ...prev, linkedPlatforms: updated }))
        if (okCount > 0) {
          toast.success(`Synced ${okCount}/${entries.length} platform${entries.length === 1 ? "" : "s"}.`)
        } else {
          setError("Could not refresh platform stats right now.")
        }
      } else {
        const res = await fetch("/api/platforms/sync", { method: "POST" })
        if (!res.ok) throw new Error("failed")
        const freshRes = await fetch("/api/student/profile", { cache: "no-store" })
        const fresh = await freshRes.json().catch(() => null)
        if (fresh?.user) setStudent(fresh.user)
        await loadData()
        toast.success("Platform stats synced!")
      }
    } catch {
      setError("Failed to sync platform statistics. Please try again.")
    } finally {
      setSyncing(false)
    }
  }

  const lp = (student?.linkedPlatforms || {}) as Record<string, any>
  const metrics = useMemo(() => extractDashboardMetrics(student), [student])
  const kpis = useMemo(() => computeOverallKpis(lp), [lp])
  const dated = useMemo(() => extractDatedData(lp, dailyActivity), [lp, dailyActivity])
  const period = useMemo(() => computePeriodMetrics(dated.allDaily, range), [dated.allDaily, range])
  const activitySeries = useMemo(
    () => buildActivitySeries(dated.allDaily, range, granularity),
    [dated.allDaily, range, granularity],
  )
  const dsaTopics = useMemo(() => computeDsaTopics(lp), [lp])
  const lastSyncLabel = formatDateTime(metrics.lastSyncedAt)

  // Real Easy / Medium / Hard statistics (LeetCode)
  const difficulty = useMemo(() => {
    const lc = lp.leetcode?.stats
    if (!lc) return null
    const easy = Number(lc.easySolved ?? 0)
    const medium = Number(lc.mediumSolved ?? 0)
    const hard = Number(lc.hardSolved ?? 0)
    const total = easy + medium + hard
    if (total === 0) return null
    return {
      total,
      items: [
        { label: "Easy", count: easy, pct: Math.round((easy / total) * 100), bar: "bg-emerald-500" },
        { label: "Medium", count: medium, pct: Math.round((medium / total) * 100), bar: "bg-violet-400" },
        { label: "Hard", count: hard, pct: Math.round((hard / total) * 100), bar: "bg-violet-600" },
      ],
    }
  }, [lp])

  // Topics that actually have verified solved/attempted data
  const activeTopics = useMemo(
    () => dsaTopics.filter((t) => t.solved !== null && t.attempted !== null),
    [dsaTopics],
  )
  const strongestTopics = useMemo(
    () => [...activeTopics].sort((a, b) => (b.solved ?? 0) - (a.solved ?? 0)).slice(0, 3),
    [activeTopics],
  )
  const weakestTopics = useMemo(
    () =>
      [...activeTopics]
        .sort((a, b) => (a.successRatePct ?? 0) - (b.successRatePct ?? 0))
        .slice(0, 3),
    [activeTopics],
  )

  // Coding platforms only (GitHub gets its own dedicated section 5 below)
  const codingPlatforms = useMemo(
    () => metrics.platforms.filter((p) => p.id !== "github"),
    [metrics.platforms],
  )

  // Real GitHub statistics
  const githubStats = useMemo(() => {
    const s = lp.github?.stats
    if (!s) return null
    const langs =
      s.languages && typeof s.languages === "object"
        ? Object.entries(s.languages)
          .map(([name, count]) => ({ name, count: Number(count) }))
          .filter((x) => x.count > 0)
          .sort((a, b) => b.count - a.count)
        : []
    const totalLangRepos = langs.reduce((sum, l) => sum + l.count, 0)
    // Only report commits separately if explicitly present; never pass contributions off as commits
    const commitsCount = typeof s.totalCommits === "number" ? s.totalCommits : null
    return {
      username: metrics.platforms.find((p) => p.id === "github")?.username ?? s.username ?? "",
      profileUrl: metrics.platforms.find((p) => p.id === "github")?.profileUrl ?? null,
      publicRepos: typeof s.publicRepos === "number" ? s.publicRepos : null,
      totalContributions: typeof s.totalContributions === "number" ? s.totalContributions : null,
      commitsCount,
      followers: typeof s.followers === "number" ? s.followers : null,
      langs,
      totalLangRepos,
    }
  }, [lp, metrics.platforms])

  if (loading && metrics.platformCount === 0) {
    return (
      <div className="max-w-screen-2xl mx-auto w-full space-y-4">
        <div className="h-12 w-64 rounded-xl bg-muted/60 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-muted/60 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-muted/60 animate-pulse" />
      </div>
    )
  }

  return (
    <div className="max-w-screen-2xl mx-auto w-full space-y-5 pb-8">
      {/* ══ HEADER + DATE RANGE FILTER ══════════════════════════════ */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between px-1">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Analytics</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {student?.name ?? "Student"}
            {lastSyncLabel ? ` · Last synced ${lastSyncLabel}` : " · Not synced yet"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 gap-0.5"
            role="group"
            aria-label="Date range"
          >
            {(["7d", "30d", "3m", "6m", "1y"] as DateRangeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                aria-pressed={range === key}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${range === key
                  ? "bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
              >
                {key}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handleSync}
            disabled={syncing || metrics.platformCount === 0}
            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/25 disabled:opacity-60 disabled:hover:translate-y-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
            {syncing ? "Syncing..." : "Sync Stats"}
          </Button>
        </div>
      </header>

      {/* Error banner (non-blocking) */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-xs text-foreground">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-destructive shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadData()} className="h-7 text-xs shrink-0">
            Retry
          </Button>
        </div>
      )}

      {/* Empty state when zero platforms linked */}
      {metrics.platformCount === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-3">
          <Code2 className="h-8 w-8 text-violet-600 dark:text-violet-400 mx-auto" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-foreground">No coding platforms connected yet</h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              Connect LeetCode, HackerRank, CodeChef, GeeksforGeeks, or GitHub to populate your analytics with real data.
            </p>
          </div>
          <Button
            asChild
            size="sm"
            className="rounded-xl bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 border-0"
          >
            <Link href="/student/platforms">Connect Platforms</Link>
          </Button>
        </section>
      ) : (
        <>
          {/* ══ 1. PERFORMANCE SUMMARY ════════════════════════════════ */}
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <h2 className="text-base font-bold text-foreground">Performance Summary</h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Info className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                Cross-platform totals may overlap; missing API data shows Unavailable.
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                {
                  label: "Total Solved",
                  value: kpis.totalProblemsSolved !== null ? kpis.totalProblemsSolved.toLocaleString("en-US") : "Unavailable",
                  sub: `${codingPlatforms.length} coding platform${codingPlatforms.length === 1 ? "" : "s"}`,
                  icon: Code2,
                  iconColor: "text-violet-600 dark:text-violet-400",
                  hoverCls: "hover:border-violet-500/45 hover:bg-violet-500/[0.06]",
                  leftAccent: "border-l-[4px] border-l-violet-500",
                },
                {
                  label: "Submissions",
                  value: kpis.totalSubmissions !== null ? kpis.totalSubmissions.toLocaleString("en-US") : "Unavailable",
                  sub: kpis.totalSubmissions !== null ? "Codeforces feed" : "Not provided",
                  icon: Activity,
                  iconColor: "text-amber-600 dark:text-amber-400",
                  hoverCls: "hover:border-amber-500/45 hover:bg-amber-500/[0.06]",
                  leftAccent: "border-l-[4px] border-l-amber-500",
                },
                {
                  label: "Successful",
                  value: kpis.successfulSubmissions !== null ? kpis.successfulSubmissions.toLocaleString("en-US") : "Unavailable",
                  sub: kpis.successfulSubmissions !== null ? "Verdict OK" : "Not provided",
                  icon: CheckCircle2,
                  iconColor: "text-emerald-600 dark:text-emerald-400",
                  hoverCls: "hover:border-emerald-500/45 hover:bg-emerald-500/[0.06]",
                  leftAccent: "border-l-[4px] border-l-emerald-500",
                },
                {
                  label: "Success Rate",
                  value: kpis.successRatePct !== null ? `${kpis.successRatePct}%` : "Unavailable",
                  sub: kpis.successRatePct !== null ? "OK / total" : "Needs attempts",
                  icon: TrendingUp,
                  iconColor: "text-teal-600 dark:text-teal-400",
                  hoverCls: "hover:border-teal-600/45 hover:bg-teal-500/[0.06]",
                  leftAccent: "border-l-[4px] border-l-teal-600",
                },
                {
                  label: "Coding Rating",
                  value: kpis.peakRating !== null ? kpis.peakRating.toLocaleString("en-US") : "Unavailable",
                  sub: kpis.peakRatingPlatform ?? "No rated account",
                  icon: Award,
                  iconColor: "text-rose-600 dark:text-rose-400",
                  hoverCls: "hover:border-rose-500/45 hover:bg-rose-500/[0.06]",
                  leftAccent: "border-l-[4px] border-l-rose-500",
                },
                {
                  label: "Contests",
                  value: kpis.totalContests !== null ? kpis.totalContests.toLocaleString("en-US") : "Unavailable",
                  sub: kpis.contestSources.length > 0 ? kpis.contestSources.join(", ") : "Not provided",
                  icon: Trophy,
                  iconColor: "text-fuchsia-600 dark:text-fuchsia-400",
                  hoverCls: "hover:border-fuchsia-500/45 hover:bg-fuchsia-500/[0.06]",
                  leftAccent: "border-l-[4px] border-l-fuchsia-500",
                },
              ].map((tile) => {
                const Icon = tile.icon
                const isUnavailable = tile.value === "Unavailable"
                return (
                  <div
                    key={tile.label}
                    className={`rounded-xl border border-border ${tile.leftAccent} bg-card p-3.5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${tile.hoverCls}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground truncate">{tile.label}</span>
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${tile.iconColor}`}
                        aria-hidden="true"
                      />
                    </div>
                    <p
                      className={`mt-2 tabular-nums leading-tight ${isUnavailable ? "text-sm font-semibold text-muted-foreground" : "text-xl font-extrabold text-foreground"
                        }`}
                    >
                      {tile.value}
                    </p>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{tile.sub}</p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* ══ 2. CODING ACTIVITY ════════════════════════════════════ */}
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-foreground">Coding Activity</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {dated.sources.length > 0
                    ? `Real dated activity from ${dated.sources.join(", ")} (${DATE_RANGE_LABELS[range]}).`
                    : "Sync platforms with dated history to view daily and monthly activity."}
                </p>
              </div>
              <div
                className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 gap-0.5"
                role="group"
                aria-label="Activity granularity"
              >
                {(["daily", "monthly"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGranularity(g)}
                    aria-pressed={granularity === g}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold capitalize transition-all duration-200 ${granularity === g
                      ? "bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border/80 border-l-[3px] border-l-orange-500 bg-muted/20 px-3.5 py-2.5 flex items-center justify-between gap-2 transition-all duration-200 hover:bg-orange-500/[0.06]">
                <div>
                  <p className="text-xs text-muted-foreground">Current Streak</p>
                  <p className="text-lg font-extrabold tabular-nums text-foreground">
                    {period.hasDataInWindow ? `${period.currentStreak} days` : "Unavailable"}
                  </p>
                </div>
                <Flame className="h-4 w-4 text-orange-500 shrink-0" aria-hidden="true" />
              </div>
              <div className="rounded-xl border border-border/80 border-l-[3px] border-l-lime-600 bg-muted/20 px-3.5 py-2.5 flex items-center justify-between gap-2 transition-all duration-200 hover:bg-lime-500/[0.06]">
                <div>
                  <p className="text-xs text-muted-foreground">Active Days ({range})</p>
                  <p className="text-lg font-extrabold tabular-nums text-foreground">
                    {period.hasDataInWindow ? period.activeDays : "Unavailable"}
                  </p>
                </div>
                <CalendarDays className="h-4 w-4 text-lime-600 dark:text-lime-400 shrink-0" aria-hidden="true" />
              </div>
              <div className="rounded-xl border border-border/80 border-l-[3px] border-l-purple-500 bg-muted/20 px-3.5 py-2.5 transition-all duration-200 hover:bg-purple-500/[0.06]">
                <p className="text-xs text-muted-foreground">Total in {DATE_RANGE_LABELS[range]}</p>
                <p className="text-lg font-extrabold tabular-nums text-foreground">
                  {period.hasDataInWindow ? period.currentTotal.toLocaleString("en-US") : "Unavailable"}
                </p>
              </div>
              <div className="rounded-xl border border-border/80 border-l-[3px] border-l-pink-500 bg-muted/20 px-3.5 py-2.5 transition-all duration-200 hover:bg-pink-500/[0.06]">
                <p className="text-xs text-muted-foreground">vs Previous {range}</p>
                <p className="text-lg font-extrabold tabular-nums text-foreground">
                  {period.deltaPct !== null
                    ? `${period.deltaPct >= 0 ? "+" : ""}${period.deltaPct}%`
                    : "Unavailable"}
                </p>
              </div>
            </div>

            {period.hasDataInWindow ? (
              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activitySeries} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      interval={granularity === "daily" && activitySeries.length > 30 ? Math.floor(activitySeries.length / 8) : 0}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                    <Tooltip
                      wrapperStyle={{ zIndex: 30 }}
                      cursor={{ fill: "rgba(124, 58, 237, 0.08)" }}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                      labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                    />
                    <Bar dataKey="count" name="Activity" fill="#7c3aed" radius={[5, 5, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                No dated activity synced yet. Click Sync Stats above to pull GitHub, LeetCode, CodeChef, or Codeforces history.
              </div>
            )}
          </section>

          {/* ══ 3. PROBLEM ANALYSIS ═══════════════════════════════════ */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Easy / Medium / Hard */}
            <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-4 md:p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 space-y-4">
              <div>
                <h2 className="text-base font-bold text-foreground">Problem Difficulty</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {difficulty ? `Easy, Medium, and Hard counts from LeetCode (${difficulty.total} solved).` : "Link LeetCode to view difficulty counts."}
                </p>
              </div>

              {difficulty ? (
                <div className="space-y-3">
                  {difficulty.items.map((item) => (
                    <div
                      key={item.label}
                      className={`rounded-xl border border-border/80 border-l-[4px] ${item.label === "Easy"
                        ? "border-l-emerald-500"
                        : item.label === "Medium"
                          ? "border-l-amber-500"
                          : "border-l-rose-500"
                        } bg-muted/20 p-3 space-y-1.5 transition-all duration-200 hover:bg-violet-500/[0.06]`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">{item.label}</span>
                        <span className="font-bold tabular-nums text-foreground">
                          {item.count}{" "}
                          <span className="font-normal text-muted-foreground">({item.pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${item.bar}`} style={{ width: `${item.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                  Unavailable — LeetCode difficulty breakdown not synced.
                </div>
              )}
            </div>

            {/* Topic-wise + Strongest & Weakest */}
            <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-4 md:p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-foreground">Topic Analysis</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {activeTopics.length > 0
                      ? "Topic-wise solved counts, strongest, and weakest topics (from Codeforces tags)."
                      : "Requires tagged submission history (e.g. Codeforces). No topics are invented."}
                  </p>
                </div>
              </div>

              {activeTopics.length > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-3 space-y-1.5">
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Strongest Topics</p>
                      {strongestTopics.map((t) => (
                        <div key={t.topic} className="flex items-center justify-between text-xs">
                          <span className="text-foreground font-medium">{t.topic}</span>
                          <span className="tabular-nums font-bold text-foreground">{t.solved} solved</span>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3 space-y-1.5">
                      <p className="text-xs font-bold text-amber-700 dark:text-amber-400">Weakest Topics</p>
                      {weakestTopics.map((t) => (
                        <div key={t.topic} className="flex items-center justify-between text-xs">
                          <span className="text-foreground font-medium">{t.topic}</span>
                          <span className="tabular-nums font-bold text-foreground">{t.successRatePct}% rate</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {activeTopics.map((t) => (
                      <div key={t.topic} className="rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-foreground">{t.topic}</span>
                        <span className="tabular-nums font-bold text-foreground shrink-0">{t.solved}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-foreground">Topic-wise breakdown unavailable</p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Your currently linked accounts do not expose per-topic solved tags. Connect Codeforces (which provides tagged submission history) to unlock topic strengths and weaknesses.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* ══ 4. PLATFORM COMPARISON & ANALYTICS ════════════════════ */}
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-foreground">Platform Comparison ({codingPlatforms.length})</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Share of solved problems, normalized contest benchmarks, and side-by-side efficiency metrics.
                </p>
              </div>
              <Link href="/student/platforms" className="text-xs font-semibold text-foreground hover:text-violet-700 dark:hover:text-violet-300">
                Manage platforms →
              </Link>
            </div>

            {codingPlatforms.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                No competitive coding platforms connected yet.
              </div>
            ) : (() => {
              const barHex: Record<string, string> = {
                leetcode: "#f97316",
                codechef: "#92400e",
                geeksforgeeks: "#65a30d",
                hackerrank: "#10b981",
                hackerearth: "#d946ef",
                codeforces: "#f43f5e",
                atcoder: "#eab308",
              }
              const rows = codingPlatforms.map((platform) => {
                const s = lp[platform.id]?.stats ?? {}
                const badgeSolved =
                  platform.id === "hackerrank" && Array.isArray(s.badges)
                    ? s.badges.reduce((sum: number, b: any) => sum + (Number(b?.solved) || 0), 0)
                    : 0
                const solved = Number(s.totalSolved ?? s.problemsSolved ?? 0) || badgeSolved || 0
                const contestsCount =
                  Array.isArray(s.contests) && s.contests.length > 0
                    ? s.contests.length
                    : typeof s.contestsParticipated === "number"
                      ? s.contestsParticipated
                      : typeof s.attendedContestsCount === "number"
                        ? s.attendedContestsCount
                        : Array.isArray(s.contests) && (platform.id === "hackerrank" || platform.id === "hackerearth")
                          ? 0
                          : null
                const ratingRaw =
                  platform.id === "leetcode"
                    ? Number(s.contestRating ?? 0) || 0
                    : platform.id === "geeksforgeeks" || platform.id === "hackerrank"
                      ? 0
                      : Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0))
                const bench = RATING_BENCHMARKS[platform.id]?.benchmark ?? null
                const benchPct = ratingRaw > 0 && bench ? Math.min(100, Math.round((ratingRaw / bench) * 100)) : null
                const scoreLabel =
                  ratingRaw > 0
                    ? `${Math.round(ratingRaw).toLocaleString("en-US")} rating`
                    : platform.id === "geeksforgeeks" && Number(s.codingScore) > 0
                      ? `${Number(s.codingScore).toLocaleString("en-US")} score`
                      : platform.id === "hackerrank" && Number(s.totalScore) > 0
                        ? `${Number(s.totalScore).toLocaleString("en-US")} pts`
                        : platform.id === "hackerearth" && Number(s.points ?? s.totalScore) > 0
                          ? `${Number(s.points ?? s.totalScore).toLocaleString("en-US")} pts`
                          : "—"
                const efficiency =
                  platform.id === "leetcode" && typeof s.acceptanceRate === "number"
                    ? `${s.acceptanceRate}% accepted`
                    : platform.id === "codechef"
                      ? [s.stars ? String(s.stars) : "", Number(s.highestRating) > 0 ? `Max ${Number(s.highestRating).toLocaleString("en-US")}` : ""].filter(Boolean).join(" · ") || "—"
                      : platform.id === "geeksforgeeks"
                        ? Number(s.longestStreak) > 0
                          ? `${s.longestStreak}d best streak`
                          : Number(s.potdsSolved) > 0
                            ? `${s.potdsSolved} POTDs`
                            : Number(s.articlesPublished) > 0
                              ? `${s.articlesPublished} articles`
                              : "Active profile"
                        : platform.id === "hackerearth" && Number(s.solutionsSubmitted) > 0
                          ? `${Math.round((solved / Number(s.solutionsSubmitted)) * 100)}% (${solved}/${s.solutionsSubmitted})`
                          : platform.id === "hackerrank" && Array.isArray(s.badges)
                            ? `${s.badges.length} badge${s.badges.length === 1 ? "" : "s"}`
                            : "—"
                const rank =
                  Number(s.ranking) > 0
                    ? `#${Number(s.ranking).toLocaleString("en-US")}`
                    : Number(s.globalRank) > 0
                      ? `#${Number(s.globalRank).toLocaleString("en-US")}`
                      : s.instituteRank
                        ? String(s.instituteRank)
                        : "—"

                return {
                  platform,
                  solved,
                  contestsCount,
                  ratingRaw,
                  bench,
                  benchPct,
                  scoreLabel,
                  efficiency,
                  rank,
                  color: barHex[platform.id] ?? "#8b5cf6",
                }
              })
              const totalSolvedSum = rows.reduce((sum, r) => sum + r.solved, 0)

              return (
                <div className="space-y-2.5">
                  {[...rows]
                    .sort((a, b) => b.solved - a.solved)
                      .map((r) => {
                        const pctNum =
                          totalSolvedSum > 0 && r.solved > 0
                            ? Math.round((r.solved / totalSolvedSum) * 100)
                            : 0
                        const pills = [
                          r.scoreLabel !== "—" ? r.scoreLabel : "",
                          r.efficiency !== "—" ? r.efficiency : "",
                          r.contestsCount !== null && r.contestsCount > 0
                            ? `${r.contestsCount} contest${r.contestsCount === 1 ? "" : "s"}`
                            : "",
                          r.rank !== "—" ? r.rank : "",
                        ].filter(Boolean)

                        return (
                          <div
                            key={r.platform.id}
                            style={{ borderLeftWidth: 4, borderLeftColor: r.color }}
                            className="rounded-xl border border-border bg-muted/15 px-4 py-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted/35 hover:shadow-xs"
                          >
                            {/* Platform identity */}
                            <div className="flex items-center gap-2.5 min-w-[180px] shrink-0">
                              <PlatformLogo platformId={r.platform.id} size="sm" />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-foreground truncate">{r.platform.name}</p>
                                <p className="text-xs text-muted-foreground truncate">@{r.platform.username}</p>
                              </div>
                            </div>

                            {/* Inline solved share bar */}
                            <div className="flex-1 min-w-0 space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-foreground tabular-nums">
                                  {r.solved.toLocaleString("en-US")} {r.platform.id === "hackerrank" ? "track solved" : "solved"}
                                </span>
                                <span className="font-bold tabular-nums text-muted-foreground">{pctNum}% share</span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{ width: `${pctNum}%`, backgroundColor: r.color }}
                                />
                              </div>
                            </div>

                            {/* Real populated metric chips only */}
                            {pills.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 lg:justify-end lg:max-w-[360px] shrink-0">
                                {pills.map((pill) => (
                                  <span
                                    key={pill}
                                    className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground tabular-nums whitespace-nowrap"
                                  >
                                    {pill}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                </div>
              )
            })()}
          </section>

          {/* ══ 5. GITHUB STATISTICS ══════════════════════════════════ */}
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5 shadow-xs transition-all duration-200 hover:border-emerald-500/45 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <PlatformLogo platformId="github" />
                <div>
                  <h2 className="text-base font-bold text-foreground">GitHub Statistics</h2>
                  <p className="text-xs text-muted-foreground">
                    {githubStats ? `@${githubStats.username}` : "Connect GitHub to track repositories and languages."}
                  </p>
                </div>
              </div>
              {githubStats?.profileUrl && (
                <a
                  href={githubStats.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:text-emerald-700 dark:hover:text-emerald-400"
                >
                  Open GitHub <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            {githubStats ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-6 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border/80 border-l-[3px] border-l-teal-500 bg-muted/20 p-3.5 transition-all duration-200 hover:bg-teal-500/[0.06]">
                    <p className="text-xs text-muted-foreground">Repositories</p>
                    <p className="text-2xl font-extrabold tabular-nums text-foreground mt-1">
                      {githubStats.publicRepos !== null ? githubStats.publicRepos : "Unavailable"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/80 border-l-[3px] border-l-green-600 bg-muted/20 p-3.5 transition-all duration-200 hover:bg-green-500/[0.06]">
                    <p className="text-xs text-muted-foreground">Contributions (1y)</p>
                    <p className="text-2xl font-extrabold tabular-nums text-foreground mt-1">
                      {githubStats.totalContributions !== null ? githubStats.totalContributions.toLocaleString("en-US") : "Unavailable"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/80 border-l-[3px] border-l-amber-700 dark:border-l-amber-500 bg-muted/20 p-3.5 transition-all duration-200 hover:bg-amber-500/[0.06]">
                    <p className="text-xs text-muted-foreground">Commits</p>
                    <p className={`mt-1 tabular-nums ${githubStats.commitsCount !== null ? "text-2xl font-extrabold text-foreground" : "text-sm font-semibold text-muted-foreground"}`}>
                      {githubStats.commitsCount !== null ? githubStats.commitsCount.toLocaleString("en-US") : "Unavailable"}
                    </p>
                    {githubStats.commitsCount === null && (
                      <p className="text-xs text-muted-foreground mt-0.5">Included inside contributions</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-border/80 border-l-[3px] border-l-pink-500 bg-muted/20 p-3.5 transition-all duration-200 hover:bg-pink-500/[0.06]">
                    <p className="text-xs text-muted-foreground">Followers</p>
                    <p className="text-2xl font-extrabold tabular-nums text-foreground mt-1">
                      {githubStats.followers !== null ? githubStats.followers.toLocaleString("en-US") : "Unavailable"}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-6 rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-foreground inline-flex items-center gap-1.5">
                      <FileCode2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      Programming Languages
                    </p>
                    {githubStats.totalLangRepos > 0 && (
                      <span className="text-xs text-muted-foreground">
                        Across {githubStats.totalLangRepos} recent repos
                      </span>
                    )}
                  </div>

                  {githubStats.langs.length > 0 ? (
                    <div className="space-y-2.5">
                      {githubStats.langs.map((lang) => {
                        const pct = Math.round((lang.count / githubStats.totalLangRepos) * 100)
                        return (
                          <div key={lang.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-foreground">{lang.name}</span>
                              <span className="tabular-nums text-muted-foreground">
                                {lang.count} repo{lang.count === 1 ? "" : "s"} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No language metadata returned yet.</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                GitHub account is not connected yet. Link GitHub on the Platforms page to view repositories, contributions, and languages.
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
