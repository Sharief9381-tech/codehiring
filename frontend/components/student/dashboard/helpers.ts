import type { StudentProfile } from "@/shared/types"
import type { CodeHiringScoreBreakdown } from "@/shared/score"
import { computeSolvedMetrics, type StudentDataState } from "@/shared/student-metrics"

export interface PlatformCardSummary {
  id: string
  name: string
  username: string
  profileUrl: string | null
  lastSync: string | null
  syncError: string | null
  synced: boolean
  metrics: Array<{ label: string; value: string }>
}

export interface DashboardMetrics {
  totalProblems: number
  totalReportedProblems: number | null
  estimatedOverlapLow: number | null
  estimatedOverlapHigh: number | null
  trackCompletions: number | null
  solvedState: StudentDataState
  solvedMethodologyNote: string
  easyProblems: number | null
  mediumProblems: number | null
  hardProblems: number | null
  highestRating: number | null
  highestRatingPlatform: string | null
  totalContests: number | null
  githubContributions: number | null
  githubState: StudentDataState
  hasGithub: boolean
  lastSyncedAt: string | null
  platforms: PlatformCardSummary[]
  platformCount: number
}

const PLATFORM_LABELS: Record<string, string> = {
  leetcode: "LeetCode",
  codechef: "CodeChef",
  codeforces: "Codeforces",
  hackerrank: "HackerRank",
  github: "GitHub",
  geeksforgeeks: "GeeksforGeeks",
  atcoder: "AtCoder",
  hackerearth: "HackerEarth",
}

export function formatPlatformName(id: string): string {
  return PLATFORM_LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1)
}

function cleanUsername(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ""
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes("/")) {
    try {
      const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
      const parts = url.pathname.split("/").filter(Boolean)
      const filtered = parts.filter((p) => !["u", "user", "users", "profile", "profile-page"].includes(p.toLowerCase()))
      const last = (filtered[filtered.length - 1] ?? parts[parts.length - 1] ?? "").replace(/^@/, "")
      return last || trimmed
    } catch {
      const parts = trimmed.split("?")[0].split("#")[0].split("/").filter(Boolean)
      return (parts[parts.length - 1] ?? trimmed).replace(/^@/, "")
    }
  }
  return trimmed.replace(/^@/, "")
}

function getProfileUrl(platformId: string, username: string): string | null {
  if (!username) return null
  if (/^https?:\/\//i.test(username.trim())) return username.trim()
  const handle = cleanUsername(username)
  switch (platformId) {
    case "leetcode":
      return `https://leetcode.com/u/${handle}/`
    case "codechef":
      return `https://www.codechef.com/users/${handle}`
    case "codeforces":
      return `https://codeforces.com/profile/${handle}`
    case "hackerrank":
      return `https://www.hackerrank.com/profile/${handle}`
    case "github":
      return `https://github.com/${handle}`
    case "geeksforgeeks":
      return `https://www.geeksforgeeks.org/user/${handle}/`
    case "atcoder":
      return `https://atcoder.jp/users/${handle}`
    case "hackerearth":
      return `https://www.hackerearth.com/@${handle}`
    default:
      return null
  }
}

export function formatShortDate(value: string | Date | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function formatDateTime(value: string | Date | null | undefined): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function extractDashboardMetrics(student: StudentProfile): DashboardMetrics {
  const linked = (student.linkedPlatforms || {}) as Record<string, any>
  const solvedAgg = computeSolvedMetrics(linked)
  let totalProblems = solvedAgg.totalReportedProblems ?? 0
  let easySum = 0
  let mediumSum = 0
  let hardSum = 0
  let hasDifficulty = false
  let highestRating = 0
  let highestRatingPlatform: string | null = null
  let contestSum = 0
  let hasContests = false
  let hasGithub = false
  let githubContributions: number | null = solvedAgg.githubContributions
  let latestSyncMs = 0
  let lastSyncedAt: string | null = null

  const platforms: PlatformCardSummary[] = []

  for (const [id, raw] of Object.entries(linked)) {
    if (!raw || typeof raw !== "object") continue
    const s = "stats" in raw ? raw.stats : null
    const rawUsername = typeof raw.username === "string" ? raw.username : ""
    const username = cleanUsername(rawUsername)
    const rawLastSync = raw.lastSync ? String(raw.lastSync) : null
    const syncError = typeof raw.error === "string" && raw.error ? raw.error : null

    if (rawLastSync) {
      const ms = new Date(rawLastSync).getTime()
      if (!Number.isNaN(ms) && ms > latestSyncMs) {
        latestSyncMs = ms
        lastSyncedAt = rawLastSync
      }
    }

    if (id === "github") {
      hasGithub = true
      if (s && typeof s.totalContributions === "number") {
        githubContributions = s.totalContributions
      }
    }

    const metrics: Array<{ label: string; value: string }> = []

    if (s) {
      const solved = Number(s.totalSolved ?? s.problemsSolved ?? 0)
      if (typeof s.easySolved === "number" || typeof s.mediumSolved === "number" || typeof s.hardSolved === "number") {
        hasDifficulty = true
        easySum += Number(s.easySolved ?? 0)
        mediumSum += Number(s.mediumSolved ?? 0)
        hardSum += Number(s.hardSolved ?? 0)
      }

      const maxHere = Math.max(
        Number(s.rating ?? 0),
        Number(s.currentRating ?? 0),
        Number(s.highestRating ?? 0),
        Number(s.contestRating ?? 0),
        Number(s.codingScore ?? 0),
      )
      if (maxHere > highestRating) {
        highestRating = maxHere
        highestRatingPlatform = formatPlatformName(id)
      }

      const contestsHere =
        Array.isArray(s.contests) && s.contests.length > 0
          ? s.contests.length
          : s.contestsParticipated ?? s.attendedContestsCount
      if (typeof contestsHere === "number") {
        hasContests = true
        contestSum += contestsHere
      }

      if (id === "leetcode") {
        metrics.push({ label: "Solved", value: String(s.totalSolved ?? 0) })
        metrics.push({ label: "Easy / Med / Hard", value: `${s.easySolved ?? 0} / ${s.mediumSolved ?? 0} / ${s.hardSolved ?? 0}` })
        if (s.contestRating) metrics.push({ label: "Contest Rating", value: Number(s.contestRating).toLocaleString("en-US") })
      } else if (id === "github") {
        if (typeof s.totalContributions === "number") metrics.push({ label: "Contributions", value: s.totalContributions.toLocaleString("en-US") })
        metrics.push({ label: "Public Repos", value: String(s.publicRepos ?? 0) })
      } else if (id === "codeforces") {
        if (s.rating) metrics.push({ label: "Rating", value: Number(s.rating).toLocaleString("en-US") })
        if (s.maxRating) metrics.push({ label: "Max Rating", value: Number(s.maxRating).toLocaleString("en-US") })
        if (solved > 0) metrics.push({ label: "Solved", value: String(solved) })
      } else if (id === "codechef") {
        if (s.currentRating) metrics.push({ label: "Rating", value: Number(s.currentRating).toLocaleString("en-US") })
        if (s.highestRating) metrics.push({ label: "Max Rating", value: Number(s.highestRating).toLocaleString("en-US") })
        if (s.stars) metrics.push({ label: "Stars", value: String(s.stars) })
        if (solved > 0) metrics.push({ label: "Solved", value: String(solved) })
      } else if (id === "atcoder") {
        if (s.rating) metrics.push({ label: "Rating", value: Number(s.rating).toLocaleString("en-US") })
        if (s.highestRating) metrics.push({ label: "Max Rating", value: Number(s.highestRating).toLocaleString("en-US") })
        if (solved > 0) metrics.push({ label: "Solved", value: solved.toLocaleString("en-US") })
        if (s.rank) metrics.push({ label: "Rank", value: String(s.rank) })
      } else if (id === "geeksforgeeks") {
        if (solved > 0) metrics.push({ label: "Solved", value: solved.toLocaleString("en-US") })
        if (s.codingScore) metrics.push({ label: "Coding Score", value: Number(s.codingScore).toLocaleString("en-US") })
        if (s.currentStreak) metrics.push({ label: "Streak", value: `${s.currentStreak}d` })
      } else if (id === "hackerrank") {
        metrics.push({ label: "Badges", value: String(s.badges?.length ?? 0) })
        metrics.push({ label: "Score", value: Number(s.totalScore ?? 0).toLocaleString("en-US") })
      } else {
        if (solved > 0) metrics.push({ label: "Solved", value: String(solved) })
        if (s.codingScore) metrics.push({ label: "Score", value: Number(s.codingScore).toLocaleString("en-US") })
        if (s.rating) metrics.push({ label: "Rating", value: Number(s.rating).toLocaleString("en-US") })
      }
    }

    platforms.push({
      id,
      name: formatPlatformName(id),
      username,
      profileUrl: getProfileUrl(id, rawUsername),
      lastSync: rawLastSync,
      syncError,
      synced: !!s,
      metrics,
    })
  }

  return {
    totalProblems,
    totalReportedProblems: solvedAgg.totalReportedProblems,
    estimatedOverlapLow: solvedAgg.estimatedOverlapLow,
    estimatedOverlapHigh: solvedAgg.estimatedOverlapHigh,
    trackCompletions: solvedAgg.trackCompletions,
    solvedState: solvedAgg.solvedState,
    solvedMethodologyNote: solvedAgg.methodologyNote,
    easyProblems: hasDifficulty ? easySum : null,
    mediumProblems: hasDifficulty ? mediumSum : null,
    hardProblems: hasDifficulty ? hardSum : null,
    highestRating: highestRating > 0 ? highestRating : null,
    highestRatingPlatform,
    totalContests: hasContests ? contestSum : null,
    githubContributions,
    githubState: solvedAgg.githubState,
    hasGithub,
    lastSyncedAt,
    platforms,
    platformCount: platforms.length,
  }
}

export interface NextStepAction {
  title: string
  description: string
  ctaLabel: string
  href?: string
  action?: "connect" | "sync"
}

export function computeNextStep(
  metrics: DashboardMetrics,
  breakdown: CodeHiringScoreBreakdown,
  weakTopic: string | null,
): NextStepAction {
  if (metrics.platformCount === 0) {
    return {
      title: "Connect your first coding platform",
      description: "Link LeetCode, Codeforces, GitHub, or another platform to pull real stats and calculate your readiness score.",
      ctaLabel: "Add platform",
      action: "connect",
    }
  }
  if (metrics.platforms.some((p) => !p.synced || !!p.syncError)) {
    return {
      title: "Sync connected platforms",
      description: "One or more linked platforms have not synced stats yet.",
      ctaLabel: "Sync stats",
      action: "sync",
    }
  }
  if (weakTopic) {
    return {
      title: `Practice ${weakTopic}`,
      description: `Your lowest recorded assessment section is ${weakTopic}. Focused practice will improve readiness.`,
      ctaLabel: "Open practice",
      href: `/student/practice?topic=${encodeURIComponent(weakTopic)}`,
    }
  }
  const missing = breakdown.checklist.find((item) => !item.done)
  if (missing) {
    return {
      title: missing.label,
      description: `Completing this adds +${missing.points} points to your CodeHiring Score.`,
      ctaLabel: "Update profile",
      href: missing.href,
    }
  }
  return {
    title: "Explore open campus drives and jobs",
    description: "Your profile checklist is complete. Apply to matching roles or keep solving problems.",
    ctaLabel: "Browse drives",
    href: "/student/drives",
  }
}

export function evaluateJobMatchVisibility(
  student: StudentProfile,
  metrics: DashboardMetrics,
  job: { skills?: string[]; minProblems?: number; minRating?: number; matchedSkills?: string[] },
): { showMatch: boolean; reason: string } {
  const hasSkills = (student.skills?.length ?? 0) > 0
  const hasStats = metrics.totalProblems > 0 || (metrics.highestRating ?? 0) > 0
  const jobHasCriteria = (job.skills?.length ?? 0) > 0 || (job.minProblems ?? 0) > 0 || (job.minRating ?? 0) > 0

  if (!hasSkills && !hasStats) {
    return { showMatch: false, reason: "Add skills or sync coding stats to calculate a match score." }
  }
  if (!jobHasCriteria) {
    return { showMatch: false, reason: "This role does not specify skill or coding thresholds yet." }
  }

  const parts: string[] = []
  if ((job.skills?.length ?? 0) > 0) {
    parts.push(`${job.matchedSkills?.length ?? 0}/${job.skills?.length ?? 0} required skills`)
  }
  if ((job.minProblems ?? 0) > 0) {
    parts.push(
      metrics.totalProblems >= (job.minProblems ?? 0)
        ? `meets ${job.minProblems}+ problems`
        : `${metrics.totalProblems}/${job.minProblems} problems`,
    )
  }
  if ((job.minRating ?? 0) > 0) {
    const rating = metrics.highestRating ?? 0
    parts.push(
      rating >= (job.minRating ?? 0)
        ? `meets ${job.minRating}+ rating`
        : `${rating}/${job.minRating} rating`,
    )
  }
  return { showMatch: true, reason: parts.join(" · ") || "Based on skills, problems, and rating." }
}

