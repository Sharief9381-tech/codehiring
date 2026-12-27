/**
 * Centralized Student Portal utilities:
 * 1. Timezone-safe opportunity expiry check (jobs & campus drives).
 * 2. Consistent solved-problem & activity aggregation (never mixes GitHub
 *    contributions or track completions with coding problems solved).
 * 3. Missing data vs genuine zero activity states.
 * 4. Topic strength/weakness classification with minimum sample threshold.
 */

// ---------------------------------------------------------------------------
// 1. Opportunity Expiry Helpers
// ---------------------------------------------------------------------------

/**
 * Parses an application deadline safely:
 * - Date-only strings ("YYYY-MM-DD") expire at 23:59:59.999 local/UTC end-of-day
 *   so students can apply throughout the entire deadline date.
 * - Full ISO timestamps compare directly against `now`.
 * - Missing or unparseable deadlines are treated as NOT expired (open).
 */
export function parseDeadlineEndMs(deadline: string | Date | null | undefined): number | null {
  if (!deadline) return null
  if (deadline instanceof Date) {
    const ms = deadline.getTime()
    return Number.isNaN(ms) ? null : ms
  }
  const raw = String(deadline).trim()
  if (!raw) return null

  // Date-only format YYYY-MM-DD -> end of that day UTC (consistent across server/client)
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number)
    if (!y || !m || !d) return null
    return Date.UTC(y, m - 1, d, 23, 59, 59, 999)
  }

  const parsed = new Date(raw).getTime()
  return Number.isNaN(parsed) ? null : parsed
}

export function isOpportunityExpired(
  deadline: string | Date | null | undefined,
  status?: string | null,
  nowMs: number = Date.now(),
): boolean {
  const s = String(status ?? "").trim().toLowerCase()
  if (["closed", "expired", "cancelled", "completed", "filled", "archived"].includes(s)) {
    return true
  }
  const endMs = parseDeadlineEndMs(deadline)
  if (endMs === null) return false
  return nowMs > endMs
}

// ---------------------------------------------------------------------------
// 2. Missing Data vs Genuine Zero Activity
// ---------------------------------------------------------------------------

export type StudentDataState =
  | "value"
  | "not_connected"
  | "not_synced"
  | "unavailable"
  | "sync_failed"
  | "insufficient_data"

export const STUDENT_DATA_STATE_LABELS: Record<Exclude<StudentDataState, "value">, string> = {
  not_connected: "Not Connected",
  not_synced: "Not Synced",
  unavailable: "Unavailable",
  sync_failed: "Sync Failed",
  insufficient_data: "Insufficient Data",
}

export const STUDENT_DATA_STATE_TOOLTIPS: Record<Exclude<StudentDataState, "value">, string> = {
  not_connected: "Connect this coding platform to display verified statistics.",
  not_synced: "This platform is connected but has not synced statistics yet.",
  unavailable: "This metric is not exposed by the connected platform.",
  sync_failed: "The latest sync failed. Try refreshing or checking the username.",
  insufficient_data: "More attempted problems are needed before classifying proficiency.",
}

export function getPlatformDataState(
  entry: Record<string, any> | null | undefined,
): StudentDataState {
  if (!entry || typeof entry !== "object" || (!entry.username && entry.isActive !== true)) {
    return "not_connected"
  }
  if (typeof entry.error === "string" && entry.error.trim().length > 0) {
    return "sync_failed"
  }
  if (!entry.stats || typeof entry.stats !== "object" || Object.keys(entry.stats).length === 0) {
    return "not_synced"
  }
  return "value"
}

// ---------------------------------------------------------------------------
// 3. Centralized Solved-Problem & Activity Aggregation
// ---------------------------------------------------------------------------

/** Platforms that report DSA / competitive programming solved problems. */
export const CODING_PROBLEM_PLATFORMS = new Set([
  "leetcode",
  "codechef",
  "codeforces",
  "geeksforgeeks",
  "atcoder",
  "hackerearth",
  "spoj",
  "kattis",
  "interviewbit",
  "cses",
  "codestudio",
])

/** Conservative overlap assumption factor when multiple coding judges are connected. */
export const MULTI_PLATFORM_OVERLAP_MIN_FACTOR = 0.85

export interface SolvedMetricsBreakdown {
  connectedCodingCount: number
  /** Sum of platform-reported DSA/CP problems solved (excludes GitHub & track completions). Null when none synced. */
  totalReportedProblems: number | null
  /** Conservative overlap-adjusted estimate when >= 2 coding platforms report problems. */
  estimatedOverlapLow: number | null
  estimatedOverlapHigh: number | null
  /** Number of coding platforms contributing solved counts. */
  problemPlatformCount: number
  /** Per-platform reported counts. */
  byPlatform: Array<{ id: string; count: number; isTrack: boolean }>
  /** Platform-specific track completions (e.g., HackerRank badge solved counts). */
  trackCompletions: number | null
  /** GitHub contributions (never counted as solved coding problems). */
  githubContributions: number | null
  githubState: StudentDataState
  /** Overall solved metric state. */
  solvedState: StudentDataState
  /** Plain-English explanation for tooltips. */
  methodologyNote: string
}

export function computeSolvedMetrics(
  linkedPlatforms: Record<string, any> | null | undefined,
): SolvedMetricsBreakdown {
  const lp = linkedPlatforms ?? {}
  let totalReported = 0
  let problemPlatformCount = 0
  let hasAnySolvedField = false
  let hasSyncFailed = false
  let hasNotSynced = false
  let connectedCodingCount = 0
  let trackCompletions = 0
  let hasTrack = false
  const byPlatform: Array<{ id: string; count: number; isTrack: boolean }> = []

  let githubContributions: number | null = null
  const ghState = getPlatformDataState(lp.github)
  if (ghState === "value") {
    const c = lp.github?.stats?.totalContributions
    if (typeof c === "number" && Number.isFinite(c) && c >= 0) {
      githubContributions = c
    }
  }

  for (const [rawId, entry] of Object.entries(lp)) {
    const id = rawId.toLowerCase()
    if (id === "github") continue
    const state = getPlatformDataState(entry)
    if (state === "not_connected") continue
    connectedCodingCount += 1
    if (state === "sync_failed") {
      hasSyncFailed = true
      continue
    }
    if (state === "not_synced") {
      hasNotSynced = true
      continue
    }

    const s = (entry?.stats ?? {}) as Record<string, any>

    // HackerRank reports track/badge completions rather than standalone judge unique solves
    if (id === "hackerrank") {
      const badges = Array.isArray(s.badges) ? s.badges : []
      const badgeSolved = badges.reduce(
        (sum: number, b: any) => sum + (Number.isFinite(Number(b?.solved)) ? Number(b.solved) : 0),
        0,
      )
      if (badges.length > 0 || badgeSolved > 0) {
        hasTrack = true
        trackCompletions += badgeSolved
        byPlatform.push({ id, count: badgeSolved, isTrack: true })
      }
      continue
    }

    if (!CODING_PROBLEM_PLATFORMS.has(id)) continue

    const rawSolved = s.totalSolved ?? s.problemsSolved
    if (typeof rawSolved === "number" && Number.isFinite(rawSolved) && rawSolved >= 0) {
      hasAnySolvedField = true
      totalReported += rawSolved
      if (rawSolved > 0) problemPlatformCount += 1
      byPlatform.push({ id, count: rawSolved, isTrack: false })
    }
  }

  let solvedState: StudentDataState = "not_connected"
  if (hasAnySolvedField) {
    solvedState = "value"
  } else if (connectedCodingCount > 0) {
    solvedState = hasSyncFailed ? "sync_failed" : hasNotSynced ? "not_synced" : "unavailable"
  }

  const estimatedOverlapLow =
    hasAnySolvedField && problemPlatformCount >= 2
      ? Math.round(totalReported * MULTI_PLATFORM_OVERLAP_MIN_FACTOR)
      : hasAnySolvedField
        ? totalReported
        : null
  const estimatedOverlapHigh = hasAnySolvedField ? totalReported : null

  const methodologyNote =
    problemPlatformCount >= 2
      ? "Sum of platform-reported DSA/CP problems. GitHub contributions and HackerRank track completions are tracked separately. Cross-platform deduplication is unavailable, so exact unique counts are estimated."
      : "Reported directly by your connected coding platform. GitHub contributions and track completions are counted separately."

  return {
    connectedCodingCount,
    totalReportedProblems: hasAnySolvedField ? totalReported : null,
    estimatedOverlapLow,
    estimatedOverlapHigh,
    problemPlatformCount,
    byPlatform,
    trackCompletions: hasTrack ? trackCompletions : null,
    githubContributions,
    githubState:
      ghState === "value" && githubContributions === null ? "unavailable" : ghState,
    solvedState,
    methodologyNote,
  }
}

// ---------------------------------------------------------------------------
// 4. Topic Strength / Weakness Classification
// ---------------------------------------------------------------------------

/** Minimum distinct attempted problems before classifying a topic as Strong or Needs Improvement. */
export const MIN_TOPIC_SAMPLE_SIZE = 3

export type TopicClassification = "strong" | "needs_improvement" | "on_track" | "insufficient_data"

export function classifyTopicProficiency(
  attempted: number | null | undefined,
  successRatePct: number | null | undefined,
): TopicClassification {
  if (
    typeof attempted !== "number" ||
    typeof successRatePct !== "number" ||
    !Number.isFinite(attempted) ||
    !Number.isFinite(successRatePct) ||
    attempted < MIN_TOPIC_SAMPLE_SIZE
  ) {
    return "insufficient_data"
  }
  // Never classify high success rate (including 100%) as a weakness!
  if (successRatePct >= 75) return "strong"
  if (successRatePct < 60) return "needs_improvement"
  return "on_track"
}
