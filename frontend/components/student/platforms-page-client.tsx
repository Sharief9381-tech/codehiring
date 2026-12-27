"use client"

import { useState, useCallback, useEffect, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ExternalLink,
  Trash2,
  RefreshCw,
  ShieldCheck,
  Clock,
  Code2,
  Trophy,
  AlertCircle,
  Globe,
  CheckCircle2,
  Info,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { AddPlatformDialog } from "@/frontend/components/student/add-platform-dialog"
import { PlatformLogo } from "@/frontend/components/student/platform-logo"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import {
  extractDashboardMetrics,
  formatDateTime,
  formatPlatformName,
} from "@/frontend/components/student/dashboard/helpers"

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i

const PLATFORM_ACCENT: Record<string, string> = {
  leetcode: "border-b-[4px] border-r-[4px] border-b-orange-500 border-r-orange-500",
  codechef: "border-b-[4px] border-r-[4px] border-b-amber-800 border-r-amber-800 dark:border-b-amber-600 dark:border-r-amber-600",
  hackerrank: "border-b-[4px] border-r-[4px] border-b-emerald-500 border-r-emerald-500",
  geeksforgeeks: "border-b-[4px] border-r-[4px] border-b-lime-600 border-r-lime-600",
  github: "border-b-[4px] border-r-[4px] border-b-zinc-700 border-r-zinc-700 dark:border-b-zinc-300 dark:border-r-zinc-300",
  codeforces: "border-b-[4px] border-r-[4px] border-b-rose-500 border-r-rose-500",
  atcoder: "border-b-[4px] border-r-[4px] border-b-violet-500 border-r-violet-500",
  hackerearth: "border-b-[4px] border-r-[4px] border-b-fuchsia-500 border-r-fuchsia-500",
}

const CORE_PLATFORMS: Array<{ id: string; name: string; tracks: string }> = [
  { id: "leetcode", name: "LeetCode", tracks: "Solved, Easy/Med/Hard, contest rating, global rank" },
  { id: "codechef", name: "CodeChef", tracks: "Current & highest rating, stars, contests, global rank" },
  { id: "hackerrank", name: "HackerRank", tracks: "Skill badges, certificates, domain scores, points" },
  { id: "geeksforgeeks", name: "GeeksforGeeks", tracks: "Solved, coding score, institute rank, streak, POTDs" },
  { id: "github", name: "GitHub", tracks: "Public repos, 1y contributions, languages, followers" },
]

function showVal(v: unknown, formatter?: (n: number) => string, allowZero = false): string {
  if (typeof v === "number" && Number.isFinite(v) && (allowZero ? v >= 0 : v > 0)) {
    return formatter ? formatter(v) : v.toLocaleString("en-US")
  }
  if (typeof v === "string" && v.trim() !== "") return v.trim()
  return "Unavailable"
}

function getPlatformSpecificRows(id: string, stats: Record<string, any> | null): Array<{ label: string; value: string }> {
  if (!stats || typeof stats !== "object") return []

  switch (id) {
    case "leetcode": {
      const hasDiff =
        typeof stats.easySolved === "number" ||
        typeof stats.mediumSolved === "number" ||
        typeof stats.hardSolved === "number"
      return [
        { label: "Problems Solved", value: showVal(stats.totalSolved, undefined, true) },
        {
          label: "Easy / Med / Hard",
          value: hasDiff ? `${stats.easySolved ?? 0} / ${stats.mediumSolved ?? 0} / ${stats.hardSolved ?? 0}` : "Unavailable",
        },
        { label: "Contest Rating", value: showVal(stats.contestRating, (n) => Math.round(n).toLocaleString("en-US")) },
        { label: "Contests Attended", value: showVal(stats.attendedContestsCount, undefined, true) },
        { label: "Global Ranking", value: showVal(stats.ranking, (n) => `#${n.toLocaleString("en-US")}`) },
        { label: "Acceptance Rate", value: showVal(stats.acceptanceRate, (n) => `${n}%`) },
      ]
    }
    case "codechef": {
      const contests =
        Array.isArray(stats.contests) && stats.contests.length > 0
          ? stats.contests.length
          : stats.contestsParticipated ?? stats.attendedContestsCount
      return [
        { label: "Current Rating", value: showVal(stats.currentRating, undefined, true) },
        { label: "Highest Rating", value: showVal(stats.highestRating, undefined, true) },
        { label: "Stars", value: showVal(stats.stars) },
        { label: "Problems Solved", value: showVal(stats.problemsSolved, undefined, true) },
        { label: "Contests Participated", value: showVal(contests, undefined, true) },
        { label: "Global Ranking", value: showVal(stats.globalRank, (n) => `#${n.toLocaleString("en-US")}`) },
      ]
    }
    case "hackerrank": {
      const badges = Array.isArray(stats.badges) ? stats.badges : []
      const certs = Array.isArray(stats.certifications) ? stats.certifications : []
      const totalBadgeSolved = badges.reduce((s: number, b: any) => s + Number(b?.solved ?? 0), 0)
      const domainSummary =
        badges.length > 0
          ? badges
              .slice(0, 2)
              .map((b: any) => `${b.name} (${b.points ?? 0})`)
              .join(", ")
          : ""
      return [
        { label: "Track Solved", value: showVal(totalBadgeSolved, undefined, true) },
        { label: "Skill Badges", value: String(badges.length) },
        { label: "Certificates", value: String(certs.length) },
        { label: "Domain Scores", value: domainSummary || "None yet" },
        { label: "Points", value: showVal(stats.totalScore, undefined, true) },
      ]
    }
    case "geeksforgeeks": {
      return [
        { label: "Problems Solved", value: showVal(stats.problemsSolved, undefined, true) },
        { label: "Coding Score", value: showVal(stats.codingScore, undefined, true) },
        { label: "Longest Streak", value: showVal(stats.longestStreak, (n) => `${n}d`, true) },
        { label: "POTDs Solved", value: showVal(stats.potdsSolved, undefined, true) },
        { label: "Articles Published", value: showVal(stats.articlesPublished, undefined, true) },
      ]
    }
    case "github": {
      const langs =
        stats.languages && typeof stats.languages === "object"
          ? Object.entries(stats.languages)
              .sort((a, b) => Number(b[1]) - Number(a[1]))
              .slice(0, 3)
              .map(([k]) => k)
              .join(", ")
          : ""
      return [
        { label: "Public Repositories", value: showVal(stats.publicRepos, undefined, true) },
        { label: "Contributions (1y)", value: showVal(stats.totalContributions, undefined, true) },
        { label: "Languages", value: langs || "None detected" },
        { label: "Followers", value: showVal(stats.followers, undefined, true) },
        { label: "Following", value: showVal(stats.following, undefined, true) },
      ]
    }
    case "hackerearth": {
      return [
        { label: "Points", value: showVal(stats.points ?? stats.totalScore, undefined, true) },
        { label: "Contest Ratings", value: showVal(stats.rating, undefined, true) },
        { label: "Problems Solved", value: showVal(stats.problemsSolved, undefined, true) },
        { label: "Solutions Submitted", value: showVal(stats.solutionsSubmitted, undefined, true) },
      ]
    }
    default: {
      const contests =
        Array.isArray(stats.contests) && stats.contests.length > 0
          ? stats.contests.length
          : stats.contestsParticipated ?? stats.attendedContestsCount
      return [
        { label: "Problems Solved", value: showVal(stats.totalSolved ?? stats.problemsSolved) },
        { label: "Current Rating", value: showVal(stats.currentRating ?? stats.rating ?? stats.contestRating) },
        { label: "Highest Rating", value: showVal(stats.highestRating ?? stats.maxRating) },
        { label: "Contests", value: showVal(contests) },
        { label: "Rank / Tier", value: showVal(stats.rank ?? stats.stars ?? (Number(stats.globalRank) > 0 ? `#${stats.globalRank}` : "")) },
      ]
    }
  }
}

export function PlatformsPageClient({ student: initialStudent }: { student: any }) {
  const isGuestMode = !MONGO_ID_RE.test(String(initialStudent?._id ?? ""))
  const [student, setStudent] = useState(initialStudent)
  const [syncingAll, setSyncingAll] = useState(false)
  const [refreshingId, setRefreshingId] = useState<string | null>(null)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const autoRefreshedRef = useRef(false)
  const mountedRef = useRef(true)
  const router = useRouter()

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Hydrate guest-connected platforms so Platforms stays in sync with Dashboard, Profile & Analytics
  useEffect(() => {
    if (!isGuestMode) return
    try {
      const raw = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
      if (!raw) return
      const saved = JSON.parse(raw)
      if (saved && typeof saved === "object") {
        setStudent((prev: any) => ({
          ...prev,
          linkedPlatforms: { ...(prev?.linkedPlatforms || {}), ...saved },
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

  // One-time silent refresh in guest mode for entries that are stale (>5m) or missing newly added fields
  useEffect(() => {
    if (!isGuestMode || autoRefreshedRef.current) return
    const linked = (student?.linkedPlatforms || {}) as Record<string, any>
    const entries = Object.entries(linked).filter(
      ([, data]) => data && typeof data === "object" && (data as any).username,
    )
    if (entries.length === 0) return

    const FIVE_MIN = 5 * 60 * 1000
    const nowMs = Date.now()
    const isStaleOrIncomplete = (pid: string, data: any): boolean => {
      const s = data?.stats
      if (!s || typeof s !== "object") return true
      const lastMs = data?.lastSync ? new Date(data.lastSync).getTime() : 0
      if (!lastMs || Number.isNaN(lastMs) || nowMs - lastMs > FIVE_MIN) return true
      if (pid === "leetcode" && (s.contestRating === undefined || s.acceptanceRate === undefined || s.attendedContestsCount === undefined)) return true
      if (pid === "codechef" && s.contestsParticipated === undefined) return true
      if (pid === "hackerearth" && (s.points === undefined || s.solutionsSubmitted === undefined)) return true
      return false
    }

    const toRefresh = entries.filter(([pid, data]) => isStaleOrIncomplete(pid, data))
    if (toRefresh.length === 0) {
      autoRefreshedRef.current = true
      return
    }

    autoRefreshedRef.current = true
    setSyncingAll(true)
    ;(async () => {
      try {
        const results = await Promise.all(
          toRefresh.map(async ([pid, data]) => {
            try {
              const res = await fetch("/api/platforms/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  platform: pid,
                  username: (data as any).username,
                  includeStats: true,
                }),
              })
              const json = await res.json().catch(() => null)
              if (res.ok && json?.verified && json?.fullStats) {
                return { pid, stats: json.fullStats, lastSync: new Date().toISOString() }
              }
            } catch {
              // Keep existing stats
            }
            return null
          }),
        )
        if (!mountedRef.current) return
        const fresh = results.filter(Boolean) as Array<{ pid: string; stats: any; lastSync: string }>
        if (fresh.length === 0) return
        setStudent((prev: any) => {
          const nextLinked = { ...(prev?.linkedPlatforms || {}) }
          for (const item of fresh) {
            if (!nextLinked[item.pid]) continue
            nextLinked[item.pid] = {
              ...nextLinked[item.pid],
              stats: item.stats,
              lastSync: item.lastSync,
              error: undefined,
            }
          }
          saveGuestPlatforms(nextLinked)
          return { ...prev, linkedPlatforms: nextLinked }
        })
      } finally {
        if (mountedRef.current) setSyncingAll(false)
      }
    })()
  }, [isGuestMode, student?.linkedPlatforms, saveGuestPlatforms])

  const refreshSignedInStudent = useCallback(async () => {
    const res = await fetch("/api/student/profile", { cache: "no-store" })
    if (res.ok) {
      const data = await res.json().catch(() => null)
      if (data?.user) setStudent(data.user)
    }
    router.refresh()
  }, [router])

  const handleGuestPlatformAdded = useCallback(
    (platformId: string, username: string, stats: Record<string, any> | null) => {
      const now = new Date().toISOString()
      setStudent((prev: any) => {
        const nextLinked = {
          ...(prev?.linkedPlatforms || {}),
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

  const handlePlatformAdded = useCallback(async () => {
    await new Promise((r) => setTimeout(r, 600))
    await refreshSignedInStudent()
    toast.success("Platform connected!")
  }, [refreshSignedInStudent])

  const handleRefreshSingle = async (platformId: string, username: string) => {
    setRefreshingId(platformId)
    try {
      if (isGuestMode) {
        const res = await fetch("/api/platforms/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: platformId, username, includeStats: true }),
        })
        const json = await res.json().catch(() => null)
        if (res.ok && json?.verified && json?.fullStats) {
          setStudent((prev: any) => {
            const nextLinked = {
              ...(prev?.linkedPlatforms || {}),
              [platformId]: {
                ...(prev?.linkedPlatforms?.[platformId] || {}),
                stats: json.fullStats,
                lastSync: new Date().toISOString(),
                error: undefined,
              },
            }
            saveGuestPlatforms(nextLinked)
            return { ...prev, linkedPlatforms: nextLinked }
          })
          toast.success(`${formatPlatformName(platformId)} refreshed!`)
        } else {
          toast.error(json?.error || `Could not refresh ${formatPlatformName(platformId)}.`)
        }
      } else {
        const res = await fetch("/api/platforms/sync", { method: "POST" })
        if (!res.ok) throw new Error("failed")
        await refreshSignedInStudent()
        toast.success(`${formatPlatformName(platformId)} refreshed!`)
      }
    } catch {
      toast.error(`Failed to refresh ${formatPlatformName(platformId)}.`)
    } finally {
      setRefreshingId(null)
    }
  }

  const handleRefreshAll = async () => {
    const entries = Object.entries(student?.linkedPlatforms || {}).filter(
      ([, data]) => data && typeof data === "object" && (data as any).username,
    )
    if (entries.length === 0) return

    setSyncingAll(true)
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
        saveGuestPlatforms(updated)
        setStudent((prev: any) => ({ ...prev, linkedPlatforms: updated }))
        if (okCount > 0) {
          toast.success(`Refreshed ${okCount}/${entries.length} platform${entries.length === 1 ? "" : "s"}.`)
        } else {
          toast.error("Could not refresh platforms right now.")
        }
      } else {
        const res = await fetch("/api/platforms/sync", { method: "POST" })
        if (!res.ok) throw new Error("failed")
        const data = await res.json().catch(() => null)
        if (data?.linkedPlatforms) {
          setStudent((prev: any) => ({ ...prev, linkedPlatforms: data.linkedPlatforms }))
        } else {
          await refreshSignedInStudent()
        }
        const failed = data?.summary?.failed ?? 0
        toast[failed > 0 ? "warning" : "success"](
          failed > 0
            ? `Synced with ${failed} platform(s) unavailable.`
            : `All ${data?.summary?.successful ?? entries.length} platforms synced!`,
        )
        router.refresh()
      }
    } catch {
      toast.error("Sync failed. Please try again.")
    } finally {
      setSyncingAll(false)
    }
  }

  const handleDisconnect = async (platformId: string, platformName: string) => {
    try {
      if (isGuestMode) {
        setStudent((prev: any) => {
          const nextLinked = { ...(prev?.linkedPlatforms || {}) }
          delete nextLinked[platformId]
          saveGuestPlatforms(nextLinked)
          return { ...prev, linkedPlatforms: nextLinked }
        })
        setConfirmRemoveId(null)
        toast.success(`Disconnected ${platformName}.`)
      } else {
        const res = await fetch("/api/platforms/link", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: platformId }),
        })
        if (res.ok) {
          setConfirmRemoveId(null)
          toast.success(`Disconnected ${platformName}.`)
          await refreshSignedInStudent()
        } else {
          toast.error("Failed to disconnect platform.")
        }
      }
    } catch {
      toast.error("Failed to disconnect platform.")
    }
  }

  const lp = (student?.linkedPlatforms || {}) as Record<string, any>
  const metrics = useMemo(() => extractDashboardMetrics(student), [student])
  const connectedIds = useMemo(() => metrics.platforms.map((p) => p.id), [metrics.platforms])
  const lastSyncLabel = formatDateTime(metrics.lastSyncedAt)

  const summaryStats = useMemo(() => {
    let solvedSum = 0
    let solvedPlatforms = 0
    let contestsSum = 0
    let hasContests = false

    for (const [id, raw] of Object.entries(lp)) {
      const s = raw && typeof raw === "object" ? raw.stats : null
      if (!s) continue
      const solved = Number(s.totalSolved ?? s.problemsSolved ?? 0)
      if (id !== "github" && solved > 0) {
        solvedSum += solved
        solvedPlatforms++
      }
      const c =
        Array.isArray(s.contests) && s.contests.length > 0
          ? s.contests.length
          : typeof s.contestsParticipated === "number"
            ? s.contestsParticipated
            : typeof s.attendedContestsCount === "number"
              ? s.attendedContestsCount
              : 0
      if (c > 0) {
        contestsSum += c
        hasContests = true
      }
    }

    return {
      solvedSum: solvedPlatforms > 0 ? solvedSum : null,
      solvedPlatforms,
      contestsSum: hasContests ? contestsSum : null,
    }
  }, [lp])

  const unconnectedCore = useMemo(
    () => CORE_PLATFORMS.filter((p) => !connectedIds.includes(p.id)),
    [connectedIds],
  )

  return (
    <div className="space-y-5 pb-10">
      {/* ══ HEADER ══════════════════════════════════════════════════ */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between px-1">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Platforms</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Connect, compare, and refresh public coding profiles. CodeHiring never asks for platform passwords.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <AddPlatformDialog
            connectedPlatforms={connectedIds}
            onPlatformAdded={handlePlatformAdded}
            guestMode={isGuestMode}
            onGuestPlatformAdded={handleGuestPlatformAdded}
          />
          <Button
            type="button"
            size="sm"
            onClick={handleRefreshAll}
            disabled={syncingAll || metrics.platformCount === 0}
            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/25 disabled:opacity-60 disabled:hover:translate-y-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? "animate-spin" : ""}`} aria-hidden="true" />
            {syncingAll ? "Refreshing..." : "Refresh All"}
          </Button>
        </div>
      </header>

      {/* ══ OVERALL PLATFORM COMPARISON STRIP ═══════════════════════ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border border-b-[4px] border-r-[4px] border-b-violet-500 border-r-violet-500 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-violet-500/[0.05] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Connected Platforms</span>
            <Globe className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground mt-2">{metrics.platformCount}</p>
          <p className="text-xs text-muted-foreground mt-1">Active account links</p>
        </div>

        <div className="rounded-2xl border border-border border-b-[4px] border-r-[4px] border-b-orange-500 border-r-orange-500 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-orange-500/[0.05] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Total Coding Problems</span>
            <Code2 className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
          </div>
          <p className={`mt-2 tabular-nums ${summaryStats.solvedSum !== null ? "text-2xl font-extrabold text-foreground" : "text-sm font-semibold text-muted-foreground"}`}>
            {summaryStats.solvedSum !== null ? summaryStats.solvedSum.toLocaleString("en-US") : "Unavailable"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {summaryStats.solvedPlatforms > 0 ? `Sum across ${summaryStats.solvedPlatforms} platforms (overlap possible)` : "No solved counts yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-border border-b-[4px] border-r-[4px] border-b-emerald-500 border-r-emerald-500 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-500/[0.05] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Total Contests</span>
            <Trophy className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <p className={`mt-2 tabular-nums ${summaryStats.contestsSum !== null ? "text-2xl font-extrabold text-foreground" : "text-sm font-semibold text-muted-foreground"}`}>
            {summaryStats.contestsSum !== null ? summaryStats.contestsSum.toLocaleString("en-US") : "Unavailable"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Where exposed by platform APIs</p>
        </div>

        <div className="rounded-2xl border border-border border-b-[4px] border-r-[4px] border-b-teal-600 border-r-teal-600 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-teal-500/[0.05] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Last Synchronised</span>
            <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          </div>
          <p className={`mt-2 ${lastSyncLabel ? "text-base font-bold text-foreground" : "text-sm font-semibold text-muted-foreground"}`}>
            {lastSyncLabel ?? "Not synced yet"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Ratings kept separate per platform</p>
        </div>
      </div>

      {/* Data policy transparency strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
          Platform ratings use different scales (e.g. LeetCode vs CodeChef) and are never directly compared. Missing values show Unavailable, never 0.
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Public read-only data
        </span>
      </div>

      {/* ══ CONNECTED PLATFORMS GRID ════════════════════════════════ */}
      {metrics.platforms.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-3">
          <Code2 className="h-8 w-8 text-violet-600 dark:text-violet-400 mx-auto" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-foreground">No coding platforms connected yet</h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
              Use Add Platform above to link LeetCode, CodeChef, HackerRank, GeeksforGeeks, or GitHub using your username.
            </p>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {metrics.platforms.map((platform) => {
            const stats = lp[platform.id]?.stats ?? null
            const rows = getPlatformSpecificRows(platform.id, stats)
            const accent = PLATFORM_ACCENT[platform.id] ?? "border-b-[4px] border-r-[4px] border-b-violet-500 border-r-violet-500"
            const isRefreshing = refreshingId === platform.id
            const isConfirming = confirmRemoveId === platform.id

            return (
              <article
                key={platform.id}
                className={`rounded-2xl border border-border ${accent} bg-card p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md flex flex-col justify-between gap-4`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PlatformLogo platformId={platform.id} />
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-foreground truncate">{platform.name}</h2>
                      <p className="text-xs text-muted-foreground truncate">@{platform.username}</p>
                    </div>
                  </div>
                  <StatusBadge status={platform.syncError ? "sync error" : platform.synced ? "synced" : "pending"} />
                </div>

                {/* Sync meta */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Public profile data
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatDateTime(platform.lastSync) ?? "Not synced"}
                  </span>
                </div>

                {platform.syncError && (
                  <p className="flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {platform.syncError}
                  </p>
                )}

                {/* Platform-specific metrics */}
                <div className="space-y-2 pt-3 border-t border-border/70 flex-1">
                  {rows.length > 0 ? (
                    rows.map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                        <span className="text-muted-foreground shrink-0">{row.label}</span>
                        <span
                          className={`truncate text-right tabular-nums ${
                            row.value === "Unavailable"
                              ? "text-muted-foreground font-normal"
                              : "text-foreground font-bold"
                          }`}
                        >
                          {row.value}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No statistics fetched yet. Click Refresh Data.</p>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-border/70 flex flex-wrap items-center gap-2">
                  {platform.profileUrl && (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="flex-1 gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground"
                    >
                      <a href={platform.profileUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        View Profile
                      </a>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isRefreshing || syncingAll}
                    onClick={() => void handleRefreshSingle(platform.id, platform.username)}
                    className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} aria-hidden="true" />
                    Refresh
                  </Button>
                  {isConfirming ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleDisconnect(platform.id, platform.name)}
                        className="rounded-xl bg-destructive text-[#ffffff] hover:opacity-90 border-0 h-8 px-2.5 text-xs"
                      >
                        Confirm
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirmRemoveId(null)}
                        className="rounded-xl h-8 px-2 text-xs"
                      >
                        No
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Disconnect ${platform.name}`}
                      onClick={() => setConfirmRemoveId(platform.id)}
                      className="rounded-xl border-border text-muted-foreground hover:text-rose-600 hover:border-rose-500/40 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* ══ SUPPORTED CORE PLATFORMS NOT YET CONNECTED ══════════════ */}
      {unconnectedCore.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-foreground px-1">Recommended Platforms to Connect</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {unconnectedCore.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border border-border ${PLATFORM_ACCENT[item.id] ?? ""} bg-card p-3.5 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm`}
              >
                <div className="flex items-center gap-2.5">
                  <PlatformLogo platformId={item.id} size="sm" />
                  <span className="text-sm font-bold text-foreground">{item.name}</span>
                </div>
                <p className="text-xs text-muted-foreground">{item.tracks}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
