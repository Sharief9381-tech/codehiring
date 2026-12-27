/**
 * Shared canonical ATS helpers for the CodeHiring Recruiter Portal.
 */

export const ATS_STAGES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Assessment",
  "Technical Interview",
  "HR Interview",
  "Offer Issued",
  "Offer Accepted",
  "Hired",
  "Rejected",
  "Withdrawn",
] as const

export type AtsStage = (typeof ATS_STAGES)[number]

export const ATS_STAGE_BAR_COLORS: Record<string, string> = {
  Applied: "#64748B",
  "Under Review": "#6D28D9",
  Screening: "#6D28D9",
  Shortlisted: "#7C3AED",
  Assessment: "#2563EB",
  "Technical Interview": "#0284C7",
  "HR Interview": "#D97706",
  "Offer Issued": "#CA8A04",
  "Offer Sent": "#CA8A04",
  "Offer Accepted": "#059669",
  Accepted: "#059669",
  Hired: "#047857",
  Rejected: "#DC2626",
  Withdrawn: "#94A3B8",
}

export const ATS_TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--foreground)",
  boxShadow: "0 8px 20px -4px rgba(15, 23, 42, 0.16)",
}

export function normalizeAtsStage(raw: unknown): AtsStage {
  const s = String(raw ?? "").trim().toLowerCase()
  if (s === "applied" || s === "new") return "Applied"
  if (s === "screening" || s === "under review" || s === "reviewing") return "Under Review"
  if (s === "shortlisted") return "Shortlisted"
  if (s === "assessment" || s === "assessments") return "Assessment"
  if (s === "technical interview" || s === "tech interview") return "Technical Interview"
  if (s === "hr interview") return "HR Interview"
  if (s === "offer sent" || s === "offer issued" || s === "offered") return "Offer Issued"
  if (s === "offer accepted" || s === "accepted") return "Offer Accepted"
  if (s === "hired") return "Hired"
  if (s === "rejected") return "Rejected"
  if (s === "withdrawn") return "Withdrawn"
  return "Applied"
}

export function formatRecruiterDate(value: string | Date | null | undefined): string {
  if (!value) return "Not set"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "Not set"
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function formatRateOrNA(numerator: number, denominator: number): string {
  if (!Number.isFinite(denominator) || denominator <= 0) return "N/A"
  return `${Math.round((numerator / denominator) * 100)}%`
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? "")
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`
  return `"${str.replace(/"/g, '""')}"`
}

export function downloadRecruiterCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
): void {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ]
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

// ---------------------------------------------------------------------------
// Data Availability System (Missing Data vs Genuine Zero)
// ---------------------------------------------------------------------------

export type DataAvailabilityState =
  | "value"
  | "not_connected"
  | "not_available"
  | "sync_pending"
  | "sync_failed"
  | "stale"

export const AVAILABILITY_META: Record<
  Exclude<DataAvailabilityState, "value">,
  { label: string; description: string; className: string }
> = {
  not_connected: {
    label: "Not Connected",
    description: "The candidate has not linked this coding platform to CodeHiring.",
    className: "border-border bg-muted/40 text-muted-foreground",
  },
  not_available: {
    label: "Not Available",
    description: "The platform is connected, but this metric was not returned by the source.",
    className: "border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300",
  },
  sync_pending: {
    label: "Sync Pending",
    description: "The platform is connected and initial synchronization is awaiting completion.",
    className: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  },
  sync_failed: {
    label: "Sync Failed",
    description: "The most recent synchronization attempt did not succeed.",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
  },
  stale: {
    label: "Stale Data",
    description: "Previously synchronized data exists but is older than 14 days.",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
}

const STALE_THRESHOLD_MS = 14 * 24 * 60 * 60 * 1000

export function getPlatformAvailability(
  entry: Record<string, any> | null | undefined,
): DataAvailabilityState {
  if (!entry || entry.isActive === false) return "not_connected"
  if (entry.syncError || entry.error || entry.syncStatus === "failed") return "sync_failed"
  if (entry.syncStatus === "pending" || (!entry.stats && !entry.lastSync)) return "sync_pending"
  if (!entry.stats || Object.keys(entry.stats).length === 0) return "not_available"
  if (entry.lastSync) {
    const syncMs = new Date(entry.lastSync).getTime()
    if (!Number.isNaN(syncMs) && Date.now() - syncMs > STALE_THRESHOLD_MS) {
      return "stale"
    }
  }
  return "value"
}

export function formatSyncTimestamp(value: string | Date | null | undefined): string {
  if (!value) return "Never synced"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "Never synced"
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function getNumericOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null
  const num = Number(val)
  return Number.isFinite(num) ? num : null
}

// ---------------------------------------------------------------------------
// Platform-Specific Ratings (Never combine incompatible scales)
// ---------------------------------------------------------------------------

export interface PlatformRatingSnapshot {
  id: string
  name: string
  username: string | null
  availability: DataAvailabilityState
  lastSync: string | null
  isStale: boolean
  currentRating: number | null
  peakRating: number | null
  ratingLabel: string
  rankOrStars: string | null
  contestsAttended: number | null
  problemsSolved: number | null
  extraMetrics: Array<{ label: string; value: string | number | null; state: DataAvailabilityState }>
}

export const PLATFORM_DISPLAY_NAMES: Record<string, string> = {
  leetcode: "LeetCode",
  codechef: "CodeChef",
  codeforces: "Codeforces",
  github: "GitHub",
  geeksforgeeks: "GeeksforGeeks",
  hackerrank: "HackerRank",
  hackerearth: "HackerEarth",
  atcoder: "AtCoder",
}

export function extractPlatformSnapshot(
  platformId: string,
  entry: Record<string, any> | null | undefined,
): PlatformRatingSnapshot {
  const id = platformId.toLowerCase()
  const name = PLATFORM_DISPLAY_NAMES[id] ?? platformId
  const availability = getPlatformAvailability(entry)
  const isStale = availability === "stale"
  const stats = (entry?.stats ?? {}) as Record<string, any>
  const username = entry?.username ? String(entry.username) : null
  const lastSync = entry?.lastSync ? String(entry.lastSync) : null

  const metric = (raw: unknown): { value: number | null; state: DataAvailabilityState } => {
    if (availability === "not_connected" || availability === "sync_failed" || availability === "sync_pending") {
      return { value: null, state: availability }
    }
    const n = getNumericOrNull(raw)
    if (n === null) return { value: null, state: "not_available" }
    return { value: n, state: isStale ? "stale" : "value" }
  }

  switch (id) {
    case "leetcode": {
      const solved = metric(stats.totalSolved ?? stats.problemsSolved)
      const easy = metric(stats.easySolved)
      const medium = metric(stats.mediumSolved)
      const hard = metric(stats.hardSolved)
      const rating = metric(stats.contestRating ?? stats.rating)
      const contests = metric(stats.contestsAttended ?? stats.contestCount ?? (Array.isArray(stats.contests) ? stats.contests.length : null))
      const rank = metric(stats.globalRanking ?? stats.ranking)
      const acc = metric(stats.acceptanceRate)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: rating.value,
        peakRating: null,
        ratingLabel: "Contest rating",
        rankOrStars: rank.value !== null ? `Global #${rank.value.toLocaleString("en-US")}` : null,
        contestsAttended: contests.value,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Problems solved", value: solved.value, state: solved.state },
          { label: "Easy / Med / Hard", value: easy.value !== null || medium.value !== null || hard.value !== null ? `${easy.value ?? "N/A"} / ${medium.value ?? "N/A"} / ${hard.value ?? "N/A"}` : null, state: easy.value !== null ? (isStale ? "stale" : "value") : (availability === "value" || availability === "stale" ? "not_available" : availability) },
          { label: "Contest rating", value: rating.value, state: rating.state },
          { label: "Contests attended", value: contests.value, state: contests.state },
          { label: "Acceptance rate", value: acc.value !== null ? `${acc.value}%` : null, state: acc.state },
          { label: "Global ranking", value: rank.value !== null ? `#${rank.value.toLocaleString("en-US")}` : null, state: rank.state },
        ],
      }
    }
    case "codechef": {
      const current = metric(stats.currentRating ?? stats.rating)
      const peak = metric(stats.highestRating ?? stats.maxRating)
      const starsRaw = stats.stars != null && stats.stars !== "" ? String(stats.stars) : null
      const contests = metric(stats.contestsParticipated ?? stats.contestCount ?? (Array.isArray(stats.contests) ? stats.contests.length : null))
      const solved = metric(stats.problemsSolved ?? stats.totalSolved)
      const rank = metric(stats.globalRank ?? stats.ranking)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: current.value,
        peakRating: peak.value,
        ratingLabel: "Current rating",
        rankOrStars: starsRaw ? (starsRaw.includes("★") ? starsRaw : `${starsRaw}★`) : null,
        contestsAttended: contests.value,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Current rating", value: current.value, state: current.state },
          { label: "Peak rating", value: peak.value, state: peak.state },
          { label: "Stars", value: starsRaw ? (starsRaw.includes("★") ? starsRaw : `${starsRaw}★`) : null, state: starsRaw ? (isStale ? "stale" : "value") : (availability === "value" || availability === "stale" ? "not_available" : availability) },
          { label: "Contests attended", value: contests.value, state: contests.state },
          { label: "Problems solved", value: solved.value, state: solved.state },
          { label: "Global ranking", value: rank.value !== null ? `#${rank.value.toLocaleString("en-US")}` : null, state: rank.state },
        ],
      }
    }
    case "codeforces": {
      const current = metric(stats.rating ?? stats.currentRating)
      const peak = metric(stats.maxRating ?? stats.highestRating)
      const rankStr = stats.rank ? String(stats.rank) : null
      const contests = metric(stats.contestsParticipated ?? (Array.isArray(stats.contests) ? stats.contests.length : null))
      const solved = metric(stats.problemsSolved ?? stats.totalSolved)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: current.value,
        peakRating: peak.value,
        ratingLabel: "Current rating",
        rankOrStars: rankStr,
        contestsAttended: contests.value,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Current rating", value: current.value, state: current.state },
          { label: "Peak rating", value: peak.value, state: peak.state },
          { label: "Rank", value: rankStr, state: rankStr ? (isStale ? "stale" : "value") : (availability === "value" || availability === "stale" ? "not_available" : availability) },
          { label: "Contests attended", value: contests.value, state: contests.state },
          { label: "Problems solved", value: solved.value, state: solved.state },
        ],
      }
    }
    case "github": {
      const contribs = metric(stats.totalContributions ?? stats.contributions)
      const repos = metric(stats.publicRepos ?? stats.repositories)
      const followers = metric(stats.followers)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: null,
        peakRating: null,
        ratingLabel: "Activity",
        rankOrStars: null,
        contestsAttended: null,
        problemsSolved: null,
        extraMetrics: [
          { label: "Contributions", value: contribs.value, state: contribs.state },
          { label: "Public repos", value: repos.value, state: repos.state },
          { label: "Followers", value: followers.value, state: followers.state },
        ],
      }
    }
    case "geeksforgeeks": {
      const solved = metric(stats.problemsSolved ?? stats.stats?.problemsSolved ?? stats.totalSolved)
      const score = metric(stats.codingScore ?? stats.score)
      const rank = metric(stats.instituteRank)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: null,
        peakRating: null,
        ratingLabel: "Coding score",
        rankOrStars: rank.value !== null ? `Institute #${rank.value}` : null,
        contestsAttended: null,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Problems solved", value: solved.value, state: solved.state },
          { label: "Coding score", value: score.value, state: score.state },
          { label: "Institute rank", value: rank.value !== null ? `#${rank.value}` : null, state: rank.state },
        ],
      }
    }
    case "hackerrank": {
      const score = metric(stats.totalScore ?? stats.points)
      const badges = metric(Array.isArray(stats.badges) ? stats.badges.length : stats.badgeCount)
      const certs = metric(Array.isArray(stats.certifications) ? stats.certifications.length : stats.certificateCount)
      const solved = metric(stats.problemsSolved ?? stats.totalSolved)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: null,
        peakRating: null,
        ratingLabel: "Total score",
        rankOrStars: badges.value !== null ? `${badges.value} badges` : null,
        contestsAttended: null,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Total score", value: score.value, state: score.state },
          { label: "Skill badges", value: badges.value, state: badges.state },
          { label: "Certificates", value: certs.value, state: certs.state },
          { label: "Problems solved", value: solved.value, state: solved.state },
        ],
      }
    }
    case "hackerearth": {
      const rating = metric(stats.rating)
      const solved = metric(stats.problemsSolved ?? stats.totalSolved)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: rating.value,
        peakRating: null,
        ratingLabel: "Rating",
        rankOrStars: null,
        contestsAttended: null,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Rating", value: rating.value, state: rating.state },
          { label: "Problems solved", value: solved.value, state: solved.state },
        ],
      }
    }
    case "atcoder": {
      const current = metric(stats.rating ?? stats.currentRating)
      const peak = metric(stats.highestRating ?? stats.maxRating)
      const solved = metric(stats.problemsSolved ?? stats.totalSolved)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: current.value,
        peakRating: peak.value,
        ratingLabel: "Current rating",
        rankOrStars: null,
        contestsAttended: null,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Current rating", value: current.value, state: current.state },
          { label: "Peak rating", value: peak.value, state: peak.state },
          { label: "Problems solved", value: solved.value, state: solved.state },
        ],
      }
    }
    default: {
      const solved = metric(stats.totalSolved ?? stats.problemsSolved ?? stats.solved)
      const rating = metric(stats.rating ?? stats.currentRating)
      return {
        id,
        name,
        username,
        availability,
        lastSync,
        isStale,
        currentRating: rating.value,
        peakRating: null,
        ratingLabel: "Rating",
        rankOrStars: null,
        contestsAttended: null,
        problemsSolved: solved.value,
        extraMetrics: [
          { label: "Problems solved", value: solved.value, state: solved.state },
          { label: "Rating", value: rating.value, state: rating.state },
        ],
      }
    }
  }
}

export function extractAllPlatformSnapshots(
  linkedPlatforms: Record<string, any> | null | undefined,
): Record<string, PlatformRatingSnapshot> {
  const lp = linkedPlatforms ?? {}
  const coreIds = ["leetcode", "codechef", "codeforces", "github", "geeksforgeeks", "hackerrank", "hackerearth", "atcoder"]
  const extraIds = Object.keys(lp).map((k) => k.toLowerCase()).filter((k) => !coreIds.includes(k))
  const out: Record<string, PlatformRatingSnapshot> = {}
  for (const id of [...coreIds, ...extraIds]) {
    const rawEntry = lp[id] ?? lp[Object.keys(lp).find((k) => k.toLowerCase() === id) ?? ""]
    out[id] = extractPlatformSnapshot(id, rawEntry)
  }
  return out
}

// ---------------------------------------------------------------------------
// Interview Rounds & Time Zones
// ---------------------------------------------------------------------------

export const INTERVIEW_ROUND_TYPES = [
  "Initial screening",
  "Technical assessment",
  "Technical interview",
  "HR interview",
  "Final interview",
] as const

export const INTERVIEW_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
] as const

// ---------------------------------------------------------------------------
// Canonical Hiring Drive Statuses
// ---------------------------------------------------------------------------

export const DRIVE_STATUS_OPTIONS = [
  { value: "draft", label: "Draft", className: "bg-muted text-muted-foreground border-border" },
  { value: "scheduled", label: "Scheduled", className: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20" },
  { value: "applications_open", label: "Applications Open", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20" },
  { value: "screening", label: "Screening", className: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-500/20" },
  { value: "assessment", label: "Assessment", className: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/20" },
  { value: "interviews", label: "Interviews", className: "bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20" },
  { value: "offer_processing", label: "Offer Processing", className: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20" },
  { value: "completed", label: "Completed", className: "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25" },
  { value: "cancelled", label: "Cancelled", className: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20" },
] as const

export type CanonicalDriveStatus = (typeof DRIVE_STATUS_OPTIONS)[number]["value"]

export function normalizeDriveStatus(raw: unknown): CanonicalDriveStatus {
  const s = String(raw ?? "").trim().toLowerCase()
  if (s === "draft" || s === "pending_review") return "draft"
  if (s === "scheduled" || s === "verified") return "scheduled"
  if (s === "applications_open" || s === "active") return "applications_open"
  if (s === "screening" || s === "evaluating" || s === "shortlisted") return "screening"
  if (s === "assessment") return "assessment"
  if (s === "interviews") return "interviews"
  if (s === "offer_processing" || s === "offers") return "offer_processing"
  if (s === "completed") return "completed"
  if (s === "cancelled") return "cancelled"
  return "draft"
}

export function getDriveStatusMeta(raw: unknown) {
  const norm = normalizeDriveStatus(raw)
  return DRIVE_STATUS_OPTIONS.find((o) => o.value === norm) ?? DRIVE_STATUS_OPTIONS[0]
}
