"use client"

import { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Sparkles,
  Pencil,
  Save,
  X,
  Loader2,
  MapPin,
  CheckCircle2,
  Circle,
  Github,
  Linkedin,
  Globe,
  Twitter,
  GraduationCap,
  Mail,
  Phone,
  Trophy,
  Activity,
  Star,
  FileText,
  ExternalLink,
  Code2,
  Plus,
  GitBranch,
  Award,
  Flame,
  Copy,
  Check,
  ArrowRight,
  RotateCcw,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { ProfileForm } from "@/frontend/components/student/profile-form"
import { ActivityHeatmap } from "@/frontend/components/student/activity-heatmap"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { PlatformLogo } from "@/frontend/components/student/platform-logo"
import { extractDashboardMetrics, formatDateTime } from "@/frontend/components/student/dashboard/helpers"
import { getCodeHiringScoreBreakdown } from "@/shared/score"

const PLATFORM_LEFT_ACCENT: Record<string, string> = {
  leetcode: "border-t-[4px] border-t-orange-500",
  hackerrank: "border-t-[4px] border-t-emerald-500",
  geeksforgeeks: "border-t-[4px] border-t-lime-600",
  codechef: "border-t-[4px] border-t-amber-800 dark:border-t-amber-600",
  codeforces: "border-t-[4px] border-t-rose-500",
  atcoder: "border-t-[4px] border-t-violet-500",
  hackerearth: "border-t-[4px] border-t-fuchsia-500",
  github: "border-t-[4px] border-t-zinc-700 dark:border-t-zinc-300",
}

const SCORE_ACCENTS: Record<string, { border: string; bar: string; hover: string }> = {
  problems: { border: "border-t-[4px] border-t-violet-500", bar: "bg-violet-500", hover: "hover:bg-violet-500/[0.06]" },
  rating: { border: "border-t-[4px] border-t-amber-500", bar: "bg-amber-500", hover: "hover:bg-amber-500/[0.06]" },
  github: { border: "border-t-[4px] border-t-emerald-500", bar: "bg-emerald-500", hover: "hover:bg-emerald-500/[0.06]" },
  contests: { border: "border-t-[4px] border-t-rose-500", bar: "bg-rose-500", hover: "hover:bg-rose-500/[0.06]" },
  profile: { border: "border-t-[4px] border-t-teal-600", bar: "bg-teal-600", hover: "hover:bg-teal-500/[0.06]" },
}

const ACHIEVEMENT_ACCENTS = [
  { border: "border-t-[4px] border-t-violet-500", bg: "bg-violet-500/10", text: "text-violet-600 dark:text-violet-400", hover: "hover:bg-violet-500/[0.06]" },
  { border: "border-t-[4px] border-t-amber-500", bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400", hover: "hover:bg-amber-500/[0.06]" },
  { border: "border-t-[4px] border-t-emerald-500", bg: "bg-emerald-500/10", text: "text-emerald-600 dark:text-emerald-400", hover: "hover:bg-emerald-500/[0.06]" },
  { border: "border-t-[4px] border-t-rose-500", bg: "bg-rose-500/10", text: "text-rose-600 dark:text-rose-400", hover: "hover:bg-rose-500/[0.06]" },
  { border: "border-t-[4px] border-t-teal-600", bg: "bg-teal-500/10", text: "text-teal-600 dark:text-teal-400", hover: "hover:bg-teal-500/[0.06]" },
  { border: "border-t-[4px] border-t-fuchsia-500", bg: "bg-fuchsia-500/10", text: "text-fuchsia-600 dark:text-fuchsia-400", hover: "hover:bg-fuchsia-500/[0.06]" },
]

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const GUEST_PROFILE_KEY = "codehiring-guest-profile"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i

function getInitials(name: string): string {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

function getOrdinalYear(year: number): string {
  const mod100 = year % 100
  if (mod100 >= 11 && mod100 <= 13) return `${year}th Year`
  switch (year % 10) {
    case 1:
      return `${year}st Year`
    case 2:
      return `${year}nd Year`
    case 3:
      return `${year}rd Year`
    default:
      return `${year}th Year`
  }
}

function getAcademicYearLabel(user: any): string {
  const gradYear = Number(user?.graduationYear)
  if (!gradYear) return ""
  const currentYear = new Date().getFullYear()
  if (user?.isGraduate || gradYear <= currentYear) {
    return `Class of ${gradYear}`
  }
  const studyYear = Math.min(4, Math.max(1, 4 - (gradYear - currentYear) + 1))
  return `${getOrdinalYear(studyYear)} · Class of ${gradYear}`
}

function buildSafeHref(raw: string, base?: string): string {
  const s = String(raw).trim()
  if (/^https?:\/\//i.test(s)) return s
  if (base) {
    const clean = s.replace(/^(https?:\/\/)?(www\.)?(linkedin\.com\/in\/|github\.com\/)/i, "")
    return `${base}${clean}`
  }
  return `https://${s}`
}

/** Clean single-colour SVG readiness ring matching the student dashboard */
function ReadinessRing({ score }: { score: number }) {
  const radius = 44
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(1000, score))
  const offset = circumference * (1 - clamped / 1000)

  return (
    <div className="relative flex items-center justify-center w-28 h-28 shrink-0">
      <svg
        className="w-full h-full -rotate-90"
        viewBox="0 0 112 112"
        role="img"
        aria-label={`CodeHiring score ${clamped} out of 1000`}
      >
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          className="text-violet-200 dark:text-violet-500/20"
        />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke="#7c3aed"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-extrabold tabular-nums text-foreground leading-none">{clamped}</span>
        <span className="text-xs text-muted-foreground mt-1">/ 1000</span>
      </div>
    </div>
  )
}

interface LiveAchievement {
  id: string
  title: string
  desc: string
  icon: React.ComponentType<{ className?: string }>
  tone: "violet" | "emerald"
  earnedAt?: string
}

function computeAchievements(user: any): LiveAchievement[] {
  const saved: any[] = Array.isArray(user?.achievements) ? user.achievements : []
  if (saved.length > 0) {
    return saved.map((a, i) => ({
      id: String(a.id ?? i),
      title: String(a.title ?? "Achievement"),
      desc: String(a.desc ?? ""),
      icon: Award,
      tone: i % 2 === 0 ? "violet" : "emerald",
      earnedAt:
        typeof a.earnedAt === "string" && a.earnedAt.includes("T")
          ? new Date(a.earnedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
          : typeof a.earnedAt === "string"
            ? a.earnedAt
            : undefined,
    }))
  }

  const lp = (user?.linkedPlatforms ?? {}) as Record<string, any>
  const lcSolved = Number(lp.leetcode?.stats?.totalSolved ?? 0)
  const cfRating = Number(lp.codeforces?.stats?.rating ?? 0)
  const ccRating = Number(lp.codechef?.stats?.currentRating ?? 0)
  const ghContribs = Number(lp.github?.stats?.totalContributions ?? 0)
  const hrBadges = Number(lp.hackerrank?.stats?.badges?.length ?? 0)
  const gfgSolved = Number(lp.geeksforgeeks?.stats?.problemsSolved ?? 0)
  const acSolved = Number(lp.atcoder?.stats?.problemsSolved ?? 0)
  const streak = Number(lp.leetcode?.stats?.streak ?? 0)
  const platformCount = Object.values(lp).filter((v: any) => v && typeof v === "object" && v.username).length

  const out: LiveAchievement[] = []
  if (lcSolved >= 500) out.push({ id: "lc-500", title: "LeetCode 500+ Solved", desc: `${lcSolved} problems solved`, icon: Trophy, tone: "emerald" })
  else if (lcSolved >= 200) out.push({ id: "lc-200", title: "LeetCode 200+ Solved", desc: `${lcSolved} problems solved`, icon: Trophy, tone: "violet" })
  else if (lcSolved >= 100) out.push({ id: "lc-100", title: "LeetCode 100+ Solved", desc: `${lcSolved} problems solved`, icon: Code2, tone: "violet" })
  else if (lcSolved >= 50) out.push({ id: "lc-50", title: "LeetCode 50+ Solved", desc: `${lcSolved} problems solved`, icon: Code2, tone: "violet" })

  if (cfRating >= 1600) out.push({ id: "cf-exp", title: "Codeforces Expert+", desc: `Current rating ${cfRating}`, icon: Trophy, tone: "violet" })
  else if (cfRating >= 1200) out.push({ id: "cf-pup", title: "Codeforces Pupil+", desc: `Current rating ${cfRating}`, icon: Award, tone: "emerald" })

  if (ccRating >= 1800) out.push({ id: "cc-4", title: "CodeChef 4★+", desc: `Current rating ${ccRating}`, icon: Star, tone: "emerald" })
  else if (ccRating >= 1400) out.push({ id: "cc-2", title: "CodeChef 2★+", desc: `Current rating ${ccRating}`, icon: Star, tone: "violet" })
  else if (ccRating > 0) out.push({ id: "cc-1", title: "CodeChef Rated", desc: `Current rating ${ccRating}`, icon: Star, tone: "violet" })

  if (ghContribs >= 500) out.push({ id: "gh-500", title: "GitHub 500+ Contributions", desc: `${ghContribs} in the last year`, icon: GitBranch, tone: "emerald" })
  else if (ghContribs >= 100) out.push({ id: "gh-100", title: "GitHub Active Contributor", desc: `${ghContribs} in the last year`, icon: GitBranch, tone: "emerald" })

  if (hrBadges >= 5) out.push({ id: "hr-5", title: "HackerRank Badge Collector", desc: `${hrBadges} badges earned`, icon: Award, tone: "emerald" })
  else if (hrBadges >= 1) out.push({ id: "hr-1", title: "HackerRank Certified", desc: `${hrBadges} badge${hrBadges === 1 ? "" : "s"} earned`, icon: Award, tone: "violet" })

  if (gfgSolved >= 100) out.push({ id: "gfg-100", title: "GeeksforGeeks 100+ Solved", desc: `${gfgSolved} problems solved`, icon: Code2, tone: "emerald" })
  if (acSolved >= 50) out.push({ id: "ac-50", title: "AtCoder 50+ Solved", desc: `${acSolved} problems solved`, icon: Code2, tone: "violet" })
  if (streak >= 7) out.push({ id: "streak", title: `LeetCode ${streak}-Day Streak`, desc: "Consecutive active days", icon: Flame, tone: "emerald" })
  if (platformCount >= 5) out.push({ id: "mp-5", title: "Multi-Platform Coder", desc: `${platformCount} coding platforms connected`, icon: Globe, tone: "violet" })
  else if (platformCount >= 3) out.push({ id: "mp-3", title: "Cross-Platform Coder", desc: `${platformCount} coding platforms connected`, icon: Globe, tone: "violet" })

  return out
}

function ProfileView({
  user,
  onEdit,
  onSync,
  syncing,
}: {
  user: any
  onEdit: () => void
  onSync: () => void
  syncing: boolean
}) {
  const [ranking, setRanking] = useState<{
    globalRank: number | null
    collegeRank: number | null
    totalGlobal: number
    totalCollege: number
  }>({ globalRank: null, collegeRank: null, totalGlobal: 0, totalCollege: 0 })
  const [dailyActivity, setDailyActivity] = useState<Record<string, number>>({})
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetch("/api/student/ranking")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setRanking({
          globalRank: typeof d.globalRank === "number" ? d.globalRank : null,
          collegeRank: typeof d.collegeRank === "number" ? d.collegeRank : null,
          totalGlobal: Number(d.totalGlobal ?? 0),
          totalCollege: Number(d.totalCollege ?? d.totalColleges ?? 0),
        })
      })
      .catch(() => {})

    fetch("/api/student/first-year-progress")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.dailyActivity) setDailyActivity(d.dailyActivity)
      })
      .catch(() => {})
  }, [])

  const metrics = useMemo(() => extractDashboardMetrics(user), [user])
  const scoreBreakdown = useMemo(() => getCodeHiringScoreBreakdown(user), [user])
  const achievements = useMemo(() => computeAchievements(user), [user])
  const yearLabel = useMemo(() => getAcademicYearLabel(user), [user])
  const lastSyncLabel = formatDateTime(metrics.lastSyncedAt)
  const streak = Number(user?.linkedPlatforms?.leetcode?.stats?.streak ?? 0)
  const skills: string[] = Array.isArray(user?.skills) ? user.skills.filter(Boolean) : []

  const socialLinks = useMemo(
    () => {
      const items: Array<{ label: string; Icon: React.ComponentType<{ className?: string }>; url: string | null }> = [
        { label: "GitHub", Icon: Github, url: user?.githubUrl ? buildSafeHref(user.githubUrl, "https://github.com/") : null },
        { label: "LinkedIn", Icon: Linkedin, url: user?.linkedinUrl ? buildSafeHref(user.linkedinUrl, "https://linkedin.com/in/") : null },
        { label: "Email", Icon: Mail, url: user?.email ? `mailto:${user.email}` : null },
        { label: "Portfolio", Icon: Globe, url: user?.portfolioUrl ? buildSafeHref(user.portfolioUrl) : null },
        { label: "Twitter", Icon: Twitter, url: user?.twitterUrl ? buildSafeHref(user.twitterUrl) : null },
      ]
      return items.filter(
        (item): item is { label: string; Icon: React.ComponentType<{ className?: string }>; url: string } =>
          typeof item.url === "string" && item.url.length > 0,
      )
    },
    [user?.githubUrl, user?.linkedinUrl, user?.email, user?.portfolioUrl, user?.twitterUrl],
  )

  const handleCopyProfileLink = async () => {
    const shareUrl = user?.username
      ? `${window.location.origin}/u/${user.username}`
      : window.location.href
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      toast.success("Profile link copied!")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Could not copy link.")
    }
  }

  const handleResetActivity = async () => {
    setResetting(true)
    try {
      const res = await fetch("/api/student/first-year-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset-activity" }),
      })
      if (!res.ok) throw new Error("failed")
      setDailyActivity({})
      setConfirmReset(false)
      toast.success("Internal activity cleared.")
    } catch {
      toast.error("Could not reset activity right now.")
    } finally {
      setResetting(false)
    }
  }

  const hasResume = Boolean(user?.resumeFile || user?.resumeUrl)

  return (
    <div className="max-w-screen-2xl mx-auto px-4 md:px-6 py-6 space-y-5 pb-10">
      {/* ══ HERO IDENTITY CARD ══════════════════════════════════════ */}
      <section className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Avatar + identity */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0 flex-1">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-[#ffffff] dark:text-zinc-950 flex items-center justify-center text-2xl font-extrabold shadow-xs">
                {getInitials(user?.name || "")}
              </div>
              <button
                type="button"
                onClick={onEdit}
                aria-label="Edit profile"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg bg-card border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-violet-500/45 hover:bg-violet-500/10 transition-all duration-200"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground truncate">
                  {user?.name || "Your Name"}
                </h1>
                <StatusBadge
                  status={user?.isOpenToWork ? "Open to Work" : "Closed"}
                  className={
                    user?.isOpenToWork
                      ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                      : ""
                  }
                />
              </div>

              <p className="text-sm text-muted-foreground">
                {[user?.degree, user?.branch, yearLabel].filter(Boolean).join(" · ") || "Add degree, branch, and graduation year"}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {(user?.collegeName || user?.collegeCode) && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <GraduationCap className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                    {user.collegeName || user.collegeCode}
                  </span>
                )}
                {user?.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {user.location}
                  </span>
                )}
                {lastSyncLabel && (
                  <span className="inline-flex items-center gap-1">
                    <Activity className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Synced {lastSyncLabel}
                  </span>
                )}
              </div>

              {user?.bio && (
                <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl line-clamp-2 pt-0.5">
                  {user.bio}
                </p>
              )}

              {/* Actions + single clean social links row */}
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={onEdit}
                  className="gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Profile
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={onSync}
                  disabled={syncing || metrics.platformCount === 0}
                  className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/25 disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
                  {syncing ? "Syncing..." : "Sync Stats"}
                </Button>
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground transition-all duration-200 hover:-translate-y-0.5"
                >
                  <Link href="/student/resume">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    {hasResume ? "Manage Resume" : "Upload Resume"}
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopyProfileLink}
                  className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground transition-all duration-200 hover:-translate-y-0.5"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copied ? "Copied" : "Copy Link"}
                </Button>

                {socialLinks.length > 0 && (
                  <div className="flex items-center gap-1.5 pl-1 sm:ml-2 sm:pl-3 sm:border-l sm:border-border">
                    {socialLinks.map(({ label, Icon, url }) => (
                      <a
                        key={label}
                        href={url}
                        target={url.startsWith("mailto:") ? undefined : "_blank"}
                        rel={url.startsWith("mailto:") ? undefined : "noopener noreferrer"}
                        aria-label={label}
                        title={label}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-muted/20 text-muted-foreground hover:text-foreground hover:border-violet-500/45 hover:bg-violet-500/10 transition-all duration-200"
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Shared Readiness Ring + Profile Complete Bar */}
          <div className="flex items-center gap-4 rounded-xl border border-border/80 bg-muted/20 p-4 shrink-0 transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.06]">
            <ReadinessRing score={scoreBreakdown.total} />
            <div className="space-y-2 min-w-[140px]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Readiness Score
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Shared 1,000-pt formula
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-muted-foreground">Checklist</span>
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
        </div>
      </section>

      {/* ══ 5-TILE REAL STATS STRIP ═════════════════════════════════ */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          {
            label: "Problems Solved",
            val: metrics.totalProblems.toLocaleString("en-US"),
            sub: metrics.platformCount > 0 ? `across ${metrics.platformCount} platform${metrics.platformCount === 1 ? "" : "s"}` : "no platforms",
            icon: Code2,
            border: "border-t-[4px] border-t-violet-500",
            iconBg: "bg-violet-500/10",
            iconText: "text-violet-600 dark:text-violet-400",
            hover: "hover:bg-violet-500/[0.06]",
          },
          {
            label: "Peak Rating",
            val: metrics.highestRating !== null ? metrics.highestRating.toLocaleString("en-US") : "—",
            sub: metrics.highestRatingPlatform ?? "no rated platform",
            icon: Trophy,
            border: "border-t-[4px] border-t-amber-500",
            iconBg: "bg-amber-500/10",
            iconText: "text-amber-600 dark:text-amber-400",
            hover: "hover:bg-amber-500/[0.06]",
          },
          {
            label: "GitHub",
            val: metrics.githubContributions !== null ? metrics.githubContributions.toLocaleString("en-US") : "—",
            sub: metrics.githubContributions !== null ? "in the last year" : metrics.hasGithub ? "synced" : "not linked",
            icon: GitBranch,
            border: "border-t-[4px] border-t-emerald-500",
            iconBg: "bg-emerald-500/10",
            iconText: "text-emerald-600 dark:text-emerald-400",
            hover: "hover:bg-emerald-500/[0.06]",
          },
          {
            label: "Global Rank",
            val: ranking.globalRank !== null ? `#${ranking.globalRank.toLocaleString("en-US")}` : "—",
            sub: ranking.collegeRank !== null
              ? `College #${ranking.collegeRank}`
              : ranking.globalRank !== null
                ? `of ${ranking.totalGlobal.toLocaleString("en-US")}`
                : "not ranked yet",
            icon: Globe,
            border: "border-t-[4px] border-t-rose-500",
            iconBg: "bg-rose-500/10",
            iconText: "text-rose-600 dark:text-rose-400",
            hover: "hover:bg-rose-500/[0.06]",
          },
          {
            label: "Platforms",
            val: String(metrics.platformCount),
            sub: metrics.platformCount > 0 ? "connected" : "none linked",
            icon: Activity,
            border: "border-t-[4px] border-t-teal-600",
            iconBg: "bg-teal-500/10",
            iconText: "text-teal-600 dark:text-teal-400",
            hover: "hover:bg-teal-500/[0.06]",
          },
        ].map((tile) => {
          const Icon = tile.icon
          return (
            <div
              key={tile.label}
              className={`rounded-2xl border border-border ${tile.border} bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${tile.hover}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">{tile.label}</span>
                <div className={`rounded-lg p-1.5 shrink-0 ${tile.iconBg}`}>
                  <Icon className={`h-4 w-4 ${tile.iconText}`} aria-hidden="true" />
                </div>
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-foreground mt-3 leading-none">
                {tile.val}
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 truncate">{tile.sub}</p>
            </div>
          )
        })}
      </div>

      {/* ══ ZONE 1: CODING ACTIVITY + ABOUT & SKILLS ════════════════ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-foreground">Coding Activity</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real 365-day contribution heatmap across your connected platforms.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium border border-border rounded-lg px-2.5 py-1 text-muted-foreground">
                365 Days
              </span>
              {confirmReset ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetActivity}
                    disabled={resetting}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-destructive text-[#ffffff] hover:opacity-90 disabled:opacity-60"
                  >
                    {resetting ? "Clearing..." : "Confirm"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    disabled={resetting}
                    className="text-xs font-medium px-2 py-1 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground border border-border hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg px-2.5 py-1 transition-colors"
                  title="Clear internal CodeHiring activity data"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <ActivityHeatmap
              linkedPlatforms={user?.linkedPlatforms ?? {}}
              streak={streak}
              dailyActivity={dailyActivity}
            />
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-foreground">About & Skills</h2>
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit about and skills"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              { icon: Mail, label: "Email", value: user?.email },
              { icon: Phone, label: "Phone", value: user?.phone },
              { icon: GraduationCap, label: "College", value: user?.collegeName || user?.collegeCode },
              { icon: MapPin, label: "Location", value: user?.location },
              {
                icon: CheckCircle2,
                label: "Availability",
                value: user?.isOpenToWork ? "Open to Work" : "Not actively searching",
              },
            ].map(({ icon: Icon, label, value }) => (
              <div
                key={label}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5 transition-all duration-200 hover:border-violet-500/40 hover:bg-violet-500/[0.06]"
              >
                <span className="inline-flex items-center gap-2 text-muted-foreground shrink-0">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </span>
                <span className="font-medium text-foreground truncate text-right">
                  {value || "Not added"}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-border/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Skills ({skills.length})
              </p>
              <button
                type="button"
                onClick={onEdit}
                className="text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline"
              >
                {skills.length > 0 ? "Edit" : "+ Add skills"}
              </button>
            </div>
            {skills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-lg border border-border bg-muted/30 px-2.5 py-1 text-xs font-medium text-foreground transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/10"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Add languages, frameworks, and CS topics to improve recruiter discovery.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* ══ ZONE 2: PLATFORMS + ACHIEVEMENTS + RESUME ═══════════════ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* All Connected Platforms (dynamic, no 5-item cap) */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-emerald-500/45 hover:bg-emerald-500/[0.02] hover:shadow-md flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-foreground">
              Connected platforms ({metrics.platformCount})
            </h2>
            <Link
              href="/student/platforms"
              className="text-xs font-semibold text-foreground hover:text-violet-700 dark:hover:text-violet-300 inline-flex items-center gap-1"
            >
              Manage <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {metrics.platforms.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
              <Code2 className="h-5 w-5 text-violet-600 dark:text-violet-400 mb-2" aria-hidden="true" />
              <p className="text-xs text-muted-foreground mb-2">No platforms connected yet.</p>
              <Link href="/student/dashboard" className="text-xs font-semibold text-violet-700 dark:text-violet-300 hover:underline">
                Connect on Dashboard →
              </Link>
            </div>
          ) : (
            <ul className="space-y-2.5 flex-1">
              {metrics.platforms.map((platform) => (
                <li
                  key={platform.id}
                  className={`rounded-xl border border-border/80 ${PLATFORM_LEFT_ACCENT[platform.id] ?? "border-t-[4px] border-t-violet-500"} bg-muted/20 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:bg-muted/40 hover:shadow-xs`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlatformLogo platformId={platform.id} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{platform.name}</p>
                        <p className="text-xs text-muted-foreground truncate">@{platform.username}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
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
                    </div>
                  </div>
                  {platform.metrics.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-border/60 flex flex-wrap gap-x-3 gap-y-1 text-xs">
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

        {/* Live Earned Achievements (no fake badges, clean icons) */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-foreground">
              Achievements ({achievements.length})
            </h2>
          </div>

          {achievements.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
              <Award className="h-5 w-5 text-violet-600 dark:text-violet-400 mb-2" aria-hidden="true" />
              <p className="text-xs text-muted-foreground">
                Real milestones unlock automatically from your synced platform stats.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 flex-1">
              {achievements.map((item, idx) => {
                const Icon = item.icon
                const accent = ACHIEVEMENT_ACCENTS[idx % ACHIEVEMENT_ACCENTS.length]
                return (
                  <li
                    key={item.id}
                    className={`flex items-center gap-3 rounded-xl border border-border/80 ${accent.border} bg-muted/20 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs ${accent.hover}`}
                  >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accent.bg}`}>
                      <Icon className={`h-4 w-4 ${accent.text}`} aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-foreground truncate">{item.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{item.desc}</p>
                    </div>
                    {item.earnedAt && (
                      <span className="text-xs text-muted-foreground shrink-0">{item.earnedAt}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* Resume & Smart Resume */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h2 className="text-base font-bold text-foreground">Resume & Tools</h2>
          </div>

          <div
            className={`rounded-xl border border-t-[4px] p-4 space-y-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs ${
              hasResume
                ? "border-emerald-500/30 border-t-emerald-500 bg-emerald-500/[0.05] hover:border-emerald-500/50"
                : "border-border border-t-amber-500 bg-muted/20 hover:bg-amber-500/[0.06]"
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  hasResume ? "bg-emerald-500/10" : "bg-violet-500/10"
                }`}
              >
                <FileText
                  className={`h-5 w-5 ${hasResume ? "text-emerald-600 dark:text-emerald-400" : "text-violet-600 dark:text-violet-400"}`}
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground truncate">
                  {user?.resumeFile?.fileName || (user?.resumeUrl ? "Resume Link" : "No resume uploaded")}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  {user?.resumeFile?.sizeBytes
                    ? `${(user.resumeFile.sizeBytes / 1024).toFixed(0)} KB stored`
                    : user?.resumeUrl
                      ? user.resumeUrl.replace(/^https?:\/\//i, "")
                      : "Upload PDF, DOCX, or link your resume."}
                </p>
              </div>
            </div>
            <Button
              asChild
              size="sm"
              className="w-full gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 border-0 transition-all duration-200 hover:-translate-y-0.5"
            >
              <Link href="/student/resume">
                {hasResume ? <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                {hasResume ? "Update Resume" : "Upload Resume"}
              </Link>
            </Button>
          </div>

          <div className="rounded-xl border border-border border-t-[4px] border-t-violet-500 bg-muted/20 p-4 space-y-3 transition-all duration-200 hover:-translate-y-0.5 hover:bg-violet-500/[0.06] hover:shadow-xs">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10">
                <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">Smart Resume</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {hasResume
                    ? "Run AI feedback and keyword checks on your uploaded resume."
                    : "Upload a resume first to unlock AI feedback."}
                </p>
              </div>
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="w-full gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground transition-all duration-200 hover:-translate-y-0.5"
            >
              <Link href="/student/resume">
                Open Resume Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      </div>

      {/* ══ SHARED 5-PART SCORE BREAKDOWN & CHECKLIST ═══════════════ */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/45 hover:bg-violet-500/[0.02] hover:shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-foreground">Score Breakdown & Checklist</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Calculated with the exact same 1,000-point formula as your Dashboard.
            </p>
          </div>
          <span className="text-sm font-extrabold tabular-nums text-foreground">
            {scoreBreakdown.total} <span className="text-xs font-normal text-muted-foreground">/ 1000 pts</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {scoreBreakdown.parts.map((part) => {
            const pct = part.maxPoints > 0 ? Math.round((part.points / part.maxPoints) * 100) : 0
            const accent = SCORE_ACCENTS[part.key] ?? SCORE_ACCENTS.problems
            return (
              <div
                key={part.key}
                className={`rounded-xl border border-border/80 ${accent.border} bg-muted/20 p-3.5 space-y-2 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xs ${accent.hover}`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground truncate">{part.label}</span>
                  <span className="font-bold tabular-nums text-foreground shrink-0">
                    {part.points}/{part.maxPoints}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full ${accent.bar} transition-all duration-300`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {part.currentValue.toLocaleString("en-US")} / {part.targetValue.toLocaleString("en-US")} {part.unit}
                </p>
              </div>
            )
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-border/70">
          {scoreBreakdown.checklist.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={onEdit}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all duration-200 hover:-translate-y-0.5 ${
                item.done
                  ? "border-emerald-500/30 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300"
                  : "border-border bg-muted/20 text-foreground hover:border-violet-500/45 hover:bg-violet-500/[0.08]"
              }`}
            >
              {item.done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <span className="truncate flex-1 font-medium">{item.label}</span>
              <span className="tabular-nums font-semibold shrink-0">+{item.points}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

export function ProfileClient({ initialUser }: { initialUser: any }) {
  const router = useRouter()
  const isGuestMode = !MONGO_ID_RE.test(String(initialUser?._id ?? ""))
  const [saving, setSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<any>(initialUser)
  const [saved, setSaved] = useState<any>(initialUser)

  // Hydrate guest profile edits + connected platforms from localStorage so Profile matches Dashboard
  useEffect(() => {
    if (!isGuestMode) return
    try {
      const rawProfile = window.localStorage.getItem(GUEST_PROFILE_KEY)
      const guestProfile = rawProfile ? JSON.parse(rawProfile) : null
      const rawPlatforms = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
      const guestPlatforms = rawPlatforms ? JSON.parse(rawPlatforms) : null

      if ((guestProfile && typeof guestProfile === "object") || (guestPlatforms && typeof guestPlatforms === "object")) {
        const merge = (prev: any) => ({
          ...prev,
          ...(guestProfile && typeof guestProfile === "object" ? guestProfile : {}),
          linkedPlatforms: {
            ...(prev?.linkedPlatforms || {}),
            ...(guestPlatforms && typeof guestPlatforms === "object" ? guestPlatforms : {}),
          },
        })
        setSaved(merge)
        setForm(merge)
      }
    } catch {
      // Ignore malformed storage
    }
  }, [isGuestMode])

  const handleSync = async () => {
    const entries = Object.entries(saved?.linkedPlatforms || {}).filter(
      ([, data]) => data && typeof data === "object" && (data as any).username,
    )
    if (entries.length === 0) return

    setSyncing(true)
    try {
      if (isGuestMode) {
        const updated: Record<string, any> = { ...(saved?.linkedPlatforms || {}) }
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
        setSaved((prev: any) => ({ ...prev, linkedPlatforms: updated }))
        setForm((prev: any) => ({ ...prev, linkedPlatforms: updated }))
        if (okCount > 0) {
          toast.success(`Synced ${okCount}/${entries.length} platform${entries.length === 1 ? "" : "s"}.`)
        } else {
          toast.error("Could not refresh platform stats right now.")
        }
      } else {
        const res = await fetch("/api/platforms/sync", { method: "POST" })
        if (!res.ok) throw new Error("failed")
        const freshRes = await fetch("/api/student/profile", { cache: "no-store" })
        const fresh = await freshRes.json().catch(() => null)
        if (fresh?.user) {
          setSaved(fresh.user)
          setForm(fresh.user)
        }
        toast.success("Platform stats synced!")
        router.refresh()
      }
    } catch {
      toast.error("Could not sync platform stats right now.")
    } finally {
      setSyncing(false)
    }
  }

  const handleSave = async () => {
    if (!form) return
    setSaving(true)
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        if (data.guestMode) {
          const updates = data.updates ?? {}
          try {
            const rawPrev = window.localStorage.getItem(GUEST_PROFILE_KEY)
            const prev = rawPrev ? JSON.parse(rawPrev) : {}
            window.localStorage.setItem(
              GUEST_PROFILE_KEY,
              JSON.stringify({ ...(prev && typeof prev === "object" ? prev : {}), ...updates }),
            )
          } catch {
            // Ignore storage errors
          }
          setSaved((prev: any) => ({ ...prev, ...updates }))
          setForm((prev: any) => ({ ...prev, ...updates }))
          setEditing(false)
          toast.success("Profile saved!")
        } else {
          const updated = await fetch("/api/student/profile", { cache: "no-store" })
          const updatedData = await updated.json()
          if (updatedData.user) {
            setSaved(updatedData.user)
            setForm(updatedData.user)
          } else {
            setSaved(form)
          }
          setEditing(false)
          toast.success("Profile saved!")
          router.refresh()
        }
      } else {
        toast.error(data.error || "Save failed")
      }
    } catch {
      toast.error("Network error")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {editing && (
        <div className="sticky top-14 z-30 flex items-center justify-between px-4 md:px-6 py-3 bg-card/95 backdrop-blur-xl border-b border-border shadow-xs">
          <div className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            <span className="text-sm font-semibold text-foreground">Editing Profile</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setForm(saved)
                setEditing(false)
              }}
              className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving}
              className="gap-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 border-0"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {editing ? (
        <div className="max-w-5xl mx-auto px-4 py-6">
          <ProfileForm user={form} onChange={setForm} />
        </div>
      ) : (
        <ProfileView user={saved} onEdit={() => setEditing(true)} onSync={handleSync} syncing={syncing} />
      )}
    </div>
  )
}
