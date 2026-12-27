"use client"

import { useEffect, useState, useCallback, useMemo, useRef } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts"
import {
  RefreshCw,
  Check,
  Code2,
  Flame,
  CalendarDays,
  Trophy,
  Zap,
  TrendingUp,
  TrendingDown,
  Award,
  AlertCircle,
  Target,
  BarChart3,
  Eye,
  X,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { PlatformLogo } from "@/frontend/components/student/platform-logo"
import {
  extractDashboardMetrics,
  formatDateTime,
} from "@/frontend/components/student/dashboard/helpers"
import {
  DATE_RANGE_DAYS,
  DATE_RANGE_LABELS,
  buildActivityBreakdownSeries,
  computeDsaTopics,
  computeOverallKpis,
  computePeriodMetrics,
  extractDatedData,
  formatSourceBreakdownText,
  formatSourceUnit,
  type ActivityBreakdownPoint,
  type ActivityGranularity,
  type DateRangeKey,
} from "@/frontend/components/student/analytics/helpers"
import { AnalyticsEmptyState } from "@/frontend/components/student/analytics/analytics-empty-state"
import { AnalyticsSkeleton } from "@/frontend/components/student/analytics/analytics-skeleton"
import { InsightsPanel } from "@/frontend/components/student/analytics/insights-panel"
import { RATING_BENCHMARKS, getCodeHiringScoreBreakdown } from "@/shared/score"
import type { StudentProfile } from "@/shared/types"

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const GUEST_PROFILE_KEY = "codehiring-guest-profile"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i

const RANGE_OPTIONS: Array<{ key: DateRangeKey; label: string }> = [
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "3m", label: "3M" },
  { key: "6m", label: "6M" },
  { key: "1y", label: "1Y" },
]

const PLATFORM_BAR_HEX: Record<string, string> = {
  leetcode: "#f97316",
  codechef: "#b45309",
  geeksforgeeks: "#65a30d",
  hackerrank: "#10b981",
  hackerearth: "#d946ef",
  codeforces: "#f43f5e",
  atcoder: "#eab308",
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--foreground)",
  boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.25)",
}

const SOURCE_DOT_HEX: Record<string, string> = {
  GitHub: "#22C55E",
  LeetCode: "#F97316",
  CodeChef: "#B45309",
  Codeforces: "#EF4444",
  AtCoder: "#EAB308",
  CodeHiring: "#8B5CF6",
}

function ActivityBreakdownTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ payload?: ActivityBreakdownPoint }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload
  if (!point) return null
  const entries = Object.entries(point.breakdown || {})
    .filter(([, cnt]) => cnt > 0)
    .sort((a, b) => b[1] - a[1])

  return (
    <div style={TOOLTIP_STYLE} className="px-3.5 py-2.5 min-w-[190px] space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">No recorded activity</p>
      ) : (
        <div className="space-y-1">
          {entries.map(([src, cnt]) => (
            <div key={src} className="flex items-center justify-between gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: SOURCE_DOT_HEX[src] ?? "#8B5CF6" }}
                  aria-hidden="true"
                />
                {src}
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                {cnt.toLocaleString("en-US")}{" "}
                <span className="font-normal text-muted-foreground">{formatSourceUnit(src, cnt)}</span>
              </span>
            </div>
          ))}
          {entries.length > 1 && (
            <div className="pt-1 mt-1 border-t border-zinc-200 dark:border-white/[0.08] flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Total</span>
              <span className="font-bold tabular-nums text-foreground">
                {point.count.toLocaleString("en-US")}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const CARD_CLASS =
  "rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] shadow-xs transition-colors motion-reduce:transition-none"

const RATED_PLATFORM_IDS = new Set(["leetcode", "codechef", "codeforces", "atcoder", "hackerearth"])

interface ContestHistoryPoint {
  label: string
  name: string
  rating: number
  change: number
  rank: number
}

interface RatedPlatformEntry {
  id: string
  name: string
  color: string
  currentRating: number | null
  maxRating: number | null
  contestsCount: number | null
  rankLabel: string | null
  starsLabel: string | null
  benchmark: number | null
  history: ContestHistoryPoint[]
}

function DeltaPill({ deltaPct, label }: { deltaPct: number | null; label: string }) {
  if (deltaPct === null) {
    return <span className="text-xs text-muted-foreground">{label}</span>
  }
  const positive = deltaPct >= 0
  const Icon = positive ? TrendingUp : TrendingDown
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
        positive
          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
          : "bg-red-500/12 text-red-700 dark:text-red-400"
      }`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {positive ? "+" : ""}
      {deltaPct}% {label}
    </span>
  )
}

export function AnalyticsDashboard({ student: initialStudent }: { student: StudentProfile }) {
  const isGuestMode = !MONGO_ID_RE.test(String(initialStudent?._id ?? ""))
  const [student, setStudent] = useState<any>(initialStudent)
  const [dailyActivity, setDailyActivity] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncedRecently, setSyncedRecently] = useState(false)
  const [range, setRange] = useState<DateRangeKey>("30d")
  const [activityGranularity, setActivityGranularity] = useState<ActivityGranularity>("daily")
  const [progressGranularity, setProgressGranularity] = useState<"weekly" | "monthly">("weekly")
  const [selectedContestPlatform, setSelectedContestPlatform] = useState<string>("")
  const [demoMode] = useState(false)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
    }
  }, [])

  // Hydrate guest-connected platforms & profile edits so Analytics stays in sync with Dashboard & Profile
  useEffect(() => {
    if (!isGuestMode) return
    try {
      const rawProfile = window.localStorage.getItem(GUEST_PROFILE_KEY)
      const guestProfile = rawProfile ? JSON.parse(rawProfile) : null
      const rawPlatforms = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
      const guestPlatforms = rawPlatforms ? JSON.parse(rawPlatforms) : null

      if (
        (guestProfile && typeof guestProfile === "object") ||
        (guestPlatforms && typeof guestPlatforms === "object")
      ) {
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
    if (demoMode) return
    const entries = Object.entries(student?.linkedPlatforms || {}).filter(
      ([, data]) => data && typeof data === "object" && (data as any).username,
    )
    if (entries.length === 0) return

    setSyncing(true)
    setSyncedRecently(false)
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
          setSyncedRecently(true)
          if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
          syncTimerRef.current = setTimeout(() => setSyncedRecently(false), 3000)
          toast.success(`Synced ${okCount}/${entries.length} platform${entries.length === 1 ? "" : "s"}.`)
        } else {
          setError("Could not refresh platform stats right now. Please try again.")
        }
      } else {
        const res = await fetch("/api/platforms/sync", { method: "POST" })
        if (!res.ok) throw new Error("failed")
        const freshRes = await fetch("/api/student/profile", { cache: "no-store" })
        const fresh = await freshRes.json().catch(() => null)
        if (fresh?.user) setStudent(fresh.user)
        await loadData()
        setSyncedRecently(true)
        if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
        syncTimerRef.current = setTimeout(() => setSyncedRecently(false), 3000)
        toast.success("Platform stats synced!")
      }
    } catch {
      setError("Failed to sync platform statistics. Please try again.")
    } finally {
      setSyncing(false)
    }
  }

  // Real student records only — no sample/demo preview mode
  const realMetrics = useMemo(() => extractDashboardMetrics(student), [student])
  const isRealEmpty = realMetrics.platformCount === 0
  const showEmptyState = isRealEmpty

  const activeStudent = student
  const activeDailyActivity = dailyActivity
  const lp = (activeStudent?.linkedPlatforms || {}) as Record<string, any>

  const metrics = useMemo(() => extractDashboardMetrics(activeStudent), [activeStudent])
  const scoreBreakdown = useMemo(() => getCodeHiringScoreBreakdown(activeStudent), [activeStudent])
  const kpis = useMemo(() => computeOverallKpis(lp), [lp])
  const dated = useMemo(() => extractDatedData(lp, activeDailyActivity), [lp, activeDailyActivity])
  const period = useMemo(() => computePeriodMetrics(dated.allDaily, range), [dated.allDaily, range])
  const monthlyPeriod = useMemo(() => computePeriodMetrics(dated.allDaily, "30d"), [dated.allDaily])

  const activitySeries = useMemo(
    () => buildActivityBreakdownSeries(dated.allDaily, dated.dailyBySource, range, activityGranularity),
    [dated.allDaily, dated.dailyBySource, range, activityGranularity],
  )
  const progressRange: DateRangeKey =
    progressGranularity === "monthly" && (range === "7d" || range === "30d") ? "6m" : range
  const progressSeries = useMemo(
    () => buildActivityBreakdownSeries(dated.allDaily, dated.dailyBySource, progressRange, progressGranularity),
    [dated.allDaily, dated.dailyBySource, progressRange, progressGranularity],
  )
  const windowSourceSummary = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const days = DATE_RANGE_DAYS[range]
    const start = new Date(today)
    start.setDate(start.getDate() - (days - 1))
    const startKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
    const totals: Record<string, number> = {}
    for (const [k, srcMap] of dated.dailyBySource.entries()) {
      if (k < startKey || k > todayKey) continue
      for (const [src, cnt] of Object.entries(srcMap)) {
        if (cnt > 0) totals[src] = (totals[src] ?? 0) + cnt
      }
    }
    return formatSourceBreakdownText(totals)
  }, [dated.dailyBySource, range])

  const dsaTopics = useMemo(() => computeDsaTopics(lp), [lp])
  const lastSyncLabel = demoMode ? "Sample dataset" : formatDateTime(metrics.lastSyncedAt)

  // Real Easy / Medium / Hard difficulty breakdown (LeetCode)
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
      easy,
      medium,
      hard,
      items: [
        { label: "Easy", count: easy, pct: Math.round((easy / total) * 100), hex: "#22C55E" },
        { label: "Medium", count: medium, pct: Math.round((medium / total) * 100), hex: "#F59E0B" },
        { label: "Hard", count: hard, pct: Math.round((hard / total) * 100), hex: "#EF4444" },
      ],
    }
  }, [lp])

  // Verified topic analysis — strict sample-size threshold (never classifies 100% or tiny samples as weaknesses)
  const activeTopics = useMemo(
    () =>
      dsaTopics
        .filter((t) => t.solved !== null && t.attempted !== null)
        .sort((a, b) => (b.attempted ?? 0) - (a.attempted ?? 0)),
    [dsaTopics],
  )
  const strongestTopics = useMemo(
    () =>
      activeTopics
        .filter((t) => t.classification === "strong")
        .sort((a, b) => (b.successRatePct ?? 0) - (a.successRatePct ?? 0) || (b.solved ?? 0) - (a.solved ?? 0))
        .slice(0, 4),
    [activeTopics],
  )
  const weakestTopics = useMemo(
    () =>
      activeTopics
        .filter((t) => t.classification === "needs_improvement")
        .sort((a, b) => (a.successRatePct ?? 0) - (b.successRatePct ?? 0) || (b.attempted ?? 0) - (a.attempted ?? 0))
        .slice(0, 4),
    [activeTopics],
  )
  const insufficientTopics = useMemo(
    () => activeTopics.filter((t) => t.classification === "insufficient_data"),
    [activeTopics],
  )

  // Competitive coding platforms (GitHub gets its own card below)
  const codingPlatforms = useMemo(
    () => metrics.platforms.filter((p) => p.id !== "github"),
    [metrics.platforms],
  )

  // Platform Comparison Rows data (preserved user-preferred design)
  const platformRows = useMemo(() => {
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
              : null
      const ratingRaw =
        platform.id === "leetcode"
          ? Number(s.contestRating ?? 0) || 0
          : platform.id === "geeksforgeeks" || platform.id === "hackerrank"
            ? 0
            : Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0))

      const scoreLabel =
        ratingRaw > 0
          ? `${Math.round(ratingRaw).toLocaleString("en-US")} rating`
          : platform.id === "geeksforgeeks" && Number(s.codingScore) > 0
            ? `${Number(s.codingScore).toLocaleString("en-US")} score`
            : platform.id === "hackerrank" && Number(s.totalScore) > 0
              ? `${Number(s.totalScore).toLocaleString("en-US")} pts`
              : platform.id === "hackerearth" && Number(s.points ?? s.totalScore) > 0
                ? `${Number(s.points ?? s.totalScore).toLocaleString("en-US")} pts`
                : ""

      const efficiency =
        platform.id === "leetcode" && typeof s.acceptanceRate === "number"
          ? `${s.acceptanceRate}% accepted`
          : platform.id === "codechef"
            ? [
                s.stars ? String(s.stars) : "",
                Number(s.highestRating) > 0 ? `Max ${Number(s.highestRating).toLocaleString("en-US")}` : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : platform.id === "geeksforgeeks"
              ? Number(s.longestStreak) > 0
                ? `${s.longestStreak}d best streak`
                : Number(s.potdsSolved) > 0
                  ? `${s.potdsSolved} POTDs`
                  : Number(s.articlesPublished) > 0
                    ? `${s.articlesPublished} articles`
                    : ""
              : platform.id === "hackerearth" && Number(s.solutionsSubmitted) > 0
                ? `${Math.round((solved / Number(s.solutionsSubmitted)) * 100)}% (${solved}/${s.solutionsSubmitted})`
                : platform.id === "hackerrank" && Array.isArray(s.badges) && s.badges.length > 0
                  ? `${s.badges.length} badge${s.badges.length === 1 ? "" : "s"}`
                  : ""

      const rank =
        Number(s.ranking) > 0
          ? `#${Number(s.ranking).toLocaleString("en-US")}`
          : Number(s.globalRank) > 0
            ? `#${Number(s.globalRank).toLocaleString("en-US")}`
            : s.instituteRank
              ? String(s.instituteRank)
              : ""

      const pills = [
        scoreLabel,
        efficiency,
        contestsCount !== null && contestsCount > 0
          ? `${contestsCount} contest${contestsCount === 1 ? "" : "s"}`
          : "",
        rank,
      ].filter(Boolean)

      return {
        platform,
        solved,
        pills,
        color: PLATFORM_BAR_HEX[platform.id] ?? "#8B5CF6",
      }
    })

    const maxSolved = rows.reduce((m, r) => Math.max(m, r.solved), 0)
    const sorted = [...rows].sort((a, b) => b.solved - a.solved)
    return { rows: sorted, maxSolved }
  }, [codingPlatforms, lp])

  // Separate contest rating entries — NEVER mix incompatible rating scales
  const ratedPlatforms = useMemo<RatedPlatformEntry[]>(() => {
    const list: RatedPlatformEntry[] = []
    for (const platform of codingPlatforms) {
      if (!RATED_PLATFORM_IDS.has(platform.id)) continue
      const s = lp[platform.id]?.stats ?? {}
      const rawHistory: any[] = Array.isArray(s.contests) ? [...s.contests] : []
      // Always order chronologically (oldest -> newest) so rating trend reads left-to-right accurately
      const hasTs = rawHistory.length > 1 && rawHistory.every((c) => Number(c?.ratingUpdateTimeSeconds ?? 0) > 0)
      const hasIds = rawHistory.length > 1 && rawHistory.every((c) => Number(c?.contestId ?? 0) > 0)
      if (hasTs) {
        rawHistory.sort((a, b) => Number(a.ratingUpdateTimeSeconds) - Number(b.ratingUpdateTimeSeconds))
      } else if (hasIds) {
        rawHistory.sort((a, b) => Number(a.contestId) - Number(b.contestId))
      } else if (
        rawHistory.length > 1 &&
        Number(rawHistory[0]?.oldRating ?? -1) === Number(rawHistory[rawHistory.length - 1]?.newRating ?? -2)
      ) {
        rawHistory.reverse()
      }

      const history: ContestHistoryPoint[] = rawHistory
        .map((c, idx) => ({
          label: `#${idx + 1}`,
          name: String(c?.contestName ?? c?.name ?? `Contest ${idx + 1}`),
          rating: Number(c?.newRating ?? c?.rating ?? 0),
          change: Number(c?.ratingChange ?? (c?.newRating != null && c?.oldRating != null ? Number(c.newRating) - Number(c.oldRating) : 0)),
          rank: Number(c?.rank ?? 0),
        }))
        .filter((h) => h.rating > 0)
        .slice(-20)

      const currentRatingVal =
        platform.id === "leetcode"
          ? Number(s.contestRating ?? 0)
          : Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0))
      const maxRatingVal = Math.max(
        Number(s.highestRating ?? 0),
        Number(s.maxRating ?? 0),
        history.length > 0 ? Math.max(...history.map((h) => h.rating)) : 0,
        currentRatingVal,
      )
      const contestsCount =
        rawHistory.length > 0
          ? rawHistory.length
          : typeof s.contestsParticipated === "number"
            ? s.contestsParticipated
            : typeof s.attendedContestsCount === "number"
              ? s.attendedContestsCount
              : null

      if (currentRatingVal <= 0 && history.length === 0) continue

      const rankNum = Number(s.ranking ?? s.globalRank ?? 0)
      list.push({
        id: platform.id,
        name: platform.name,
        color: PLATFORM_BAR_HEX[platform.id] ?? "#8B5CF6",
        currentRating: currentRatingVal > 0 ? Math.round(currentRatingVal) : null,
        maxRating: maxRatingVal > 0 ? Math.round(maxRatingVal) : null,
        contestsCount,
        rankLabel: rankNum > 0 ? `#${rankNum.toLocaleString("en-US")}` : null,
        starsLabel: s.stars ? String(s.stars) : s.rank ? String(s.rank) : null,
        benchmark: RATING_BENCHMARKS[platform.id]?.benchmark ?? null,
        history,
      })
    }
    // Prefer a platform with real chartable history first
    return list.sort((a, b) => Number(b.history.length > 0) - Number(a.history.length > 0))
  }, [codingPlatforms, lp])

  const activeContestPlatform = useMemo(() => {
    if (ratedPlatforms.length === 0) return null
    return ratedPlatforms.find((p) => p.id === selectedContestPlatform) ?? ratedPlatforms[0]
  }, [ratedPlatforms, selectedContestPlatform])

  const githubContribs =
    typeof lp.github?.stats?.totalContributions === "number"
      ? lp.github.stats.totalContributions
      : null

  if (loading && isRealEmpty && !demoMode) {
    return (
      <div className="max-w-screen-2xl mx-auto w-full">
        <AnalyticsSkeleton />
      </div>
    )
  }

  const controlsDisabled = showEmptyState

  const kpiCards = [
    {
      label: "Total Solved",
      value: kpis.totalProblemsSolved !== null ? kpis.totalProblemsSolved.toLocaleString("en-US") : "—",
      icon: Code2,
      iconBg: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
      accentHex: "#8B5CF6",
      hoverCls: "hover:border-violet-500/45 hover:bg-violet-500/[0.06] dark:hover:bg-violet-500/[0.08]",
      footer: (
        <span className="text-xs text-muted-foreground">
          {kpis.totalProblemsSolved !== null
            ? `${codingPlatforms.length} platform${codingPlatforms.length === 1 ? "" : "s"} · overlap possible`
            : "No solved data yet"}
        </span>
      ),
    },
    {
      label: "Current Streak",
      value: period.hasDataInWindow ? `${period.currentStreak}d` : "—",
      icon: Flame,
      iconBg: "bg-orange-500/12 text-orange-600 dark:text-orange-400",
      accentHex: "#F97316",
      hoverCls: "hover:border-orange-500/45 hover:bg-orange-500/[0.06] dark:hover:bg-orange-500/[0.08]",
      footer: (
        <span className="text-xs text-muted-foreground">
          {period.hasDataInWindow
            ? period.currentStreak > 0
              ? "Consecutive active days"
              : "Log today to restart"
            : "Needs dated history"}
        </span>
      ),
    },
    {
      label: `Active Days (${range.toUpperCase()})`,
      value: period.hasDataInWindow ? period.activeDays.toLocaleString("en-US") : "—",
      icon: CalendarDays,
      iconBg: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
      accentHex: "#22C55E",
      hoverCls: "hover:border-emerald-500/45 hover:bg-emerald-500/[0.06] dark:hover:bg-emerald-500/[0.08]",
      footer: (
        <span className="text-xs text-muted-foreground">
          {period.hasDataInWindow
            ? `Avg ${period.avgPerActiveDay}/day · of ${DATE_RANGE_DAYS[range]}d`
            : "Needs dated history"}
        </span>
      ),
    },
    {
      label: "Contests Attended",
      value: kpis.totalContests !== null ? kpis.totalContests.toLocaleString("en-US") : "—",
      icon: Trophy,
      iconBg: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
      accentHex: "#F59E0B",
      hoverCls: "hover:border-amber-500/45 hover:bg-amber-500/[0.06] dark:hover:bg-amber-500/[0.08]",
      footer: (
        <span className="text-xs text-muted-foreground truncate">
          {kpis.contestSources.length > 0 ? kpis.contestSources.join(", ") : "No rated contests"}
        </span>
      ),
    },
    {
      label: `Longest Streak`,
      value: period.hasDataInWindow ? `${period.longestStreak}d` : "—",
      icon: Zap,
      iconBg: "bg-fuchsia-500/12 text-fuchsia-600 dark:text-fuchsia-400",
      accentHex: "#D946EF",
      hoverCls: "hover:border-fuchsia-500/45 hover:bg-fuchsia-500/[0.06] dark:hover:bg-fuchsia-500/[0.08]",
      footer: (
        <span className="text-xs text-muted-foreground">
          {period.hasDataInWindow ? `Peak run in ${DATE_RANGE_LABELS[range]}` : "Needs dated history"}
        </span>
      ),
    },
    {
      label: "Monthly Progress",
      value: monthlyPeriod.hasDataInWindow ? monthlyPeriod.currentTotal.toLocaleString("en-US") : "—",
      icon: TrendingUp,
      iconBg: "bg-teal-500/12 text-teal-600 dark:text-teal-400",
      accentHex: "#14B8A6",
      hoverCls: "hover:border-teal-500/45 hover:bg-teal-500/[0.06] dark:hover:bg-teal-500/[0.08]",
      footer: monthlyPeriod.hasDataInWindow ? (
        <DeltaPill deltaPct={monthlyPeriod.deltaPct} label={monthlyPeriod.deltaPct !== null ? "vs prior 30d" : "last 30d"} />
      ) : (
        <span className="text-xs text-muted-foreground">Needs dated history</span>
      ),
    },
  ]

  return (
    <div className="max-w-screen-2xl mx-auto w-full space-y-6 pb-10">

      {/* ══ HEADER ═════════════════════════════════════════════════ */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground leading-tight">
            Coding Analytics
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  demoMode
                    ? "bg-amber-500"
                    : metrics.platformCount > 0
                      ? "bg-emerald-500"
                      : "bg-zinc-400"
                }`}
                aria-hidden="true"
              />
              {lastSyncLabel ? `Synced ${lastSyncLabel}` : "Not synced yet"}
            </span>
            <span className="text-zinc-300 dark:text-white/15" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#18181F] px-2.5 py-0.5 text-xs font-medium text-foreground">
              {metrics.platformCount} platform{metrics.platformCount === 1 ? "" : "s"} connected
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            className={`inline-flex rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-1 gap-0.5 ${
              controlsDisabled ? "opacity-50" : ""
            }`}
            role="group"
            aria-label="Date range"
            title={controlsDisabled ? "Connect a platform to filter date ranges" : undefined}
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={controlsDisabled}
                onClick={() => setRange(opt.key)}
                aria-pressed={range === opt.key}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed motion-reduce:transition-none ${
                  range === opt.key && !controlsDisabled
                    ? "bg-violet-600 text-[#ffffff] shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handleSync}
            disabled={syncing || controlsDisabled || demoMode}
            title={
              demoMode
                ? "Disabled during demo preview"
                : controlsDisabled
                  ? "Connect at least one platform to sync stats"
                  : "Refresh stats from connected platforms"
            }
            className={`h-10 gap-1.5 rounded-xl px-4 text-xs font-semibold border-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-55 motion-reduce:transition-none ${
              syncedRecently
                ? "bg-emerald-600 hover:bg-emerald-700 text-[#ffffff]"
                : "bg-zinc-900 hover:bg-zinc-800 dark:bg-violet-600 dark:hover:bg-violet-500 text-[#ffffff]"
            }`}
          >
            {syncedRecently ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
            )}
            {syncing ? "Syncing..." : syncedRecently ? "Synced" : "Sync Stats"}
          </Button>
        </div>
      </header>

      {/* ══ ERROR BANNER (non-blocking) ════════════════════════════ */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs sm:text-sm text-foreground"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadData()}
            className="h-8 text-xs shrink-0 border-red-500/30 bg-transparent hover:bg-red-500/10"
          >
            Retry
          </Button>
        </div>
      )}

      {/* ══ EMPTY STATE OR FULL DASHBOARD ══════════════════════════ */}
      {showEmptyState ? (
        <AnalyticsEmptyState />
      ) : (
        <>
          {/* ── 6 KPI CARDS ─────────────────────────────────────────── */}
          <section aria-label="Key metrics" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon
              const isUnavailable = card.value === "—"
              return (
                <div
                  key={card.label}
                  style={{ borderLeftWidth: 4, borderLeftColor: card.accentHex }}
                  className={`${CARD_CLASS} p-5 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none ${card.hoverCls}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground leading-snug">
                      {card.label}
                    </span>
                    <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p
                    className={`tabular-nums tracking-tight leading-none ${
                      isUnavailable
                        ? "text-[30px] font-semibold text-muted-foreground"
                        : "text-[30px] sm:text-[32px] font-bold text-foreground"
                    }`}
                  >
                    {card.value}
                  </p>
                  <div className="min-h-[20px] flex items-center">{card.footer}</div>
                </div>
              )
            })}
          </section>

          {/* ── ROW A: ACTIVITY TREND + DIFFICULTY DONUT ────────────── */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className={`lg:col-span-8 ${CARD_CLASS} p-5 md:p-6 flex flex-col gap-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-foreground">Coding Activity Trend</h2>
                  <p className="text-xs text-muted-foreground">
                    {windowSourceSummary
                      ? `${windowSourceSummary} · ${DATE_RANGE_LABELS[range]}`
                      : "Sync platforms with dated calendars to view activity trends."}
                  </p>
                </div>

                <div
                  className="inline-flex rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0B10] p-0.5 gap-0.5"
                  role="group"
                  aria-label="Activity granularity"
                >
                  {(["daily", "weekly", "monthly"] as ActivityGranularity[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setActivityGranularity(g)}
                      aria-pressed={activityGranularity === g}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                        activityGranularity === g
                          ? "bg-white dark:bg-[#18181F] text-foreground shadow-xs border border-zinc-200/80 dark:border-white/[0.08]"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {period.hasDataInWindow ? (
                <>
                  <div className="relative h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={activitySeries} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="analyticsActivityGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.32} />
                            <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          interval={
                            activityGranularity === "daily" && activitySeries.length > 20
                              ? Math.floor(activitySeries.length / 7)
                              : 0
                          }
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                        />
                        <Tooltip
                          wrapperStyle={{ zIndex: 30 }}
                          cursor={{ stroke: "#8B5CF6", strokeOpacity: 0.35, strokeWidth: 1.5 }}
                          content={<ActivityBreakdownTooltip />}
                        />
                        <Area
                          type="monotone"
                          dataKey="count"
                          name="Activity"
                          stroke="#8B5CF6"
                          strokeWidth={2.25}
                          fill="url(#analyticsActivityGrad)"
                          activeDot={{ r: 5, fill: "#8B5CF6", stroke: "#ffffff", strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-200 dark:border-white/[0.08] text-xs text-muted-foreground">
                    <span>
                      {period.peakDay
                        ? (() => {
                            const peakSources = dated.dailyBySource.get(period.peakDay.date)
                            const peakDetail = peakSources ? formatSourceBreakdownText(peakSources) : ""
                            return `Peak day: ${period.peakDay.date}${peakDetail ? ` (${peakDetail})` : ""}`
                          })()
                        : "No peak day recorded in this window"}
                    </span>
                    <DeltaPill
                      deltaPct={period.deltaPct}
                      label={period.deltaPct !== null ? `vs previous ${DATE_RANGE_LABELS[range]}` : "no prior baseline"}
                    />
                  </div>
                </>
              ) : (
                <div className="flex-1 min-h-[240px] flex items-center justify-center rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-zinc-50/50 dark:bg-[#0B0B10]/50 p-6 text-center text-xs text-muted-foreground">
                  No dated activity available yet. Connect GitHub, LeetCode, CodeChef, or Codeforces and click Sync Stats.
                </div>
              )}
            </div>

            {/* Difficulty Breakdown Donut */}
            <div className={`lg:col-span-4 ${CARD_CLASS} p-5 md:p-6 flex flex-col justify-between gap-5`}>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Difficulty Breakdown</h2>
                <p className="text-xs text-muted-foreground">
                  {difficulty
                    ? `LeetCode solved problems by difficulty`
                    : "Connect LeetCode for difficulty splits"}
                </p>
              </div>

              {difficulty ? (
                <>
                  <div className="relative h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={difficulty.items}
                          dataKey="count"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius={62}
                          outerRadius={86}
                          paddingAngle={3}
                          strokeWidth={0}
                        >
                          {difficulty.items.map((item) => (
                            <Cell key={item.label} fill={item.hex} />
                          ))}
                        </Pie>
                        <Tooltip
                          wrapperStyle={{ zIndex: 30 }}
                          contentStyle={TOOLTIP_STYLE}
                          itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                          formatter={(val: any, name: any) => [`${val} solved`, name]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[30px] font-bold tabular-nums text-foreground leading-none">
                        {difficulty.total}
                      </span>
                      <span className="text-xs text-muted-foreground mt-1">LeetCode</span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {difficulty.items.map((item) => (
                      <div key={item.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-2 font-medium text-foreground">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.hex }}
                              aria-hidden="true"
                            />
                            {item.label}
                          </span>
                          <span className="tabular-nums font-semibold text-foreground">
                            {item.count}{" "}
                            <span className="font-normal text-muted-foreground">({item.pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                            style={{ width: `${item.pct}%`, backgroundColor: item.hex }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-zinc-50/50 dark:bg-[#0B0B10]/50 p-6 text-center">
                  <Target className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">Difficulty data unavailable</p>
                  <p className="text-xs text-muted-foreground max-w-[220px]">
                    Link your LeetCode profile to break down Easy, Medium, and Hard problems.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* ── ROW C: PLATFORM COMPARISON + CONTEST RATING HISTORY ─── */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Preserved sleek ranked Platform Comparison Rows */}
            <div className={`lg:col-span-7 ${CARD_CLASS} p-5 md:p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Platform Comparison ({codingPlatforms.length})
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Ranked by problems solved. Only verified populated metrics are shown.
                  </p>
                </div>
                <Link
                  href="/student/platforms"
                  className="text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
                >
                  Manage platforms →
                </Link>
              </div>

              {platformRows.rows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-zinc-50/50 dark:bg-[#0B0B10]/50 p-8 text-center text-xs text-muted-foreground">
                  No competitive coding platforms connected yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {platformRows.rows.map((r) => {
                    const widthPct =
                      platformRows.maxSolved > 0 && r.solved > 0
                        ? Math.max(4, Math.round((r.solved / platformRows.maxSolved) * 100))
                        : 0
                    return (
                      <div
                        key={r.platform.id}
                        style={{ borderLeftWidth: 4, borderLeftColor: r.color }}
                        className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/55 px-4 py-3 space-y-2.5 transition-colors hover:bg-zinc-100/80 dark:hover:bg-white/[0.04] motion-reduce:transition-none"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlatformLogo platformId={r.platform.id} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground truncate">{r.platform.name}</p>
                              <p className="text-xs text-muted-foreground truncate">@{r.platform.username}</p>
                            </div>
                          </div>

                          <span className="text-sm font-bold tabular-nums text-foreground">
                            {r.solved > 0 ? r.solved.toLocaleString("en-US") : "—"}{" "}
                            {r.solved > 0 && (
                              <span className="text-xs font-normal text-muted-foreground">
                                {r.platform.id === "hackerrank" ? "track solved" : "solved"}
                              </span>
                            )}
                          </span>
                        </div>

                        <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                            style={{ width: `${widthPct}%`, backgroundColor: r.color }}
                          />
                        </div>

                        {r.pills.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {r.pills.map((pill) => (
                              <span
                                key={pill}
                                className="rounded-full border border-zinc-200 dark:border-white/[0.09] bg-white dark:bg-[#18181F] px-2.5 py-0.5 text-xs font-medium text-foreground tabular-nums"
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
              )}
            </div>

            {/* Platform-Specific Contest Rating History (never mixes scales!) */}
            <div className={`lg:col-span-5 ${CARD_CLASS} p-5 md:p-6 flex flex-col gap-4`}>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  Contest Rating History
                </h2>
                <p className="text-xs text-muted-foreground">
                  Each platform uses its own scale — view one rating system at a time.
                </p>
              </div>

              {ratedPlatforms.length === 0 ? (
                <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-zinc-50/50 dark:bg-[#0B0B10]/50 p-6 text-center">
                  <Trophy className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No rated contests yet</p>
                  <p className="text-xs text-muted-foreground max-w-[240px]">
                    Participate in a rated contest on LeetCode, CodeChef, Codeforces, or AtCoder to track rating progress.
                  </p>
                </div>
              ) : (
                <>
                  {/* Selector pills per rated platform */}
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select rated platform">
                    {ratedPlatforms.map((p) => {
                      const active = activeContestPlatform?.id === p.id
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedContestPlatform(p.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                            active
                              ? "border-violet-500/60 bg-violet-500/12 text-foreground"
                              : "border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0B10]/50 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: p.color }}
                            aria-hidden="true"
                          />
                          {p.name}
                        </button>
                      )
                    })}
                  </div>

                  {activeContestPlatform && activeContestPlatform.history.length >= 2 ? (
                    <>
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/60 p-3">
                          <p className="text-xs text-muted-foreground">Current</p>
                          <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                            {activeContestPlatform.currentRating?.toLocaleString("en-US") ?? "—"}
                          </p>
                        </div>
                        <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/60 p-3">
                          <p className="text-xs text-muted-foreground">Peak</p>
                          <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                            {activeContestPlatform.maxRating?.toLocaleString("en-US") ?? "—"}
                          </p>
                        </div>
                        <div className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/60 p-3">
                          <p className="text-xs text-muted-foreground">Contests</p>
                          <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                            {activeContestPlatform.contestsCount ?? activeContestPlatform.history.length}
                          </p>
                        </div>
                      </div>

                      <div className="relative h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={activeContestPlatform.history} margin={{ top: 14, right: 20, left: 0, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
                            <XAxis
                              dataKey="label"
                              axisLine={false}
                              tickLine={false}
                              padding={{ left: 16, right: 16 }}
                              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                            />
                            <YAxis
                              width={42}
                              domain={([dataMin, dataMax]: [number, number]) => {
                                const span = Math.max(dataMax - dataMin, 40)
                                const pad = Math.round(span * 0.2)
                                return [Math.max(0, Math.floor((dataMin - pad) / 10) * 10), Math.ceil((dataMax + pad) / 10) * 10]
                              }}
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                            />
                            <Tooltip
                              wrapperStyle={{ zIndex: 30 }}
                              content={({ active, payload }) => {
                                if (!active || !payload?.length) return null
                                const pt = payload[0].payload as ContestHistoryPoint
                                return (
                                  <div className="rounded-xl border border-border bg-card px-3 py-2 shadow-lg text-xs space-y-1 max-w-[240px]">
                                    <p className="font-semibold text-foreground leading-snug">{pt.name}</p>
                                    <div className="flex items-center justify-between gap-4">
                                      <span className="text-muted-foreground">Rating</span>
                                      <span className="font-bold tabular-nums text-foreground">
                                        {pt.rating.toLocaleString("en-US")}
                                        {pt.change !== 0 && (
                                          <span className={`ml-1.5 font-semibold ${pt.change > 0 ? "text-emerald-500" : "text-rose-500"}`}>
                                            {pt.change > 0 ? `+${pt.change}` : pt.change}
                                          </span>
                                        )}
                                      </span>
                                    </div>
                                    {pt.rank > 0 && (
                                      <div className="flex items-center justify-between gap-4">
                                        <span className="text-muted-foreground">Rank</span>
                                        <span className="font-semibold tabular-nums text-foreground">
                                          #{pt.rank.toLocaleString("en-US")}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )
                              }}
                            />
                            <Line
                              type="monotone"
                              dataKey="rating"
                              stroke={activeContestPlatform.color}
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: activeContestPlatform.color, strokeWidth: 2, stroke: "var(--card)" }}
                              activeDot={{ r: 6, fill: activeContestPlatform.color, stroke: "#ffffff", strokeWidth: 2 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>

                      {/* Recent contests table (fills vertical space informatively, newest first) */}
                      <div className="pt-3 border-t border-zinc-200 dark:border-white/[0.08] space-y-2">
                        <p className="text-xs font-semibold text-muted-foreground">Recent Contests</p>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {[...activeContestPlatform.history].reverse().slice(0, 6).map((c, idx) => (
                            <div
                              key={`${c.label}-${idx}`}
                              className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/55 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-foreground truncate">{c.name}</p>
                                {c.rank > 0 && (
                                  <p className="text-muted-foreground tabular-nums">Rank #{c.rank.toLocaleString("en-US")}</p>
                                )}
                              </div>
                              <div className="text-right shrink-0 tabular-nums">
                                <p className="font-bold text-foreground">{c.rating.toLocaleString("en-US")}</p>
                                {c.change !== 0 && (
                                  <p className={`font-semibold ${c.change > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                                    {c.change > 0 ? `+${c.change}` : c.change}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : activeContestPlatform ? (
                    <div className="flex-1 flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/55 p-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <PlatformLogo platformId={activeContestPlatform.id} size="sm" />
                            <div>
                              <p className="text-sm font-semibold text-foreground">{activeContestPlatform.name}</p>
                              {activeContestPlatform.starsLabel && (
                                <p className="text-xs text-muted-foreground">{activeContestPlatform.starsLabel}</p>
                              )}
                            </div>
                          </div>
                          <span className="text-[30px] font-bold tabular-nums text-foreground leading-none">
                            {activeContestPlatform.currentRating?.toLocaleString("en-US") ?? "—"}
                          </span>
                        </div>

                        {activeContestPlatform.currentRating && activeContestPlatform.benchmark && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>Progress vs {activeContestPlatform.name} benchmark</span>
                              <span className="font-semibold text-foreground tabular-nums">
                                {activeContestPlatform.currentRating.toLocaleString("en-US")} /{" "}
                                {activeContestPlatform.benchmark.toLocaleString("en-US")}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round((activeContestPlatform.currentRating / activeContestPlatform.benchmark) * 100),
                                  )}%`,
                                  backgroundColor: activeContestPlatform.color,
                                }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-3">
                            <p className="text-xs text-muted-foreground">Highest Rating</p>
                            <p className="text-base font-bold tabular-nums text-foreground mt-0.5">
                              {activeContestPlatform.maxRating?.toLocaleString("en-US") ?? "—"}
                            </p>
                          </div>
                          <div className="rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-3">
                            <p className="text-xs text-muted-foreground">Contests</p>
                            <p className="text-base font-bold tabular-nums text-foreground mt-0.5">
                              {activeContestPlatform.contestsCount !== null ? activeContestPlatform.contestsCount : "—"}
                            </p>
                          </div>
                          {activeContestPlatform.rankLabel && (
                            <div className="col-span-2 rounded-lg border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-3 flex items-center justify-between">
                              <span className="text-xs text-muted-foreground">Global Ranking</span>
                              <span className="text-sm font-bold tabular-nums text-foreground">
                                {activeContestPlatform.rankLabel}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {activeContestPlatform.name}&apos;s public feed exposes your current summary rating only (not round-by-round history). Connect Codeforces or AtCoder for multi-contest trend charts.
                      </p>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </section>

          {/* ── ROW D: TOPICS + WEEKLY/MONTHLY PROGRESS ─────────────── */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Topic-wise Strengths & Weaknesses */}
            <div className={`lg:col-span-7 ${CARD_CLASS} p-5 md:p-6 space-y-4`}>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">Topic-wise Strengths &amp; Weaknesses</h2>
                <p className="text-xs text-muted-foreground">
                  {activeTopics.length > 0
                    ? "Derived strictly from tagged Codeforces submissions."
                    : "Requires tagged submission history (e.g. Codeforces). Topics are never fabricated."}
                </p>
              </div>

              {activeTopics.length > 0 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 space-y-2">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Strong Topics</p>
                      {strongestTopics.length > 0 ? (
                        strongestTopics.map((t) => (
                          <div key={t.topic} className="flex items-start justify-between text-xs gap-2">
                            <span className="font-medium text-foreground break-words">{t.topic}</span>
                            <span className="tabular-nums font-semibold text-foreground shrink-0">
                              {t.successRatePct}% ({t.solved}/{t.attempted})
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-muted-foreground">No topics at 75%+ with 3+ attempts yet.</p>
                      )}
                    </div>
                    <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3.5 space-y-2">
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Needs Improvement</p>
                      {weakestTopics.length > 0 ? (
                        weakestTopics.map((t) => (
                          <div key={t.topic} className="flex items-start justify-between text-xs gap-2">
                            <Link
                              href={`/student/practice?topic=${encodeURIComponent(t.query)}`}
                              className="font-medium text-foreground hover:underline break-words"
                            >
                              {t.topic}
                            </Link>
                            <span className="tabular-nums font-semibold text-foreground shrink-0">
                              {t.successRatePct}% ({t.solved}/{t.attempted})
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-muted-foreground">No qualifying weak topics below 60% (min 3 attempts).</p>
                      )}
                    </div>
                    <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground">Insufficient Data</p>
                      {insufficientTopics.length > 0 ? (
                        insufficientTopics.slice(0, 4).map((t) => (
                          <div key={t.topic} className="flex items-start justify-between text-xs gap-2">
                            <span className="font-medium text-foreground break-words">{t.topic}</span>
                            <span className="tabular-nums text-muted-foreground shrink-0">
                              {t.attempted}/3 tried
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-muted-foreground">All active topics meet the 3-problem minimum.</p>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Threshold: minimum 3 distinct attempted problems per topic. Strong = 75%+ accepted · Needs Improvement = under 60% accepted. Topics with 100% accuracy are never marked weak.
                  </p>

                  <div className="space-y-2.5">
                    {activeTopics.map((t) => {
                      const pct = t.successRatePct ?? 0
                      const barColor =
                        t.classification === "insufficient_data"
                          ? "#64748B"
                          : pct >= 75
                            ? "#22C55E"
                            : pct >= 60
                              ? "#F59E0B"
                              : "#EF4444"
                      return (
                        <Link
                          key={t.topic}
                          href={`/student/practice?topic=${encodeURIComponent(t.query)}`}
                          className="block rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/55 px-3.5 py-2.5 space-y-1.5 transition-colors hover:border-violet-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-foreground break-words">{t.topic}</span>
                            <span className="tabular-nums text-muted-foreground shrink-0">
                              <strong className="text-foreground">{t.solved}</strong>/{t.attempted} · {pct}%
                              {t.classification === "insufficient_data" ? " (low sample)" : ""}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                              style={{ width: `${pct}%`, backgroundColor: barColor }}
                            />
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="min-h-[220px] flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-zinc-50/50 dark:bg-[#0B0B10]/50 p-6 text-center">
                  <BarChart3 className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">Topic-wise breakdown unavailable</p>
                  <p className="text-xs text-muted-foreground max-w-md">
                    Your connected platforms do not expose per-problem topic tags. Link Codeforces on the Platforms page to unlock topic strengths and weaknesses.
                  </p>
                  <Link
                    href="/student/platforms"
                    className="mt-1 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
                  >
                    Connect Codeforces →
                  </Link>
                </div>
              )}
            </div>

            {/* Weekly & Monthly Progress Bar Chart */}
            <div className={`lg:col-span-5 ${CARD_CLASS} p-5 md:p-6 flex flex-col gap-4`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-foreground">Progress Trends</h2>
                  <p className="text-xs text-muted-foreground">
                    {progressGranularity === "weekly"
                      ? `Weekly output across ${DATE_RANGE_LABELS[progressRange]}`
                      : `Monthly output across ${DATE_RANGE_LABELS[progressRange]}`}
                  </p>
                </div>
                <div
                  className="inline-flex rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0B10] p-0.5 gap-0.5"
                  role="group"
                  aria-label="Progress trend interval"
                >
                  {(["weekly", "monthly"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setProgressGranularity(g)}
                      aria-pressed={progressGranularity === g}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                        progressGranularity === g
                          ? "bg-white dark:bg-[#18181F] text-foreground shadow-xs border border-zinc-200/80 dark:border-white/[0.08]"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {period.hasDataInWindow ? (
                <div className="relative flex-1 min-h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={progressSeries} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                      <XAxis
                        dataKey="label"
                        axisLine={false}
                        tickLine={false}
                        interval={progressSeries.length > 10 ? Math.floor(progressSeries.length / 6) : 0}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                      />
                      <Tooltip
                        wrapperStyle={{ zIndex: 30 }}
                        cursor={{ fill: "rgba(34, 197, 94, 0.08)" }}
                        content={<ActivityBreakdownTooltip />}
                      />
                      <Bar dataKey="count" name="Activity" fill="#22C55E" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex-1 min-h-[220px] flex items-center justify-center rounded-xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-zinc-50/50 dark:bg-[#0B0B10]/50 p-6 text-center text-xs text-muted-foreground">
                  No dated activity synced yet for trend buckets.
                </div>
              )}
            </div>
          </section>

          {/* ── ROW E: ACTIONABLE INSIGHTS ──────────────────────────── */}
          <InsightsPanel
            strongestTopics={strongestTopics}
            weakestTopics={weakestTopics}
            period={period}
            range={range}
            totalSolved={kpis.totalProblemsSolved}
            effectiveSolved={scoreBreakdown.effectiveProblems}
            contestsCount={kpis.totalContests}
            githubContribs={githubContribs}
            hasDifficulty={Boolean(difficulty)}
            hardSolved={difficulty?.hard ?? 0}
            mediumSolved={difficulty?.medium ?? 0}
          />
        </>
      )}
    </div>
  )
}
