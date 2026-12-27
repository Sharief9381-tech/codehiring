import type { CodeHiringScoreBreakdown } from "@/shared/score"
import { formatPlatformName } from "@/frontend/components/student/dashboard/helpers"
import {
  classifyTopicProficiency,
  computeSolvedMetrics,
  MIN_TOPIC_SAMPLE_SIZE,
  type TopicClassification,
} from "@/shared/student-metrics"

export { MIN_TOPIC_SAMPLE_SIZE }

export type DateRangeKey = "7d" | "30d" | "3m" | "6m" | "1y"
export type ActivityGranularity = "daily" | "weekly" | "monthly"

export const DATE_RANGE_DAYS: Record<DateRangeKey, number> = {
  "7d": 7,
  "30d": 30,
  "3m": 90,
  "6m": 180,
  "1y": 365,
}

export const DATE_RANGE_LABELS: Record<DateRangeKey, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "3m": "3 months",
  "6m": "6 months",
  "1y": "1 year",
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function addDays(base: Date, delta: number): Date {
  const d = new Date(base)
  d.setDate(d.getDate() + delta)
  return d
}

export interface PlatformDatedData {
  allDaily: Map<string, number>
  dailyBySource: Map<string, Record<string, number>>
  githubDaily: Map<string, number>
  bySource: Map<string, number>
  sources: string[]
}

export function formatSourceUnit(source: string, count: number): string {
  if (source === "GitHub") return count === 1 ? "contribution" : "contributions"
  if (source === "LeetCode") return count === 1 ? "submission" : "submissions"
  if (source === "Codeforces" || source === "AtCoder") return "accepted"
  if (source === "CodeHiring") return "practice"
  return "activity"
}

export function formatSourceBreakdownText(sources: Record<string, number>): string {
  return Object.entries(sources)
    .filter(([, cnt]) => cnt > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([src, cnt]) => `${cnt.toLocaleString("en-US")} ${src} ${formatSourceUnit(src, cnt)}`)
    .join(" · ")
}

export function extractDatedData(
  linkedPlatforms: Record<string, any>,
  internalDaily: Record<string, number>,
): PlatformDatedData {
  const allDaily = new Map<string, number>()
  const dailyBySource = new Map<string, Record<string, number>>()
  const githubDaily = new Map<string, number>()
  const bySource = new Map<string, number>()

  const add = (key: string, count: number, source: string, isGithub = false) => {
    if (!key || !Number.isFinite(count) || count <= 0) return
    const k = key.slice(0, 10)
    allDaily.set(k, (allDaily.get(k) ?? 0) + count)
    const srcMap = dailyBySource.get(k) ?? {}
    srcMap[source] = (srcMap[source] ?? 0) + count
    dailyBySource.set(k, srcMap)
    bySource.set(source, (bySource.get(source) ?? 0) + count)
    if (isGithub) githubDaily.set(k, (githubDaily.get(k) ?? 0) + count)
  }

  for (const [pid, raw] of Object.entries(linkedPlatforms || {})) {
    const s = raw && typeof raw === "object" ? raw.stats : null
    if (!s || typeof s !== "object") continue

    if (pid === "github" && Array.isArray(s.contributionCalendar?.weeks)) {
      for (const week of s.contributionCalendar.weeks) {
        for (const day of week?.contributionDays ?? []) {
          if (day?.date && Number(day.contributionCount) > 0) {
            add(String(day.date), Number(day.contributionCount), "GitHub", true)
          }
        }
      }
    }

    if (pid === "leetcode" && s.submissionCalendar && typeof s.submissionCalendar === "object") {
      for (const [ts, cnt] of Object.entries(s.submissionCalendar)) {
        const ms = Number(ts) * 1000
        if (Number.isFinite(ms) && Number(cnt) > 0) {
          add(toDateKey(new Date(ms)), Number(cnt), "LeetCode")
        }
      }
    }

    if (pid === "codechef" && s.heatMap && typeof s.heatMap === "object") {
      for (const [date, cnt] of Object.entries(s.heatMap)) {
        if (Number(cnt) > 0) add(String(date), Number(cnt), "CodeChef")
      }
    }

    if (pid === "codeforces" && Array.isArray(s.submissions)) {
      for (const sub of s.submissions) {
        if (sub?.verdict === "OK" && Number(sub.creationTimeSeconds) > 0) {
          add(toDateKey(new Date(Number(sub.creationTimeSeconds) * 1000)), 1, "Codeforces")
        }
      }
    }

    if (pid === "atcoder" && Array.isArray(s.acSubmissions)) {
      for (const sub of s.acSubmissions) {
        if (Number(sub?.epoch_second) > 0) {
          add(toDateKey(new Date(Number(sub.epoch_second) * 1000)), 1, "AtCoder")
        }
      }
    }
  }

  for (const [date, cnt] of Object.entries(internalDaily || {})) {
    if (Number(cnt) > 0) add(date, Number(cnt), "CodeHiring")
  }

  return { allDaily, dailyBySource, githubDaily, bySource, sources: Array.from(bySource.keys()) }
}

export interface PeriodMetrics {
  currentTotal: number
  previousTotal: number
  deltaPct: number | null
  activeDays: number
  currentStreak: number
  longestStreak: number
  avgPerActiveDay: number
  peakDay: { date: string; count: number } | null
  peakWeekday: { day: string; count: number } | null
  weekdaySeries: Array<{ label: string; count: number }>
  hasDataInWindow: boolean
}

export function computePeriodMetrics(daily: Map<string, number>, range: DateRangeKey): PeriodMetrics {
  const days = DATE_RANGE_DAYS[range]
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayKey = toDateKey(today)
  const curStartKey = toDateKey(addDays(today, -(days - 1)))
  const prevStartKey = toDateKey(addDays(today, -(days * 2 - 1)))

  let currentTotal = 0
  let previousTotal = 0
  let activeDays = 0
  let peakDay: { date: string; count: number } | null = null
  const weekdayCounts = Array(7).fill(0)

  for (const [k, cnt] of daily.entries()) {
    if (cnt <= 0 || k > todayKey) continue
    if (k >= curStartKey) {
      currentTotal += cnt
      activeDays++
      if (!peakDay || cnt > peakDay.count) peakDay = { date: k, count: cnt }
      const d = new Date(`${k}T00:00:00`)
      if (!Number.isNaN(d.getTime())) weekdayCounts[d.getDay()] += cnt
    } else if (k >= prevStartKey) {
      previousTotal += cnt
    }
  }

  // Current streak (alive if today or yesterday has activity)
  let currentStreak = 0
  const cur = new Date(today)
  if ((daily.get(toDateKey(cur)) ?? 0) === 0) cur.setDate(cur.getDate() - 1)
  while ((daily.get(toDateKey(cur)) ?? 0) > 0) {
    currentStreak++
    cur.setDate(cur.getDate() - 1)
  }

  // Longest streak within selected range
  let longestStreak = 0
  let run = 0
  for (let i = days - 1; i >= 0; i--) {
    const k = toDateKey(addDays(today, -i))
    if ((daily.get(k) ?? 0) > 0) {
      run++
      if (run > longestStreak) longestStreak = run
    } else {
      run = 0
    }
  }

  const weekdaySeries = [1, 2, 3, 4, 5, 6, 0].map((idx) => ({
    label: WEEKDAYS[idx],
    count: weekdayCounts[idx],
  }))
  const sortedWeekdays = [...weekdaySeries].sort((a, b) => b.count - a.count)
  const peakWeekday = sortedWeekdays[0]?.count > 0 ? { day: sortedWeekdays[0].label, count: sortedWeekdays[0].count } : null

  return {
    currentTotal,
    previousTotal,
    deltaPct: previousTotal > 0 ? Math.round(((currentTotal - previousTotal) / previousTotal) * 100) : null,
    activeDays,
    currentStreak,
    longestStreak,
    avgPerActiveDay: activeDays > 0 ? +(currentTotal / activeDays).toFixed(1) : 0,
    peakDay,
    peakWeekday,
    weekdaySeries,
    hasDataInWindow: daily.size > 0,
  }
}

export function buildActivitySeries(
  daily: Map<string, number>,
  range: DateRangeKey,
  granularity: ActivityGranularity,
): Array<{ label: string; count: number }> {
  const days = DATE_RANGE_DAYS[range]
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  if (granularity === "monthly") {
    const monthCount = range === "1y" ? 12 : range === "6m" ? 6 : range === "3m" ? 3 : 2
    return Array.from({ length: monthCount }, (_, idx) => {
      const d = new Date(today.getFullYear(), today.getMonth() - (monthCount - 1) + idx, 1)
      const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      let count = 0
      for (const [k, v] of daily.entries()) {
        if (k.startsWith(prefix)) count += v
      }
      return { label: `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, count }
    })
  }

  if (granularity === "weekly") {
    const weeks = Math.max(1, Math.ceil(days / 7))
    return Array.from({ length: weeks }, (_, w) => {
      const endOffset = (weeks - 1 - w) * 7
      let sum = 0
      for (let dIdx = 0; dIdx < 7; dIdx++) {
        sum += daily.get(toDateKey(addDays(today, -(endOffset + dIdx)))) ?? 0
      }
      const startDate = addDays(today, -(endOffset + 6))
      const label = startDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })
      return { label, count: sum }
    })
  }

  return Array.from({ length: days }, (_, idx) => {
    const d = addDays(today, -(days - 1 - idx))
    const key = toDateKey(d)
    const label =
      days <= 7
        ? d.toLocaleDateString("en-US", { weekday: "short" })
        : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    return { label, count: daily.get(key) ?? 0 }
  })
}

export interface ActivityBreakdownPoint {
  label: string
  count: number
  breakdown: Record<string, number>
}

export function buildActivityBreakdownSeries(
  daily: Map<string, number>,
  dailyBySource: Map<string, Record<string, number>>,
  range: DateRangeKey,
  granularity: ActivityGranularity,
): ActivityBreakdownPoint[] {
  const days = DATE_RANGE_DAYS[range]
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const mergeInto = (target: Record<string, number>, sourceMap: Record<string, number> | undefined) => {
    if (!sourceMap) return
    for (const [src, cnt] of Object.entries(sourceMap)) {
      if (cnt > 0) target[src] = (target[src] ?? 0) + cnt
    }
  }

  if (granularity === "monthly") {
    const monthCount = range === "1y" ? 12 : range === "6m" ? 6 : range === "3m" ? 3 : 2
    return Array.from({ length: monthCount }, (_, idx) => {
      const d = new Date(today.getFullYear(), today.getMonth() - (monthCount - 1) + idx, 1)
      const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      let count = 0
      const breakdown: Record<string, number> = {}
      for (const [k, v] of daily.entries()) {
        if (k.startsWith(prefix)) {
          count += v
          mergeInto(breakdown, dailyBySource.get(k))
        }
      }
      return {
        label: `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
        count,
        breakdown,
      }
    })
  }

  if (granularity === "weekly") {
    const weeks = Math.max(1, Math.ceil(days / 7))
    return Array.from({ length: weeks }, (_, w) => {
      const endOffset = (weeks - 1 - w) * 7
      let sum = 0
      const breakdown: Record<string, number> = {}
      for (let dIdx = 0; dIdx < 7; dIdx++) {
        const key = toDateKey(addDays(today, -(endOffset + dIdx)))
        sum += daily.get(key) ?? 0
        mergeInto(breakdown, dailyBySource.get(key))
      }
      const startDate = addDays(today, -(endOffset + 6))
      const label = startDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })
      return { label, count: sum, breakdown }
    })
  }

  return Array.from({ length: days }, (_, idx) => {
    const d = addDays(today, -(days - 1 - idx))
    const key = toDateKey(d)
    const label =
      days <= 7
        ? d.toLocaleDateString("en-US", { weekday: "short" })
        : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    const breakdown: Record<string, number> = {}
    mergeInto(breakdown, dailyBySource.get(key))
    return { label, count: daily.get(key) ?? 0, breakdown }
  })
}

export interface OverallKpis {
  totalProblemsSolved: number | null
  totalSubmissions: number | null
  totalSubmissionsSource: string | null
  successfulSubmissions: number | null
  successRatePct: number | null
  successSource: string | null
  totalContests: number | null
  contestSources: string[]
  peakRating: number | null
  peakRatingPlatform: string | null
  connectedCount: number
}

export function computeOverallKpis(linkedPlatforms: Record<string, any>): OverallKpis {
  const solvedMetrics = computeSolvedMetrics(linkedPlatforms)
  let subTotal = 0
  let subOk = 0
  let hasCfSubs = false
  let contestSum = 0
  const contestSources: string[] = []
  let peakRating = 0
  let peakRatingPlatform: string | null = null
  let connectedCount = 0

  for (const [pid, raw] of Object.entries(linkedPlatforms || {})) {
    if (!raw || typeof raw !== "object" || !raw.username) continue
    connectedCount++
    const s = raw.stats
    if (!s || typeof s !== "object") continue

    if (pid === "codeforces" && Array.isArray(s.submissions) && s.submissions.length > 0) {
      hasCfSubs = true
      subTotal += s.submissions.length
      subOk += s.submissions.filter((x: any) => x?.verdict === "OK").length
    }
    if (pid === "leetcode" && typeof s.totalSubmissions === "number" && s.totalSubmissions > 0) {
      hasCfSubs = true
      subTotal += s.totalSubmissions
      subOk += Number(s.acceptedSubmissions ?? 0)
    }

    const contestsCount =
      Array.isArray(s.contests) && s.contests.length > 0
        ? s.contests.length
        : typeof s.contestsParticipated === "number"
          ? s.contestsParticipated
          : typeof s.attendedContestsCount === "number"
            ? s.attendedContestsCount
            : 0
    if (contestsCount > 0) {
      contestSum += contestsCount
      contestSources.push(formatPlatformName(pid))
    }

    if (pid !== "github") {
      const r = Math.max(
        Number(s.currentRating ?? 0),
        Number(s.rating ?? 0),
        Number(s.contestRating ?? 0),
      )
      if (r > peakRating) {
        peakRating = r
        peakRatingPlatform = formatPlatformName(pid)
      }
    }
  }

  return {
    totalProblemsSolved: solvedMetrics.totalReportedProblems,
    totalSubmissions: hasCfSubs ? subTotal : null,
    totalSubmissionsSource: hasCfSubs ? "Verified · Codeforces (recent feed)" : null,
    successfulSubmissions: hasCfSubs ? subOk : null,
    successRatePct: hasCfSubs && subTotal > 0 ? Math.round((subOk / subTotal) * 100) : null,
    successSource: hasCfSubs ? "Verified · Codeforces" : null,
    totalContests: contestSum > 0 ? contestSum : null,
    contestSources,
    peakRating: peakRating > 0 ? Math.round(peakRating) : null,
    peakRatingPlatform,
    connectedCount,
  }
}

export interface DsaTopicRow {
  topic: string
  attempted: number | null
  solved: number | null
  successRatePct: number | null
  difficultySplit: { easy: number; medium: number; hard: number } | null
  source: string | null
  needsWork: boolean
  classification: TopicClassification
  query: string
}

const DSA_TOPIC_RULES: Array<{ topic: string; query: string; tags: string[] }> = [
  { topic: "Arrays", query: "arrays", tags: ["arrays", "array", "two pointers", "prefix sum", "sliding window"] },
  { topic: "Strings", query: "strings", tags: ["strings", "string suffix structures", "z-function"] },
  { topic: "Linked Lists", query: "linked-list", tags: ["linked list", "linked lists"] },
  { topic: "Trees", query: "trees", tags: ["trees", "binary search tree", "tree", "segment tree"] },
  { topic: "Graphs", query: "graphs", tags: ["graphs", "dfs and similar", "shortest paths", "dsu", "flows", "graph matchings"] },
  { topic: "Dynamic Programming", query: "dp", tags: ["dp", "dynamic programming"] },
  { topic: "Searching & Sorting", query: "binary-search", tags: ["binary search", "sortings", "ternary search"] },
  { topic: "Recursion & Backtracking", query: "recursion", tags: ["brute force", "backtracking", "recursion", "divide and conquer"] },
  { topic: "Greedy Algorithms", query: "greedy", tags: ["greedy"] },
  { topic: "Hashing", query: "hashing", tags: ["hashing", "hash table", "maps"] },
  { topic: "Stacks & Queues", query: "stack", tags: ["data structures", "stack", "queue", "monotonic"] },
]

export function computeDsaTopics(linkedPlatforms: Record<string, any>): DsaTopicRow[] {
  const cfSubs: any[] = Array.isArray(linkedPlatforms?.codeforces?.stats?.submissions)
    ? linkedPlatforms.codeforces.stats.submissions
    : []

  return DSA_TOPIC_RULES.map((rule) => {
    if (cfSubs.length === 0) {
      return {
        topic: rule.topic,
        attempted: null,
        solved: null,
        successRatePct: null,
        difficultySplit: null,
        source: null,
        needsWork: false,
        classification: "insufficient_data" as TopicClassification,
        query: rule.query,
      }
    }

    const attemptedSet = new Set<string>()
    const solvedSet = new Set<string>()
    const diff = { easy: 0, medium: 0, hard: 0 }
    const solvedDiffSeen = new Set<string>()

    for (const sub of cfSubs) {
      const problem = sub?.problem
      if (!problem?.name) continue
      const tags: string[] = Array.isArray(problem.tags) ? problem.tags.map((t: any) => String(t).toLowerCase()) : []
      const matches = tags.some((t) => rule.tags.some((rt) => t.includes(rt)))
      if (!matches) continue

      attemptedSet.add(problem.name)
      if (sub.verdict === "OK") {
        solvedSet.add(problem.name)
        if (!solvedDiffSeen.has(problem.name)) {
          solvedDiffSeen.add(problem.name)
          const r = Number(problem.rating ?? 0)
          if (r > 0 && r < 1200) diff.easy++
          else if (r >= 1200 && r < 1800) diff.medium++
          else if (r >= 1800) diff.hard++
        }
      }
    }

    const attempted = attemptedSet.size
    const solved = solvedSet.size
    if (attempted === 0) {
      return {
        topic: rule.topic,
        attempted: null,
        solved: null,
        successRatePct: null,
        difficultySplit: null,
        source: null,
        needsWork: false,
        classification: "insufficient_data" as TopicClassification,
        query: rule.query,
      }
    }

    const successRatePct = Math.round((solved / attempted) * 100)
    const classification = classifyTopicProficiency(attempted, successRatePct)
    return {
      topic: rule.topic,
      attempted,
      solved,
      successRatePct,
      difficultySplit: diff.easy + diff.medium + diff.hard > 0 ? diff : null,
      source: "Verified · Codeforces",
      needsWork: classification === "needs_improvement",
      classification,
      query: rule.query,
    }
  })
}

export interface ContestSummary {
  totalContests: number | null
  bestRating: number | null
  averageRating: number | null
  bestRank: number | null
  ratingDelta: number | null
  consistencySpread: number | null
  source: string | null
  history: Array<{ label: string; name: string; rating: number; change: number; rank: number }>
}

function sortContestsChronologically(raw: any[]): any[] {
  if (!Array.isArray(raw) || raw.length <= 1) return Array.isArray(raw) ? raw : []
  const items = [...raw]
  // If timestamps or contestIds exist and are descending, sort ascending (oldest -> newest)
  const hasTimestamps = items.every((c) => Number(c?.ratingUpdateTimeSeconds ?? c?.date ?? 0) > 0)
  if (hasTimestamps) {
    return items.sort(
      (a, b) => Number(a.ratingUpdateTimeSeconds ?? a.date ?? 0) - Number(b.ratingUpdateTimeSeconds ?? b.date ?? 0),
    )
  }
  const hasIds = items.every((c) => Number(c?.contestId ?? 0) > 0)
  if (hasIds) {
    return items.sort((a, b) => Number(a.contestId) - Number(b.contestId))
  }
  // Detect reversed chain via oldRating/newRating continuity (newest-first stored array)
  const first = items[0]
  const last = items[items.length - 1]
  if (Number(first?.oldRating ?? 0) === Number(last?.newRating ?? 0)) {
    return items.reverse()
  }
  return items
}

export function computeContestSummary(linkedPlatforms: Record<string, any>): ContestSummary {
  const cfContests: any[] = sortContestsChronologically(
    Array.isArray(linkedPlatforms?.codeforces?.stats?.contests)
      ? linkedPlatforms.codeforces.stats.contests
      : [],
  )
  const acContests: any[] = sortContestsChronologically(
    Array.isArray(linkedPlatforms?.atcoder?.stats?.contests)
      ? linkedPlatforms.atcoder.stats.contests
      : [],
  )
  const hrContests: any[] = Array.isArray(linkedPlatforms?.hackerrank?.stats?.contests)
    ? linkedPlatforms.hackerrank.stats.contests
    : []

  const totalContests = cfContests.length + acContests.length + hrContests.length
  const primary = cfContests.length > 0 ? cfContests : acContests
  const source = cfContests.length > 0 ? "Verified · Codeforces" : acContests.length > 0 ? "Verified · AtCoder" : hrContests.length > 0 ? "Verified · HackerRank" : null

  if (primary.length === 0) {
    return {
      totalContests: totalContests > 0 ? totalContests : null,
      bestRating: null,
      averageRating: null,
      bestRank: null,
      ratingDelta: null,
      consistencySpread: null,
      source,
      history: [],
    }
  }

  const history = primary.map((c, idx) => ({
    label: `#${idx + 1}`,
    name: String(c.contestName ?? c.name ?? `Contest ${idx + 1}`),
    rating: Number(c.newRating ?? c.rating ?? 0),
    change: Number(c.ratingChange ?? 0),
    rank: Number(c.rank ?? 0),
  }))

  const ratings = history.map((h) => h.rating).filter((r) => r > 0)
  const ranks = history.map((h) => h.rank).filter((r) => r > 0)
  const bestRating = ratings.length > 0 ? Math.max(...ratings) : null
  const averageRating = ratings.length > 0 ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : null
  const bestRank = ranks.length > 0 ? Math.min(...ranks) : null
  const ratingDelta = ratings.length >= 2 ? ratings[ratings.length - 1] - ratings[0] : null
  const consistencySpread = ratings.length >= 2 ? Math.max(...ratings) - Math.min(...ratings) : null

  return {
    totalContests: totalContests > 0 ? totalContests : null,
    bestRating,
    averageRating,
    bestRank,
    ratingDelta,
    consistencySpread,
    source,
    history: history.slice(-20),
  }
}

export interface ReadinessPillar {
  key: string
  label: string
  valueLabel: string
  pct: number | null
  source: "Verified" | "Manual profile" | "Mixed"
  status: "Strong" | "In progress" | "Needs attention" | "Unavailable"
  recommendation: string | null
  href: string
}

export function computeReadinessPillars(
  student: any,
  scoreBreakdown: CodeHiringScoreBreakdown,
  openJobsCount: number | null,
): ReadinessPillar[] {
  const lp = (student?.linkedPlatforms || {}) as Record<string, any>
  const skillsCount = Array.isArray(student?.skills) ? student.skills.filter(Boolean).length : 0
  const ghRepos = typeof lp.github?.stats?.publicRepos === "number" ? lp.github.stats.publicRepos : null
  const ghLangs = lp.github?.stats?.languages && typeof lp.github.stats.languages === "object"
    ? Object.keys(lp.github.stats.languages).length
    : 0
  const hasPortfolio = Boolean(student?.portfolioUrl)
  const hasResume = Boolean(student?.resumeFile || student?.resumeUrl)
  const dsaPct = Math.min(100, Math.round((scoreBreakdown.totalProblems / 500) * 100))

  const statusFor = (pct: number | null): ReadinessPillar["status"] => {
    if (pct === null) return "Unavailable"
    if (pct >= 75) return "Strong"
    if (pct >= 35) return "In progress"
    return "Needs attention"
  }

  return [
    {
      key: "dsa",
      label: "DSA Preparation Progress",
      valueLabel: `${scoreBreakdown.totalProblems} / 500 solved`,
      pct: dsaPct,
      source: "Verified",
      status: statusFor(dsaPct),
      recommendation: dsaPct < 75 ? "Solve more Medium & Hard problems on LeetCode or CodeChef to build depth." : null,
      href: "/student/practice",
    },
    {
      key: "skills",
      label: "Technical Skill Proficiency",
      valueLabel: skillsCount > 0 ? `${skillsCount} listed` : "Not added",
      pct: Math.min(100, skillsCount * 20),
      source: "Manual profile",
      status: statusFor(Math.min(100, skillsCount * 20)),
      recommendation: skillsCount < 5 ? "List at least 5 core languages, frameworks, and CS subjects on your profile." : null,
      href: "/student/profile",
    },
    {
      key: "languages",
      label: "Programming Languages",
      valueLabel: ghLangs > 0 ? `${ghLangs} detected on GitHub` : "Unavailable",
      pct: ghLangs > 0 ? Math.min(100, ghLangs * 25) : null,
      source: "Verified",
      status: ghLangs > 0 ? statusFor(Math.min(100, ghLangs * 25)) : "Unavailable",
      recommendation: ghLangs === 0 ? "Sync a GitHub account with public repositories to detect languages." : null,
      href: "/student/platforms",
    },
    {
      key: "portfolio",
      label: "Project Portfolio",
      valueLabel:
        ghRepos !== null
          ? `${ghRepos} public repos${hasPortfolio ? " + site" : ""}`
          : hasPortfolio
            ? "Portfolio link added"
            : "Not added",
      pct: ghRepos !== null ? Math.min(100, ghRepos * 10 + (hasPortfolio ? 20 : 0)) : hasPortfolio ? 50 : 0,
      source: ghRepos !== null && hasPortfolio ? "Mixed" : ghRepos !== null ? "Verified" : "Manual profile",
      status: statusFor(ghRepos !== null ? Math.min(100, ghRepos * 10 + (hasPortfolio ? 20 : 0)) : hasPortfolio ? 50 : 0),
      recommendation: !hasPortfolio ? "Add a portfolio URL linking to your best deployed projects." : null,
      href: "/student/profile",
    },
    {
      key: "github-profile",
      label: "GitHub Profile Completeness",
      valueLabel: lp.github ? (student?.githubUrl ? "Linked + URL saved" : "Linked") : "Not linked",
      pct: lp.github ? (student?.githubUrl ? 100 : 75) : 0,
      source: "Mixed",
      status: statusFor(lp.github ? (student?.githubUrl ? 100 : 75) : 0),
      recommendation: !lp.github ? "Connect GitHub to showcase repositories and contributions." : !student?.githubUrl ? "Save your GitHub URL in Edit Profile." : null,
      href: lp.github ? "/student/profile" : "/student/platforms",
    },
    {
      key: "resume",
      label: "Resume Completeness",
      valueLabel: hasResume ? (student?.resumeFile ? "File uploaded" : "Link added") : "Missing",
      pct: hasResume ? 100 : 0,
      source: "Manual profile",
      status: hasResume ? "Strong" : "Needs attention",
      recommendation: !hasResume ? "Upload a PDF/DOCX resume or save a resume link before applying." : null,
      href: "/student/resume",
    },
    {
      key: "jobs",
      label: "Job Eligibility",
      valueLabel: openJobsCount !== null ? `${openJobsCount} eligible open roles` : "Unavailable",
      pct: null,
      source: "Verified",
      status: openJobsCount !== null && openJobsCount > 0 ? "Strong" : openJobsCount === 0 ? "Needs attention" : "Unavailable",
      recommendation: openJobsCount === 0 ? "Check open drives and match criteria on the Jobs page." : null,
      href: "/student/drives",
    },
  ]
}
