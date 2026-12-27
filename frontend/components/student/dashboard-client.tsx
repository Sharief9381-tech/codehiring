"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LabelList,
} from "recharts"
import {
  RefreshCw,
  Pencil,
  ExternalLink,
  Trash2,
  ArrowRight,
  Trophy,
  GitBranch,
  Briefcase,
  Activity,
  Code2,
  Calendar,
  Sparkles,
  User,
  FileText,
  Target,
  Globe,
  Building2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { Badge } from "@/frontend/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/frontend/components/ui/tabs"
import { AddPlatformDialog } from "@/frontend/components/student/add-platform-dialog"
import { usePlatformSync } from "@/frontend/hooks/use-platform-sync"
import { getCodeHiringScoreBreakdown } from "@/shared/score"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { ProgressChart } from "@/frontend/components/student/dashboard/progress-chart"
import {
  evaluateJobMatchVisibility,
  extractDashboardMetrics,
  formatDateTime,
  formatPlatformName,
  formatShortDate,
} from "@/frontend/components/student/dashboard/helpers"
import type { StudentProfile } from "@/shared/types"

interface AsyncState<T> {
  data: T
  loading: boolean
  error: string | null
}

interface MonthlyStatsResponse {
  daily: number[]
  data: Array<{ month: string; problems: number }>
  sources: string[]
  hasHistoricalData: boolean
}

interface JobRecord {
  _id: string
  title: string
  companyName: string
  type?: string
  location?: string
  salary?: string
  deadline?: string
  skills?: string[]
  minProblems?: number
  minRating?: number
  matchScore?: number
  matchedSkills?: string[]
}

interface ApplicationRecord {
  _id: string
  title: string
  companyName: string
  myStatus?: string
  appliedAt?: string
}

interface ActivityRecord {
  title?: string
  detail?: string
  timestamp?: string
  date?: string
  createdAt?: string
}

interface RankingResponse {
  globalRank: number | null
  collegeRank: number | null
  totalGlobal: number
  totalCollege: number
  myCollege?: string | null
}

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const GUEST_PROFILE_KEY = "codehiring-guest-profile"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i

const SCORE_SHORT_LABELS: Record<string, string> = {
  problems: "Problems",
  rating: "Rating",
  github: "GitHub",
  contests: "Contests",
  profile: "Profile",
}

const DIFFICULTY_COLORS = ["#10b981", "#a78bfa", "#7c3aed"] // Emerald, Soft Violet, Purple

const PLATFORM_BAR_COLORS: Record<string, string> = {
  github: "#8b5cf6",
  hackerrank: "#10b981",
  leetcode: "#f97316",
  codechef: "#92400e",
  geeksforgeeks: "#65a30d",
  hackerearth: "#d946ef",
  codeforces: "#f43f5e",
  atcoder: "#eab308",
}
const PLATFORM_BAR_FALLBACK = ["#8b5cf6", "#10b981", "#f97316", "#92400e", "#65a30d", "#d946ef", "#f43f5e", "#eab308"]
function getPlatformBarColor(id: string, index = 0): string {
  return PLATFORM_BAR_COLORS[id.toLowerCase()] ?? PLATFORM_BAR_FALLBACK[index % PLATFORM_BAR_FALLBACK.length]
}

/** Clean single-colour SVG radial gauge for the CodeHiring Readiness Score */
function ReadinessRing({ score }: { score: number }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(1000, score))
  const offset = circumference * (1 - clamped / 1000)

  return (
    <div className="relative flex items-center justify-center w-32 h-32 shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 128 128" role="img" aria-label={`Readiness score ${clamped} out of 1000`}>
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          className="text-violet-200 dark:text-violet-500/20"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="#7c3aed"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-extrabold tabular-nums text-foreground leading-none">{clamped}</span>
        <span className="text-xs text-muted-foreground mt-1">/ 1000</span>
      </div>
    </div>
  )
}

export function DashboardClient({ student: initialStudent }: { student: StudentProfile }) {
  const isGuestMode = !MONGO_ID_RE.test(String(initialStudent._id ?? ""))
  const [student, setStudent] = useState<StudentProfile>(initialStudent)
  const [guestSyncing, setGuestSyncing] = useState(false)
  const [activeTab, setActiveTab] = useState("opportunities")
  const [platformChartTab, setPlatformChartTab] = useState<"solved" | "ratings" | "all">("all")
  const router = useRouter()

  const [monthlyStats, setMonthlyStats] = useState<AsyncState<MonthlyStatsResponse>>({
    data: { daily: [], data: [], sources: [], hasHistoricalData: false },
    loading: true,
    error: null,
  })
  const [jobs, setJobs] = useState<AsyncState<JobRecord[]>>({
    data: [],
    loading: true,
    error: null,
  })
  const [applications, setApplications] = useState<AsyncState<ApplicationRecord[]>>({
    data: [],
    loading: true,
    error: null,
  })
  const [activity, setActivity] = useState<AsyncState<ActivityRecord[]>>({
    data: [],
    loading: true,
    error: null,
  })
  const [ranking, setRanking] = useState<AsyncState<RankingResponse>>({
    data: { globalRank: null, collegeRank: null, totalGlobal: 0, totalCollege: 0, myCollege: null },
    loading: true,
    error: null,
  })

  // Hydrate guest profile edits and connected platforms from localStorage when login is bypassed
  useEffect(() => {
    if (!isGuestMode) return
    try {
      const rawProfile = window.localStorage.getItem(GUEST_PROFILE_KEY)
      const guestProfile = rawProfile ? JSON.parse(rawProfile) : null
      const rawPlatforms = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
      const guestPlatforms = rawPlatforms ? JSON.parse(rawPlatforms) : null
      if ((guestProfile && typeof guestProfile === "object") || (guestPlatforms && typeof guestPlatforms === "object")) {
        setStudent((prev) => ({
          ...prev,
          ...(guestProfile && typeof guestProfile === "object" ? guestProfile : {}),
          linkedPlatforms: {
            ...(prev.linkedPlatforms || {}),
            ...(guestPlatforms && typeof guestPlatforms === "object" ? guestPlatforms : {}),
          },
        }))
      }
    } catch {
      // Ignore malformed storage
    }
  }, [isGuestMode])

  const saveGuestPlatforms = useCallback((nextLinked: Record<string, any>) => {
    try {
      window.localStorage.setItem(GUEST_PLATFORMS_KEY, JSON.stringify(nextLinked))
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleGuestPlatformAdded = useCallback(
    (platformId: string, username: string, stats: Record<string, any> | null) => {
      const now = new Date()
      setStudent((prev) => {
        const nextLinked: StudentProfile["linkedPlatforms"] = {
          ...(prev.linkedPlatforms || {}),
          [platformId]: {
            username,
            linkedAt: now,
            lastSync: stats ? now : undefined,
            isActive: true,
            ...(stats ? { stats } : {}),
          },
        }
        saveGuestPlatforms(nextLinked)
        return { ...prev, linkedPlatforms: nextLinked }
      })
    },
    [saveGuestPlatforms],
  )

  const handleGuestSync = useCallback(async () => {
    const entries = Object.entries(student.linkedPlatforms || {}).filter(
      ([, data]) => data && typeof data === "object" && (data as any).username,
    )
    if (entries.length === 0) return

    setGuestSyncing(true)
    try {
      const updated: Record<string, any> = { ...(student.linkedPlatforms || {}) }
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
                lastSync: new Date(),
                error: undefined,
              }
              okCount++
            }
          } catch {
            // Keep existing stats
          }
        }),
      )
      saveGuestPlatforms(updated)
      setStudent((prev) => ({ ...prev, linkedPlatforms: updated }))
      if (okCount > 0) {
        toast.success(`Synced ${okCount}/${entries.length} platform${entries.length === 1 ? "" : "s"}.`)
      } else {
        toast.error("Could not refresh platform stats right now.")
      }
    } finally {
      setGuestSyncing(false)
    }
  }, [student.linkedPlatforms, saveGuestPlatforms])

  const handleGuestUnlink = useCallback(
    (platformId: string, platformName: string) => {
      setStudent((prev) => {
        const nextLinked = { ...(prev.linkedPlatforms || {}) }
        delete nextLinked[platformId]
        saveGuestPlatforms(nextLinked)
        return { ...prev, linkedPlatforms: nextLinked }
      })
      toast.success(`Unlinked ${platformName}.`)
    },
    [saveGuestPlatforms],
  )

  const handleFallbackRefresh = useCallback(() => router.refresh(), [router])
  const handleActivityRefresh = useCallback((items: unknown[]) => {
    setActivity({ data: items as ActivityRecord[], loading: false, error: null })
  }, [])

  const {
    isUpdating,
    isSyncing: hookSyncing,
    syncPlatforms,
    handlePlatformAdded,
    handleUnlinkPlatform,
  } = usePlatformSync({
    initialStudent,
    onStudentUpdate: setStudent,
    onActivityRefresh: handleActivityRefresh,
    onFallbackRefresh: handleFallbackRefresh,
  })

  const isSyncing = isGuestMode ? guestSyncing : hookSyncing
  const triggerSync = useCallback(() => {
    if (isGuestMode) void handleGuestSync()
    else void syncPlatforms({ mode: "button" })
  }, [isGuestMode, handleGuestSync, syncPlatforms])

  const triggerUnlink = useCallback(
    (platformId: string, platformName: string) => {
      if (isGuestMode) handleGuestUnlink(platformId, platformName)
      else void handleUnlinkPlatform(platformId, platformName)
    },
    [isGuestMode, handleGuestUnlink, handleUnlinkPlatform],
  )

  const loadMonthlyStats = useCallback(async () => {
    setMonthlyStats((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const res = await fetch("/api/student/monthly-stats")
      if (!res.ok) throw new Error("failed")
      const json = await res.json()
      setMonthlyStats({
        data: {
          daily: Array.isArray(json.daily) ? json.daily : [],
          data: Array.isArray(json.data) ? json.data : [],
          sources: Array.isArray(json.sources) ? json.sources : [],
          hasHistoricalData: !!json.hasHistoricalData,
        },
        loading: false,
        error: null,
      })
    } catch {
      setMonthlyStats((prev) => ({ ...prev, loading: false, error: "Could not load dated submission history." }))
    }
  }, [])

  const loadJobs = useCallback(async () => {
    setJobs((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const res = await fetch("/api/student/jobs")
      if (!res.ok) throw new Error("failed")
      const json = await res.json()
      setJobs({ data: Array.isArray(json.jobs) ? json.jobs : [], loading: false, error: null })
    } catch {
      setJobs((prev) => ({ ...prev, loading: false, error: "Could not load open jobs." }))
    }
  }, [])

  const loadApplications = useCallback(async () => {
    setApplications((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const res = await fetch("/api/student/my-drives")
      if (!res.ok) throw new Error("failed")
      const json = await res.json()
      setApplications({ data: Array.isArray(json.drives) ? json.drives : [], loading: false, error: null })
    } catch {
      setApplications((prev) => ({ ...prev, loading: false, error: "Could not load applications." }))
    }
  }, [])

  const loadActivity = useCallback(async () => {
    setActivity((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const res = await fetch("/api/student/activity")
      if (!res.ok) throw new Error("failed")
      const json = await res.json()
      setActivity({ data: Array.isArray(json.activity) ? json.activity : [], loading: false, error: null })
    } catch {
      setActivity((prev) => ({ ...prev, loading: false, error: "Could not load recent activity." }))
    }
  }, [])

  const loadRanking = useCallback(async () => {
    setRanking((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const res = await fetch("/api/student/ranking")
      if (!res.ok) throw new Error("failed")
      const json = await res.json()
      setRanking({
        data: {
          globalRank: typeof json.globalRank === "number" ? json.globalRank : null,
          collegeRank: typeof json.collegeRank === "number" ? json.collegeRank : null,
          totalGlobal: Number(json.totalGlobal ?? 0),
          totalCollege: Number(json.totalCollege ?? 0),
          myCollege: json.myCollege ?? null,
        },
        loading: false,
        error: null,
      })
    } catch {
      setRanking((prev) => ({ ...prev, loading: false, error: "Could not load ranks." }))
    }
  }, [])

  useEffect(() => {
    void loadMonthlyStats()
    void loadJobs()
    void loadApplications()
    void loadActivity()
    void loadRanking()
  }, [loadMonthlyStats, loadJobs, loadApplications, loadActivity, loadRanking])

  const metrics = useMemo(() => extractDashboardMetrics(student), [student])
  const scoreBreakdown = useMemo(() => getCodeHiringScoreBreakdown(student), [student])
  const connectedPlatformIds = useMemo(() => metrics.platforms.map((p) => p.id), [metrics.platforms])
  const lastSyncLabel = formatDateTime(metrics.lastSyncedAt)

  // Real Easy / Medium / Hard donut data
  const difficultyData = useMemo(() => {
    if (metrics.easyProblems === null) return []
    const arr = [
      { name: "Easy", value: metrics.easyProblems },
      { name: "Medium", value: metrics.mediumProblems ?? 0 },
      { name: "Hard", value: metrics.hardProblems ?? 0 },
    ].filter((d) => d.value > 0)
    return arr
  }, [metrics.easyProblems, metrics.mediumProblems, metrics.hardProblems])

  // Real platform-by-platform solved comparison chart (dynamic across all connected platforms)
  const platformSolvedChart = useMemo(() => {
    const linked = (student.linkedPlatforms || {}) as Record<string, any>
    return Object.entries(linked)
      .map(([id, raw]) => {
        const s = raw && typeof raw === "object" ? raw.stats : null
        const solved = Number(s?.totalSolved ?? s?.problemsSolved ?? 0)
        return {
          id,
          name: formatPlatformName(id),
          solved,
        }
      })
      .filter((item) => item.solved > 0)
      .sort((a, b) => b.solved - a.solved)
  }, [student.linkedPlatforms])

  // Real platform-by-platform rating / score chart (dynamic across all connected platforms)
  const platformRatingChart = useMemo(() => {
    const linked = (student.linkedPlatforms || {}) as Record<string, any>
    return Object.entries(linked)
      .map(([id, raw]) => {
        const s = raw && typeof raw === "object" ? raw.stats : null
        if (!s) return null
        if (typeof s.currentRating === "number" && s.currentRating > 0) {
          return { id, name: formatPlatformName(id), value: s.currentRating, metric: "Rating" }
        }
        if (typeof s.rating === "number" && s.rating > 0) {
          return { id, name: formatPlatformName(id), value: s.rating, metric: "Rating" }
        }
        if (typeof s.contestRating === "number" && s.contestRating > 0) {
          return { id, name: formatPlatformName(id), value: Math.round(s.contestRating), metric: "Contest Rating" }
        }
        if (typeof s.totalScore === "number" && s.totalScore > 0) {
          return { id, name: formatPlatformName(id), value: s.totalScore, metric: "Score" }
        }
        if (typeof s.codingScore === "number" && s.codingScore > 0) {
          return { id, name: formatPlatformName(id), value: s.codingScore, metric: "Coding Score" }
        }
        return null
      })
      .filter((item): item is { id: string; name: string; value: number; metric: string } => item !== null)
      .sort((a, b) => b.value - a.value)
  }, [student.linkedPlatforms])

  // Connected platforms that do NOT report a solved problem count (kept dynamically in footer note)
  const otherConnectedSummary = useMemo(() => {
    const solvedIds = new Set(platformSolvedChart.map((p) => p.id))
    return metrics.platforms
      .filter((p) => !solvedIds.has(p.id))
      .map((p) => {
        const detail = p.metrics[0] ? `${p.metrics[0].value} ${p.metrics[0].label.toLowerCase()}` : p.synced ? "synced" : "pending"
        return `${p.name} (${detail})`
      })
  }, [metrics.platforms, platformSolvedChart])

  // Every connected platform plotted dynamically using its primary real metric
  const platformAllChart = useMemo(() => {
    const linked = (student.linkedPlatforms || {}) as Record<string, any>
    return Object.entries(linked)
      .filter(([, raw]) => raw && typeof raw === "object")
      .map(([id, raw]) => {
        const s = raw.stats && typeof raw.stats === "object" ? raw.stats : null
        const solved = Number(s?.totalSolved ?? s?.problemsSolved ?? 0)
        if (solved > 0) return { id, name: formatPlatformName(id), value: solved, metric: "Solved" }
        if (typeof s?.totalContributions === "number" && s.totalContributions > 0) {
          return { id, name: formatPlatformName(id), value: s.totalContributions, metric: "Contributions" }
        }
        if (typeof s?.totalScore === "number" && s.totalScore > 0) {
          return { id, name: formatPlatformName(id), value: s.totalScore, metric: "Score" }
        }
        if (typeof s?.currentRating === "number" && s.currentRating > 0) {
          return { id, name: formatPlatformName(id), value: s.currentRating, metric: "Rating" }
        }
        if (typeof s?.rating === "number" && s.rating > 0) {
          return { id, name: formatPlatformName(id), value: s.rating, metric: "Rating" }
        }
        if (typeof s?.contestRating === "number" && s.contestRating > 0) {
          return { id, name: formatPlatformName(id), value: Math.round(s.contestRating), metric: "Contest Rating" }
        }
        if (typeof s?.codingScore === "number" && s.codingScore > 0) {
          return { id, name: formatPlatformName(id), value: s.codingScore, metric: "Coding Score" }
        }
        if (typeof s?.publicRepos === "number" && s.publicRepos > 0) {
          return { id, name: formatPlatformName(id), value: s.publicRepos, metric: "Public Repos" }
        }
        if (Array.isArray(s?.badges) && s.badges.length > 0) {
          return { id, name: formatPlatformName(id), value: s.badges.length, metric: "Badges" }
        }
        return { id, name: formatPlatformName(id), value: 0, metric: s ? "Synced" : "Pending" }
      })
      .sort((a, b) => b.value - a.value)
  }, [student.linkedPlatforms])

  // Resolve active chart tab dynamically so empty tabs never render blank
  const effectiveChartTab = useMemo<"solved" | "ratings" | "all">(() => {
    if (platformChartTab === "all" && platformAllChart.length > 0) return "all"
    if (platformChartTab === "solved" && platformSolvedChart.length > 0) return "solved"
    if (platformChartTab === "ratings" && platformRatingChart.length > 0) return "ratings"
    return "all"
  }, [platformChartTab, platformAllChart.length, platformSolvedChart.length, platformRatingChart.length])

  // Highest-impact single next move computed straight from actual score breakdown
  const biggestOpportunity = useMemo(() => {
    const incomplete = scoreBreakdown.parts
      .filter((p) => p.points < p.maxPoints)
      .sort((a, b) => b.maxPoints - b.points - (a.maxPoints - a.points))
    return incomplete[0] ?? null
  }, [scoreBreakdown.parts])

  // Public GitHub metadata extracted directly from real stats
  const githubMeta = useMemo(() => {
    const gh = (student.linkedPlatforms as Record<string, any> | undefined)?.github
    const s = gh?.stats
    return {
      repos: typeof s?.publicRepos === "number" ? s.publicRepos : null,
      followers: typeof s?.followers === "number" ? s.followers : null,
      stars: typeof s?.totalStars === "number" ? s.totalStars : typeof s?.stars === "number" ? s.stars : null,
    }
  }, [student.linkedPlatforms])

  // Real difficulty total for the donut center label (only platforms providing E/M/H)
  const difficultyTotal = useMemo(
    () => difficultyData.reduce((sum, d) => sum + d.value, 0),
    [difficultyData],
  )

  // Real extra context for Peak Rating tile (stars / maxRating / contests)
  const peakMeta = useMemo(() => {
    const linked = (student.linkedPlatforms || {}) as Record<string, any>
    const key = metrics.highestRatingPlatform?.toLowerCase() ?? ""
    const s = key ? linked[key]?.stats : null
    const stars = s?.stars ? String(s.stars) : null
    const maxRating =
      typeof s?.highestRating === "number" && s.highestRating > 0
        ? s.highestRating
        : typeof s?.maxRating === "number" && s.maxRating > 0
          ? s.maxRating
          : null
    return {
      stars,
      maxRating,
      contests: metrics.totalContests,
    }
  }, [student.linkedPlatforms, metrics.highestRatingPlatform, metrics.totalContests])

  const appCounts = useMemo(() => {
    const c = { applied: 0, review: 0, shortlisted: 0, interview: 0, offer: 0, rejected: 0 }
    for (const app of applications.data) {
      const s = (app.myStatus ?? "applied").toLowerCase()
      if (s.includes("offer")) c.offer++
      else if (s.includes("interview")) c.interview++
      else if (s.includes("shortlist")) c.shortlisted++
      else if (s.includes("review")) c.review++
      else if (s.includes("reject")) c.rejected++
      else c.applied++
    }
    return c
  }, [applications.data])

  return (
    <div className="space-y-5 pb-10">
      {/* ══ COMPACT SINGLE-ROW COMMAND HEADER ═══════════════════════ */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between px-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground truncate">
              {student.name}
            </h1>
            <StatusBadge
              status={student.isOpenToWork ? "Open to Work" : "Closed"}
              className={
                student.isOpenToWork
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                  : ""
              }
            />
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {[
              student.branch,
              student.graduationYear ? `Class of ${student.graduationYear}` : null,
              student.collegeCode,
              lastSyncLabel ? `Synced ${lastSyncLabel}` : "Not synced yet",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <AddPlatformDialog
            connectedPlatforms={connectedPlatformIds}
            onPlatformAdded={handlePlatformAdded}
            guestMode={isGuestMode}
            onGuestPlatformAdded={handleGuestPlatformAdded}
          />
          <Button
            type="button"
            size="sm"
            onClick={triggerSync}
            disabled={isSyncing || metrics.platformCount === 0}
            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/25 disabled:opacity-60 disabled:hover:translate-y-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} aria-hidden="true" />
            {isSyncing ? "Syncing..." : "Sync Stats"}
          </Button>
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground transition-all duration-200 hover:-translate-y-0.5"
          >
            <Link href="/student/profile">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Profile
            </Link>
          </Button>
        </div>
      </header>

      {/* ══ ZONE 1: 3-COLUMN ASYMMETRIC BENTO HERO ══════════════════ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Column A: Readiness Radial Gauge + Highest-Impact Next Move */}
        <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.03] hover:shadow-md flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <ReadinessRing score={scoreBreakdown.total} />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                Readiness Score
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Exact total across problems, rating, GitHub, contests, and profile completeness.
              </p>
              {/* Single-colour profile completion bar */}
              <div className="pt-1">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-muted-foreground">Profile complete</span>
                  <span className="font-bold tabular-nums text-violet-700 dark:text-violet-300">
                    {scoreBreakdown.profileCompletionPct}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-violet-100 dark:bg-violet-500/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-violet-600 transition-all duration-300"
                    style={{ width: `${scoreBreakdown.profileCompletionPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Compact 5-part score ledger */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-border/70">
            {scoreBreakdown.parts.map((part) => (
              <div
                key={part.key}
                title={part.tip}
                className="rounded-lg border border-border/60 bg-muted/40 px-2.5 py-2 text-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted/70"
              >
                <p className="text-xs text-muted-foreground truncate">
                  {SCORE_SHORT_LABELS[part.key] ?? part.label}
                </p>
                <p className="text-sm font-bold tabular-nums text-foreground mt-0.5">
                  {part.points}
                  <span className="text-xs font-normal text-muted-foreground">/{part.maxPoints}</span>
                </p>
              </div>
            ))}
          </div>

          {/* Single highest-impact next move */}
          {biggestOpportunity && (
            <div className="flex items-start gap-3 rounded-xl border border-violet-200/80 dark:border-violet-500/25 bg-violet-50/70 dark:bg-violet-500/10 p-3.5">
              <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-violet-800 dark:text-violet-200">
                  Biggest boost: +{biggestOpportunity.maxPoints - biggestOpportunity.points} pts possible in {biggestOpportunity.label}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">{biggestOpportunity.tip}</p>
              </div>
            </div>
          )}
        </section>

        {/* Column B: Problems Solved Donut (Easy / Medium / Hard) */}
        <section className="lg:col-span-3 rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-500/45 hover:bg-orange-500/[0.03] hover:shadow-md flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                title={metrics.solvedMethodologyNote}
              >
                Problems Solved
              </p>
              <p className="text-3xl font-extrabold tabular-nums text-foreground mt-1 leading-none">
                {metrics.solvedState === "value" && metrics.totalReportedProblems !== null
                  ? metrics.totalReportedProblems.toLocaleString("en-US")
                  : metrics.solvedState === "not_connected"
                    ? "—"
                    : metrics.solvedState === "sync_failed"
                      ? "Sync Failed"
                      : "N/A"}
              </p>
              <p className="text-xs text-muted-foreground mt-1" title={metrics.solvedMethodologyNote}>
                {metrics.solvedState === "not_connected"
                  ? "Not Connected · link a platform"
                  : metrics.solvedState === "not_synced"
                    ? "Not Synced yet"
                    : metrics.solvedState === "sync_failed"
                      ? "Retry sync in Platforms"
                      : metrics.solvedState === "unavailable"
                        ? "Unavailable from source"
                        : metrics.estimatedOverlapLow !== null &&
                            metrics.estimatedOverlapHigh !== null &&
                            metrics.estimatedOverlapLow < metrics.estimatedOverlapHigh
                          ? `Est. ${metrics.estimatedOverlapLow}–${metrics.estimatedOverlapHigh} overlap-adjusted`
                          : "Platform-reported DSA count"}
              </p>
              {metrics.trackCompletions !== null && metrics.trackCompletions > 0 && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  +{metrics.trackCompletions.toLocaleString("en-US")} track completions (separate)
                </p>
              )}
            </div>
            <div className="rounded-lg bg-violet-500/10 p-2 shrink-0">
              <Code2 className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            </div>
          </div>

          {difficultyData.length > 0 ? (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="relative h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={difficultyData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={64}
                      paddingAngle={3}
                      strokeWidth={0}
                    >
                      {difficultyData.map((_, i) => (
                        <Cell key={i} fill={DIFFICULTY_COLORS[i % DIFFICULTY_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      wrapperStyle={{ zIndex: 30 }}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        border: "1px solid var(--border)",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "var(--foreground)",
                      }}
                      itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                      labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-extrabold tabular-nums text-foreground leading-none">
                    {difficultyTotal.toLocaleString("en-US")}
                  </span>
                  <span className="text-xs text-muted-foreground mt-0.5">tagged</span>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border/70">
                {[
                  { label: "Easy", val: metrics.easyProblems ?? 0, bar: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-400" },
                  { label: "Medium", val: metrics.mediumProblems ?? 0, bar: "bg-violet-400", text: "text-violet-700 dark:text-violet-300" },
                  { label: "Hard", val: metrics.hardProblems ?? 0, bar: "bg-violet-600", text: "text-foreground" },
                ].map((row) => {
                  const pct = difficultyTotal > 0 ? Math.round((row.val / difficultyTotal) * 100) : 0
                  return (
                    <div key={row.label} className="grid grid-cols-[52px_1fr_auto] items-center gap-2 text-xs">
                      <span className={`font-semibold ${row.text}`}>{row.label}</span>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-bold tabular-nums text-foreground">{row.val}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center">
              <Code2 className="h-5 w-5 text-violet-600 dark:text-violet-400 mx-auto mb-1.5" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">
                Link LeetCode or another platform with difficulty counts to see your Easy / Medium / Hard ring.
              </p>
            </div>
          )}
        </section>

        {/* Column C: 2×2 Compact Signal Tiles (calm neutral cards, balanced density) */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/45 hover:bg-amber-500/[0.06] hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Peak Rating</span>
              <div className="rounded-lg bg-violet-500/10 p-1.5 shrink-0">
                <Trophy className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              </div>
            </div>
            <div>
              <p className="text-3xl font-extrabold tabular-nums text-foreground leading-none">
                {metrics.highestRating !== null ? metrics.highestRating.toLocaleString("en-US") : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 truncate">
                {metrics.highestRatingPlatform ?? "No rated platform"}
              </p>
            </div>
            <div className="pt-2.5 border-t border-border/70 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {peakMeta.stars
                  ? `${peakMeta.stars} tier`
                  : peakMeta.contests !== null
                    ? `${peakMeta.contests} contests`
                    : "Rated peak"}
              </span>
              {peakMeta.maxRating !== null && (
                <span className="font-semibold text-violet-700 dark:text-violet-300 tabular-nums shrink-0">
                  Max {peakMeta.maxRating}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/45 hover:bg-emerald-500/[0.06] hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted-foreground">GitHub</span>
              <div className="rounded-lg bg-emerald-500/10 p-1.5 shrink-0">
                <GitBranch className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
            </div>
            <div>
              <p className="text-3xl font-extrabold tabular-nums text-foreground leading-none">
                {metrics.githubContributions !== null ? metrics.githubContributions.toLocaleString("en-US") : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 truncate">
                {metrics.githubContributions !== null ? "Contributions" : metrics.hasGithub ? "Connected" : "Not linked"}
              </p>
            </div>
            <div className="pt-2.5 border-t border-border/70 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {githubMeta.repos !== null ? `${githubMeta.repos} public repos` : "No repo data"}
              </span>
              {githubMeta.followers !== null && (
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                  {githubMeta.followers} flw
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-fuchsia-500/45 hover:bg-fuchsia-500/[0.06] hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Open Roles</span>
              <div className="rounded-lg bg-violet-500/10 p-1.5 shrink-0">
                <Briefcase className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              </div>
            </div>
            <div>
              <p className="text-3xl font-extrabold tabular-nums text-foreground leading-none">
                {jobs.loading ? "—" : jobs.data.length}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 truncate">
                {applications.loading ? "Checking status" : `${applications.data.length} applied`}
              </p>
            </div>
            <div className="pt-2.5 border-t border-border/70">
              <button
                type="button"
                onClick={() => setActiveTab("opportunities")}
                className="text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline inline-flex items-center gap-1"
              >
                Review matches →
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-600/45 hover:bg-teal-600/[0.06] hover:shadow-md">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Rank</span>
              <div className="rounded-lg bg-violet-500/10 p-1.5 shrink-0">
                <Globe className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              </div>
            </div>
            <div>
              <p className="text-3xl font-extrabold tabular-nums text-foreground leading-none">
                {ranking.data.globalRank !== null ? `#${ranking.data.globalRank}` : "—"}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 truncate">
                {ranking.data.collegeRank !== null
                  ? `College #${ranking.data.collegeRank}`
                  : ranking.data.globalRank !== null
                    ? `of ${ranking.data.totalGlobal}`
                    : "Not ranked yet"}
              </p>
            </div>
            <div className="pt-2.5 border-t border-border/70 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {ranking.data.globalRank !== null ? "Global standing" : `${metrics.platformCount} linked`}
              </span>
              <span className="font-semibold text-foreground tabular-nums shrink-0">
                {scoreBreakdown.total} pts
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ══ ZONE 2: MOMENTUM CHART + CONNECTED PLATFORMS LIST ═══════ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Dated submission chart OR dynamic multi-view connected platforms chart */}
        <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {monthlyStats.data.hasHistoricalData ? "Submission pulse" : "Platform comparison"}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {monthlyStats.data.hasHistoricalData
                  ? "Verified dated submissions across 7d, 30d, 90d, and monthly views."
                  : effectiveChartTab === "solved"
                    ? `Showing ${platformSolvedChart.length} of ${metrics.platformCount} connected platforms with solved counts.`
                    : effectiveChartTab === "ratings"
                      ? `Showing ${platformRatingChart.length} of ${metrics.platformCount} connected platforms with ratings or scores.`
                      : `Overview across all ${metrics.platformCount} connected platform${metrics.platformCount === 1 ? "" : "s"} with native units.`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!monthlyStats.data.hasHistoricalData && metrics.platformCount > 0 && (
                <div
                  className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 gap-0.5"
                  role="group"
                  aria-label="Platform chart metric"
                >
                  <button
                    type="button"
                    onClick={() => setPlatformChartTab("all")}
                    aria-pressed={effectiveChartTab === "all"}
                    className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${effectiveChartTab === "all"
                      ? "bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                  >
                    All ({platformAllChart.length})
                  </button>
                  {platformSolvedChart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlatformChartTab("solved")}
                      aria-pressed={effectiveChartTab === "solved"}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${effectiveChartTab === "solved"
                        ? "bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                    >
                      Solved ({platformSolvedChart.length})
                    </button>
                  )}
                  {platformRatingChart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlatformChartTab("ratings")}
                      aria-pressed={effectiveChartTab === "ratings"}
                      className={`h-7 px-2.5 rounded-lg text-xs font-semibold transition-all duration-200 ${effectiveChartTab === "ratings"
                        ? "bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                    >
                      Ratings ({platformRatingChart.length})
                    </button>
                  )}
                </div>
              )}
              <Button
                asChild
                size="sm"
                className="rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-100 border-0 transition-all duration-200 hover:-translate-y-0.5"
              >
                <Link href="/student/analytics">Full analytics</Link>
              </Button>
            </div>
          </div>

          {monthlyStats.data.hasHistoricalData ? (
            <ProgressChart
              daily={monthlyStats.data.daily}
              monthlyData={monthlyStats.data.data}
              sources={monthlyStats.data.sources}
              hasHistoricalData={monthlyStats.data.hasHistoricalData}
            />
          ) : metrics.platforms.length > 0 ? (
            effectiveChartTab === "solved" && platformSolvedChart.length > 0 ? (
              (() => {
                const totalSolved = platformSolvedChart.reduce((sum, p) => sum + p.solved, 0)
                const top = platformSolvedChart[0]
                return (
                  <div className="flex-1 flex flex-col gap-4 min-h-0">
                    <div className="relative flex-1 min-h-[240px] w-full">
                      <div className="absolute inset-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={platformSolvedChart}
                            margin={{ top: 24, right: 12, left: -12, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                            <XAxis
                              dataKey="name"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontWeight: 500 }}
                            />
                            <YAxis
                              allowDecimals={false}
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                            />
                            <Tooltip
                              wrapperStyle={{ zIndex: 30 }}
                              cursor={{ fill: "rgba(113, 113, 122, 0.08)" }}
                              contentStyle={{
                                backgroundColor: "var(--card)",
                                border: "1px solid var(--border)",
                                borderRadius: "10px",
                                fontSize: "12px",
                                color: "var(--foreground)",
                              }}
                              itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                              labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                            />
                            <Bar
                              dataKey="solved"
                              name="Problems Solved"
                              maxBarSize={76}
                              radius={[8, 8, 0, 0]}
                            >
                              {platformSolvedChart.map((entry, idx) => (
                                <Cell key={entry.id} fill={getPlatformBarColor(entry.id, idx)} />
                              ))}
                              <LabelList
                                dataKey="solved"
                                position="top"
                                style={{ fill: "var(--foreground)", fontSize: 12, fontWeight: 700 }}
                              />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Real share breakdown matching platforms with solved counts */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {platformSolvedChart.map((item, idx) => {
                        const pct = totalSolved > 0 ? Math.round((item.solved / totalSolved) * 100) : 0
                        const barColor = getPlatformBarColor(item.id, idx)
                        return (
                          <div
                            key={item.id}
                            style={{ borderLeftWidth: 3, borderLeftColor: barColor }}
                            className="rounded-xl border border-border/80 bg-muted/20 px-3 py-2.5 space-y-1.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:bg-muted/40 hover:shadow-xs"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground truncate">
                                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: barColor }} aria-hidden="true" />
                                {item.name}
                              </span>
                              <span className="font-bold tabular-nums text-foreground shrink-0">
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${pct}%`, backgroundColor: barColor }}
                              />
                            </div>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {item.solved.toLocaleString("en-US")} solved
                            </p>
                          </div>
                        )
                      })}
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-border/70 text-xs text-muted-foreground">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Total across {platformSolvedChart.length} of {metrics.platformCount} platform{metrics.platformCount === 1 ? "" : "s"}:{" "}
                          <span className="font-semibold text-foreground tabular-nums">
                            {totalSolved.toLocaleString("en-US")} solved
                          </span>
                        </span>
                        <span>
                          Top:{" "}
                          <span className="font-semibold text-violet-700 dark:text-violet-300">
                            {top?.name}
                          </span>
                        </span>
                      </div>
                      {otherConnectedSummary.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          Also connected (different metrics): {otherConnectedSummary.join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })()
            ) : effectiveChartTab === "ratings" && platformRatingChart.length > 0 ? (
              <div className="flex-1 flex flex-col gap-4 min-h-0">
                <div className="relative flex-1 min-h-[240px] w-full">
                  <div className="absolute inset-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={platformRatingChart}
                        margin={{ top: 24, right: 12, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontWeight: 500 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                        />
                        <Tooltip
                          wrapperStyle={{ zIndex: 30 }}
                          cursor={{ fill: "rgba(113, 113, 122, 0.08)" }}
                          formatter={(value: number | string, _name, item: any) => [
                            Number(value).toLocaleString("en-US"),
                            item?.payload?.metric ?? "Value",
                          ]}
                          contentStyle={{
                            backgroundColor: "var(--card)",
                            border: "1px solid var(--border)",
                            borderRadius: "10px",
                            fontSize: "12px",
                            color: "var(--foreground)",
                          }}
                          itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                          labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                        />
                        <Bar
                          dataKey="value"
                          name="Rating / Score"
                          maxBarSize={76}
                          radius={[8, 8, 0, 0]}
                        >
                          {platformRatingChart.map((entry, idx) => (
                            <Cell key={entry.id} fill={getPlatformBarColor(entry.id, idx)} />
                          ))}
                          <LabelList
                            dataKey="value"
                            position="top"
                            style={{ fill: "var(--foreground)", fontSize: 12, fontWeight: 700 }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {platformRatingChart.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{ borderLeftWidth: 3, borderLeftColor: getPlatformBarColor(item.id, idx) }}
                      className="rounded-xl border border-border/80 bg-muted/20 px-3 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:bg-muted/40 hover:shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: getPlatformBarColor(item.id, idx) }} aria-hidden="true" />
                          {item.name}
                        </span>
                        <span className="font-bold tabular-nums text-foreground shrink-0">
                          {item.value.toLocaleString("en-US")}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{item.metric}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/70 text-xs text-muted-foreground">
                  <span>
                    Showing {platformRatingChart.length} of {metrics.platformCount} connected platform{metrics.platformCount === 1 ? "" : "s"} with native ratings or scores.
                  </span>
                  <span>
                    Highest:{" "}
                    <span className="font-semibold text-violet-700 dark:text-violet-300">
                      {platformRatingChart[0]?.name} ({platformRatingChart[0]?.value.toLocaleString("en-US")})
                    </span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-4 min-h-0">
                <div className="relative flex-1 min-h-[260px] w-full">
                  <div className="absolute inset-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={platformAllChart}
                        margin={{ top: 24, right: 12, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontWeight: 500 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                        />
                        <Tooltip
                          wrapperStyle={{ zIndex: 30 }}
                          cursor={{ fill: "rgba(113, 113, 122, 0.08)" }}
                          formatter={(value: number | string, _name, item: any) => [
                            Number(value).toLocaleString("en-US"),
                            item?.payload?.metric ?? "Value",
                          ]}
                          contentStyle={{
                            backgroundColor: "var(--card)",
                            border: "1px solid var(--border)",
                            borderRadius: "10px",
                            fontSize: "12px",
                            color: "var(--foreground)",
                          }}
                          itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                          labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                        />
                        <Bar
                          dataKey="value"
                          name="Primary Metric"
                          maxBarSize={72}
                          radius={[8, 8, 0, 0]}
                        >
                          {platformAllChart.map((entry, idx) => (
                            <Cell key={entry.id} fill={getPlatformBarColor(entry.id, idx)} />
                          ))}
                          <LabelList
                            dataKey="value"
                            position="top"
                            style={{ fill: "var(--foreground)", fontSize: 12, fontWeight: 700 }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Native-unit readout cards for every connected platform */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {platformAllChart.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{ borderLeftWidth: 3, borderLeftColor: getPlatformBarColor(item.id, idx) }}
                      className="rounded-xl border border-border/80 bg-muted/20 px-3 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:bg-muted/40 hover:shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: getPlatformBarColor(item.id, idx) }} aria-hidden="true" />
                          {item.name}
                        </span>
                        <span className="font-bold tabular-nums text-foreground shrink-0">
                          {item.value.toLocaleString("en-US")}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{item.metric}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/70 text-xs text-muted-foreground">
                  <span>
                    Showing all {platformAllChart.length} connected platform{platformAllChart.length === 1 ? "" : "s"} using each platform&apos;s primary metric (units vary).
                  </span>
                  {platformSolvedChart.length > 0 && (
                    <span>
                      Total solved:{" "}
                      <span className="font-semibold text-foreground tabular-nums">
                        {platformSolvedChart.reduce((sum, p) => sum + p.solved, 0).toLocaleString("en-US")}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            )
          ) : (
            <EmptyState
              icon={Activity}
              title="Connect a platform to visualize progress"
              description="Once you link LeetCode, Codeforces, CodeChef, or GitHub, real charts appear automatically here."
            />
          )}
        </section>

        {/* Right: Sleek Connected Platforms Ledger */}
        <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-emerald-500/45 hover:bg-emerald-500/[0.02] hover:shadow-md flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Connected platforms ({metrics.platformCount})
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Live synced stats and status per linked account.
              </p>
            </div>
          </div>

          {metrics.platforms.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <EmptyState
                icon={Code2}
                title="No accounts linked"
                description="Use Add Platform at the top to connect your real coding profiles."
              />
            </div>
          ) : (
            <ul className="space-y-2.5 flex-1">
              {metrics.platforms.map((platform, idx) => (
                <li
                  key={platform.id}
                  style={{ borderLeftWidth: 3, borderLeftColor: getPlatformBarColor(platform.id, idx) }}
                  className="rounded-xl border border-border/80 bg-muted/20 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-foreground/25 hover:bg-muted/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: getPlatformBarColor(platform.id, idx) }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{platform.name}</p>
                        <p className="text-xs text-muted-foreground truncate">@{platform.username}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <StatusBadge
                        status={platform.syncError ? "sync error" : platform.synced ? "synced" : "pending"}
                      />
                      {platform.profileUrl && (
                        <a
                          href={platform.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${platform.name}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => triggerUnlink(platform.id, platform.name)}
                        disabled={isUpdating}
                        aria-label={`Unlink ${platform.name}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-rose-500/15 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {platform.syncError && (
                    <p className="flex items-center gap-1.5 text-xs text-destructive mt-2">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {platform.syncError}
                    </p>
                  )}

                  {platform.metrics.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-border/60 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {platform.metrics.map((m) => (
                        <span key={m.label} className="text-muted-foreground">
                          {m.label}: <span className="font-semibold text-foreground tabular-nums">{m.value}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ══ ZONE 3: TABBED CAREER FEED (no endless vertical scroll) ═ */}
      <section id="applications" className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-amber-500/45 hover:shadow-md">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <TabsList className="h-10 w-fit">
              <TabsTrigger value="opportunities" className="gap-1.5">
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                Jobs ({jobs.data.length})
              </TabsTrigger>
              <TabsTrigger value="applications" className="gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Applications ({applications.data.length})
              </TabsTrigger>
              <TabsTrigger value="activity" className="gap-1.5">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                Activity ({activity.data.length})
              </TabsTrigger>
            </TabsList>

            <Button
              asChild
              size="sm"
              variant="outline"
              className="gap-1 rounded-xl border-border bg-card hover:bg-muted text-foreground transition-all duration-200 hover:-translate-y-0.5 w-fit"
            >
              <Link href="/student/jobs">
                Explore All Jobs <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <TabsContent value="opportunities" className="mt-0">
            {jobs.loading ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-36 rounded-xl bg-muted/60 animate-pulse" />
                ))}
              </div>
            ) : jobs.error ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
                <span>{jobs.error}</span>
                <Button size="sm" variant="outline" onClick={() => void loadJobs()}>Retry</Button>
              </div>
            ) : jobs.data.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No eligible open jobs right now"
                description="Active roles matching your skills and coding thresholds will appear here."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {jobs.data.slice(0, 6).map((job) => {
                  const info = evaluateJobMatchVisibility(student, metrics, job)
                  const deadline = formatShortDate(job.deadline)
                  return (
                    <article
                      key={job._id}
                      className="flex flex-col rounded-xl border border-border bg-muted/20 p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-md hover:bg-muted/40"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground truncate">{job.title}</h3>
                          <p className="text-xs text-muted-foreground truncate">
                            {job.companyName}
                            {job.type ? ` · ${job.type}` : ""}
                          </p>
                        </div>
                        {info.showMatch && typeof job.matchScore === "number" && (
                          <Badge variant="outline" className="text-xs border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0 tabular-nums">
                            {job.matchScore}%
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mb-2">{info.reason}</p>
                      <div className="text-xs text-muted-foreground space-y-0.5 mb-3 flex-1">
                        {job.salary && <p className="font-medium text-emerald-700 dark:text-emerald-400">{job.salary}</p>}
                        {job.location && <p>{job.location}</p>}
                        <p className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {deadline ? `Due ${deadline}` : "No deadline listed"}
                        </p>
                      </div>
                      <Button
                        asChild
                        size="sm"
                        className="w-full rounded-xl bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <Link href="/student/jobs">View & Apply</Link>
                      </Button>
                    </article>
                  )
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="applications" className="mt-0 space-y-4">
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {[
                { label: "Applied", val: appCounts.applied, accent: "border-l-[3px] border-l-zinc-500" },
                { label: "Review", val: appCounts.review, accent: "border-l-[3px] border-l-amber-500" },
                { label: "Shortlisted", val: appCounts.shortlisted, accent: "border-l-[3px] border-l-violet-500" },
                { label: "Interview", val: appCounts.interview, accent: "border-l-[3px] border-l-orange-500" },
                { label: "Offer", val: appCounts.offer, accent: "border-l-[3px] border-l-emerald-500" },
                { label: "Rejected", val: appCounts.rejected, accent: "border-l-[3px] border-l-rose-500" },
              ].map((st) => (
                <div
                  key={st.label}
                  className={`rounded-xl border border-border ${st.accent} bg-muted/30 p-3 text-center transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted/60`}
                >
                  <p className="text-xs text-muted-foreground">{st.label}</p>
                  <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">{st.val}</p>
                </div>
              ))}
            </div>
            {applications.data.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No applications submitted yet"
                description="Apply to an open role in the Jobs tab to track progress here."
              />
            ) : (
              <ul className="space-y-2">
                {applications.data.map((app) => (
                  <li key={app._id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/45 hover:bg-violet-500/[0.06] hover:shadow-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{app.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {app.companyName} · {formatShortDate(app.appliedAt) ?? "Date not recorded"}
                      </p>
                    </div>
                    <StatusBadge status={app.myStatus || "Applied"} />
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="activity" className="mt-0">
            {activity.data.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No recent activity yet"
                description="Sync your connected coding platforms to populate this timeline."
              />
            ) : (
              <ul className="space-y-2">
                {activity.data.map((item, idx) => (
                  <li key={`${item.title ?? "a"}-${idx}`} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/45 hover:bg-violet-500/[0.06] hover:shadow-xs">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{item.title || "Activity update"}</p>
                      {item.detail && <p className="text-xs text-muted-foreground mt-0.5">{item.detail}</p>}
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatDateTime(item.timestamp ?? item.date ?? item.createdAt) ?? "No date"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </section>
    </div>
  )
}
