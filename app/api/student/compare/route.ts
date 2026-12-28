/**
 * Privacy-safe, real-data-only Student Peer Comparison API.
 * - Uses verified student_college_memberships & colleges collections rather
 *   than manually entered college names.
 * - Enforces profile visibility preferences & consent.
 * - NEVER exposes private emails, phones, enrollment numbers, private resumes,
 *   assessment results, or private repository data.
 * - Applies consistent date range (7d | 30d | 3m | 6m | 1y) identically to both students.
 * - Compares platform ratings strictly within the same platform and never fabricates winners.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
import {
  computeSolvedMetrics,
  classifyTopicProficiency,
  getPlatformDataState,
  MIN_TOPIC_SAMPLE_SIZE,
  type StudentDataState,
} from "@/shared/student-metrics"

const RANGE_DAYS: Record<string, number> = {
  "7d": 7,
  "30d": 30,
  "3m": 90,
  "6m": 180,
  "1y": 365,
}

const TOPIC_RULES: Array<{ topic: string; tags: string[] }> = [
  { topic: "Arrays", tags: ["arrays", "array", "two pointers", "prefix sum", "sliding window"] },
  { topic: "Strings", tags: ["strings", "string suffix structures"] },
  { topic: "Linked Lists", tags: ["linked list", "linked lists"] },
  { topic: "Trees", tags: ["trees", "binary search tree", "tree", "segment tree"] },
  { topic: "Graphs", tags: ["graphs", "dfs and similar", "shortest paths", "dsu"] },
  { topic: "Dynamic Programming", tags: ["dp", "dynamic programming"] },
  { topic: "Binary Search & Sorting", tags: ["binary search", "sortings"] },
  { topic: "Greedy Algorithms", tags: ["greedy"] },
  { topic: "Stacks & Queues", tags: ["stack", "queue", "monotonic"] },
]

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

import { isPeerComparisonAllowed } from "@/backend/lib/data-privacy"

function isDiscoverable(student: any, sameCollege: boolean): boolean {
  return isPeerComparisonAllowed(student, sameCollege)
}

function extractActivityMap(linked: Record<string, any>): Map<string, number> {
  const map = new Map<string, number>()
  const add = (key: string, n: number) => {
    if (!key || !Number.isFinite(n) || n <= 0) return
    const k = key.slice(0, 10)
    map.set(k, (map.get(k) ?? 0) + n)
  }

  const ghWeeks = linked?.github?.stats?.contributionCalendar?.weeks
  if (Array.isArray(ghWeeks)) {
    for (const w of ghWeeks) {
      for (const d of w?.contributionDays ?? []) {
        if (d?.date && Number(d.contributionCount) > 0) add(String(d.date), Number(d.contributionCount))
      }
    }
  }
  const lcCal = linked?.leetcode?.stats?.submissionCalendar
  if (lcCal && typeof lcCal === "object") {
    for (const [ts, cnt] of Object.entries(lcCal)) {
      const ms = Number(ts) * 1000
      if (Number.isFinite(ms) && Number(cnt) > 0) add(toDateKey(new Date(ms)), Number(cnt))
    }
  }
  const ccMap = linked?.codechef?.stats?.heatMap
  if (ccMap && typeof ccMap === "object") {
    for (const [date, cnt] of Object.entries(ccMap)) {
      if (Number(cnt) > 0) add(String(date), Number(cnt))
    }
  }
  const cfSubs = linked?.codeforces?.stats?.submissions
  if (Array.isArray(cfSubs)) {
    for (const s of cfSubs) {
      if (s?.verdict === "OK" && Number(s.creationTimeSeconds) > 0) {
        add(toDateKey(new Date(Number(s.creationTimeSeconds) * 1000)), 1)
      }
    }
  }
  return map
}

function computeWindowStats(daily: Map<string, number>, rangeDays: number) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayKey = toDateKey(today)
  const start = new Date(today)
  start.setDate(start.getDate() - (rangeDays - 1))
  const startKey = toDateKey(start)
  const prevStart = new Date(today)
  prevStart.setDate(prevStart.getDate() - (rangeDays * 2 - 1))
  const prevStartKey = toDateKey(prevStart)

  let currentActivity = 0
  let previousActivity = 0
  let activeDays = 0
  const series: Array<{ date: string; count: number }> = []

  for (const [k, v] of daily.entries()) {
    if (k > todayKey || v <= 0) continue
    if (k >= startKey) {
      currentActivity += v
      activeDays += 1
    } else if (k >= prevStartKey) {
      previousActivity += v
    }
  }

  // Current streak
  let currentStreak = 0
  const cur = new Date(today)
  if ((daily.get(toDateKey(cur)) ?? 0) === 0) cur.setDate(cur.getDate() - 1)
  while ((daily.get(toDateKey(cur)) ?? 0) > 0) {
    currentStreak += 1
    cur.setDate(cur.getDate() - 1)
  }

  // Longest streak inside selected window + compact heatmap points (up to 90 recent days or full year)
  let longestStreak = 0
  let run = 0
  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const k = toDateKey(d)
    const cnt = daily.get(k) ?? 0
    if (cnt > 0) {
      run += 1
      if (run > longestStreak) longestStreak = run
    } else {
      run = 0
    }
    series.push({ date: k, count: cnt })
  }

  const growthPct =
    previousActivity > 0
      ? Math.round(((currentActivity - previousActivity) / previousActivity) * 100)
      : null

  return {
    hasDatedActivity: daily.size > 0,
    currentActivity: daily.size > 0 ? currentActivity : null,
    previousActivity: daily.size > 0 ? previousActivity : null,
    growthPct,
    activeDays: daily.size > 0 ? activeDays : null,
    currentStreak: daily.size > 0 ? currentStreak : null,
    longestStreak: daily.size > 0 ? longestStreak : null,
    heatmap: series,
  }
}

function computeTopicProficiency(linked: Record<string, any>) {
  const cfSubs: any[] = Array.isArray(linked?.codeforces?.stats?.submissions)
    ? linked.codeforces.stats.submissions
    : []
  return TOPIC_RULES.map((rule) => {
    if (cfSubs.length === 0) {
      return { topic: rule.topic, attempted: null, solved: null, successRatePct: null, classification: "insufficient_data" as const }
    }
    const attempted = new Set<string>()
    const solved = new Set<string>()
    for (const sub of cfSubs) {
      const p = sub?.problem
      if (!p?.name) continue
      const tags: string[] = Array.isArray(p.tags) ? p.tags.map((t: any) => String(t).toLowerCase()) : []
      if (!tags.some((t) => rule.tags.some((rt) => t.includes(rt)))) continue
      attempted.add(p.name)
      if (sub.verdict === "OK") solved.add(p.name)
    }
    if (attempted.size === 0) {
      return { topic: rule.topic, attempted: null, solved: null, successRatePct: null, classification: "insufficient_data" as const }
    }
    const rate = Math.round((solved.size / attempted.size) * 100)
    return {
      topic: rule.topic,
      attempted: attempted.size,
      solved: solved.size,
      successRatePct: rate,
      classification: classifyTopicProficiency(attempted.size, rate),
    }
  })
}

function sortContestsAsc(raw: any[]): any[] {
  if (!Array.isArray(raw) || raw.length <= 1) return Array.isArray(raw) ? raw : []
  const items = [...raw]
  const hasTs = items.every((c) => Number(c?.ratingUpdateTimeSeconds ?? 0) > 0)
  if (hasTs) return items.sort((a, b) => Number(a.ratingUpdateTimeSeconds) - Number(b.ratingUpdateTimeSeconds))
  const hasIds = items.every((c) => Number(c?.contestId ?? 0) > 0)
  if (hasIds) return items.sort((a, b) => Number(a.contestId) - Number(b.contestId))
  if (Number(items[0]?.oldRating ?? -1) === Number(items[items.length - 1]?.newRating ?? -2)) {
    return items.reverse()
  }
  return items
}

interface VerifiedMembershipInfo {
  verified: boolean
  collegeId: string | null
  collegeName: string
  department: string
  degree: string
  graduationYear: number | null
}

async function resolveVerifiedMembership(
  student: any,
  membershipsMap: Map<string, any>,
  collegesMap: Map<string, any>,
): Promise<VerifiedMembershipInfo> {
  const sid = student._id?.toString() ?? ""
  const m = membershipsMap.get(sid)
  if (m && m.status === "verified") {
    const col = collegesMap.get(m.collegeId)
    return {
      verified: true,
      collegeId: m.collegeId,
      collegeName: col?.officialName ?? m.collegeId,
      department: m.department || student.branch || "",
      degree: m.degree || student.degree || "",
      graduationYear: Number(m.graduationYear) || student.graduationYear || null,
    }
  }
  return {
    verified: false,
    collegeId: null,
    collegeName: student.collegeName || "",
    department: student.branch || "",
    degree: student.degree || "",
    graduationYear: Number(student.graduationYear) || null,
  }
}

function normalizeCollegeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ")
}

function isSameCollege(a: VerifiedMembershipInfo, b: VerifiedMembershipInfo): boolean {
  if (a.verified && b.verified && a.collegeId && b.collegeId) {
    return a.collegeId === b.collegeId
  }
  const an = normalizeCollegeName(a.collegeName || "")
  const bn = normalizeCollegeName(b.collegeName || "")
  return Boolean(an && bn && an === bn)
}

function buildPublicComparisonProfile(
  student: any,
  membership: VerifiedMembershipInfo,
  rangeDays: number,
) {
  const lp = (student.linkedPlatforms && typeof student.linkedPlatforms === "object"
    ? student.linkedPlatforms
    : {}) as Record<string, any>

  const solved = computeSolvedMetrics(lp)
  const daily = extractActivityMap(lp)
  const windowStats = computeWindowStats(daily, rangeDays)
  const topics = computeTopicProficiency(lp)

  const platformIds = ["leetcode", "codechef", "codeforces", "geeksforgeeks", "hackerrank", "hackerearth", "atcoder", "github"]
  const platforms: Record<
    string,
    {
      state: StudentDataState
      problemsSolved: number | null
      currentRating: number | null
      peakRating: number | null
      contestsAttended: number | null
      publicRepos: number | null
      contributions: number | null
      starsOrRank: string | null
      codingScore: number | null
      badgesCount: number | null
      lastSync: string | null
      contestHistory: Array<{ label: string; name: string; rating: number; change: number; rank: number }>
    }
  > = {}

  for (const id of platformIds) {
    const entry = lp[id]
    const state = getPlatformDataState(entry)
    const s = (entry?.stats ?? {}) as Record<string, any>
    const contestsAsc = sortContestsAsc(Array.isArray(s.contests) ? s.contests : [])
    const contestHistory = contestsAsc
      .map((c, idx) => ({
        label: `#${idx + 1}`,
        name: String(c?.contestName ?? c?.name ?? `Contest ${idx + 1}`),
        rating: Math.round(Number(c?.newRating ?? c?.rating ?? 0)),
        change: Number(c?.ratingChange ?? 0),
        rank: Number(c?.rank ?? 0),
      }))
      .filter((c) => c.rating > 0)
      .slice(-20)

    const currentRating =
      state === "value" && id !== "github" && id !== "geeksforgeeks" && id !== "hackerrank"
        ? id === "leetcode"
          ? (Number(s.contestRating) > 0 ? Math.round(Number(s.contestRating)) : null)
          : (Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0)) > 0
            ? Math.round(Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0)))
            : null)
        : null

    const peakRating =
      state === "value" && id !== "github" && id !== "geeksforgeeks" && id !== "hackerrank"
        ? (Math.max(Number(s.highestRating ?? 0), Number(s.maxRating ?? 0), currentRating ?? 0) > 0
          ? Math.round(Math.max(Number(s.highestRating ?? 0), Number(s.maxRating ?? 0), currentRating ?? 0))
          : null)
        : null

    const rawContests =
      contestsAsc.length > 0
        ? contestsAsc.length
        : typeof s.contestsParticipated === "number"
          ? s.contestsParticipated
          : typeof s.attendedContestsCount === "number"
            ? s.attendedContestsCount
            : null

    const rawSolved =
      id === "github" || id === "hackerrank"
        ? null
        : typeof s.totalSolved === "number"
          ? s.totalSolved
          : typeof s.problemsSolved === "number"
            ? s.problemsSolved
            : null

    platforms[id] = {
      state,
      problemsSolved: state === "value" ? rawSolved : null,
      currentRating,
      peakRating,
      contestsAttended: state === "value" ? rawContests : null,
      publicRepos: state === "value" && typeof s.publicRepos === "number" ? s.publicRepos : null,
      contributions: state === "value" && typeof s.totalContributions === "number" ? s.totalContributions : null,
      starsOrRank: state === "value" ? (s.stars ? String(s.stars) : s.rank ? String(s.rank) : null) : null,
      codingScore: state === "value" && typeof (s.codingScore ?? s.totalScore ?? s.points) === "number"
        ? Number(s.codingScore ?? s.totalScore ?? s.points)
        : null,
      badgesCount: state === "value" && Array.isArray(s.badges) ? s.badges.length : null,
      lastSync: entry?.lastSync ? String(entry.lastSync) : null,
      contestHistory,
    }
  }

  const lcStats = lp?.leetcode?.stats
  const hasDifficulty =
    getPlatformDataState(lp?.leetcode) === "value" &&
    (typeof lcStats?.easySolved === "number" ||
      typeof lcStats?.mediumSolved === "number" ||
      typeof lcStats?.hardSolved === "number")

  return {
    id: student._id?.toString(),
    name: student.name || "Student",
    membership,
    // Strict privacy: NO email, phone, rollNumber/enrollment, resumeUrl, assessments, or private repos
    skills: (Array.isArray(student.skills)
      ? student.skills.filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 30)
      : []) as string[],
    lifetime: {
      totalReportedProblems: solved.totalReportedProblems,
      estimatedOverlapLow: solved.estimatedOverlapLow,
      estimatedOverlapHigh: solved.estimatedOverlapHigh,
      trackCompletions: solved.trackCompletions,
      solvedState: solved.solvedState,
      methodologyNote: solved.methodologyNote,
      githubContributions: solved.githubContributions,
      githubState: solved.githubState,
      difficulty: hasDifficulty
        ? {
          easy: Number(lcStats.easySolved ?? 0),
          medium: Number(lcStats.mediumSolved ?? 0),
          hard: Number(lcStats.hardSolved ?? 0),
        }
        : null,
    },
    windowStats,
    platforms,
    topics,
  }
}

function buildEvidenceRecommendations(
  me: ReturnType<typeof buildPublicComparisonProfile>,
  peer: ReturnType<typeof buildPublicComparisonProfile>,
): string[] {
  const recs: string[] = []
  const myWeak = me.topics.filter((t) => t.classification === "needs_improvement")
  if (myWeak.length > 0) {
    recs.push(
      `Focus on ${myWeak.map((t) => t.topic).slice(0, 2).join(" and ")} — your Codeforces accuracy is below 60% across ${MIN_TOPIC_SAMPLE_SIZE}+ attempted problems.`,
    )
  }

  const complementarySkills = peer.skills.filter(
    (sk: string) => !me.skills.some((m: string) => m.toLowerCase() === sk.toLowerCase()),
  )
  if (complementarySkills.length > 0) {
    recs.push(
      `Consider exploring complementary skills listed by ${peer.name}: ${complementarySkills.slice(0, 4).join(", ")}.`,
    )
  }

  if (
    me.windowStats.currentStreak !== null &&
    peer.windowStats.currentStreak !== null &&
    peer.windowStats.currentStreak > me.windowStats.currentStreak
  ) {
    recs.push(
      `Build consistency inside the selected window (${me.windowStats.currentStreak}d vs ${peer.windowStats.currentStreak}d current streak).`,
    )
  }

  for (const pid of ["leetcode", "codechef", "codeforces"]) {
    const mp = me.platforms[pid]
    const pp = peer.platforms[pid]
    if (mp?.state === "not_connected" && pp?.state === "value") {
      recs.push(`Connect ${pid.charAt(0).toUpperCase() + pid.slice(1)} to compare native contest ratings on the same scale.`)
      break
    }
  }

  if (recs.length === 0) {
    recs.push("Keep practicing consistently across linked platforms — more dated submissions unlock deeper topic recommendations.")
  }
  return recs.slice(0, 4)
}

export async function GET(request: Request) {
  try {
    const { user: currentUser, userId, response } = await requireRole(["student"])
    if (response) return response

    // Prevent bulk profile extraction via peer comparison API
    const rl = await rateLimitDistributed(`peer-compare:${userId}`, "peer-compare", 25, 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many comparison requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
        },
      )
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ results: [], error: "Database unavailable" }, { status: 503 })
    }

    const { searchParams } = new URL(request.url)
    const query = (searchParams.get("q") || "").trim().toLowerCase().slice(0, 80)
    const scope = (searchParams.get("scope") || "all").toLowerCase()
    const studentId = searchParams.get("studentId") || ""
    const rawRange = searchParams.get("range") || "30d"
    const rangeKey = Object.prototype.hasOwnProperty.call(RANGE_DAYS, rawRange) ? rawRange : "30d"
    const rangeDays = RANGE_DAYS[rangeKey] ?? 30

    const db = await getDatabase()
    const [memberships, colleges] = await Promise.all([
      db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships)
        .find({ status: "verified" })
        .toArray(),
      db.collection(ECOSYSTEM_COLLECTIONS.colleges).find({}).toArray(),
    ])
    const membershipsMap = new Map<string, any>()
    for (const m of memberships) membershipsMap.set(String(m.studentId), m)
    const collegesMap = new Map<string, any>()
    for (const c of colleges) collegesMap.set(String(c.collegeId), c)

    // Search mode
    if (!studentId) {
      const students = await UserModel.findAll({ role: "student" })
      const meMembership = await resolveVerifiedMembership(currentUser, membershipsMap, collegesMap)

      const candidates = await Promise.all(
        students
          .filter((s: any) => s._id?.toString() !== userId)
          .map(async (s: any) => {
            const mem = await resolveVerifiedMembership(s, membershipsMap, collegesMap)
            return { student: s, mem }
          }),
      )

      const filtered = candidates.filter(({ student, mem }) => {
        const sameCol = isSameCollege(meMembership, mem)
        // Strict privacy-by-default opt-in check (and cross-college opt-in when different colleges)
        if (!isDiscoverable(student, sameCol)) return false
        if (scope === "same_college") {
          if (!sameCol) return false
        } else if (scope === "same_department") {
          if (!meMembership.department || !mem.department) return false
          if (meMembership.department.toLowerCase() !== mem.department.toLowerCase()) return false
        } else if (scope === "same_batch") {
          if (!meMembership.graduationYear || !mem.graduationYear) return false
          if (meMembership.graduationYear !== mem.graduationYear) return false
        } else if (scope === "cross_college") {
          if (sameCol) return false
        }

        if (query.length >= 2) {
          const hay = [
            student.name,
            mem.collegeName,
            mem.department,
            mem.degree,
            String(mem.graduationYear ?? ""),
          ]
            .join(" ")
            .toLowerCase()
          if (!hay.includes(query)) return false
        }
        return true
      })

      return NextResponse.json({
        results: filtered.slice(0, 24).map(({ student, mem }) => ({
          id: student._id?.toString(),
          name: student.name || "Student",
          college: mem.collegeName || "College not listed",
          verifiedCollege: mem.verified,
          branch: mem.department,
          graduationYear: mem.graduationYear,
        })),
        meVerifiedCollege: meMembership.verified,
        meHasCollege: Boolean(meMembership.collegeId || normalizeCollegeName(meMembership.collegeName)),
      })
    }

    // Comparison mode
    if (!ObjectId.isValid(studentId)) {
      return NextResponse.json({ error: "A valid student ID is required." }, { status: 400 })
    }

    const [meDoc, peerDoc] = await Promise.all([
      UserModel.findById(userId),
      UserModel.findById(studentId),
    ])

    if (!meDoc || meDoc.role !== "student" || !peerDoc || peerDoc.role !== "student") {
      return NextResponse.json({ error: "Student profile not found." }, { status: 404 })
    }

    const [meMem, peerMem] = await Promise.all([
      resolveVerifiedMembership(meDoc, membershipsMap, collegesMap),
      resolveVerifiedMembership(peerDoc, membershipsMap, collegesMap),
    ])

    if (peerDoc._id?.toString() !== userId && !isDiscoverable(peerDoc, isSameCollege(meMem, peerMem))) {
      void logAccessEvent({
        actorId: userId,
        actorRole: String((currentUser as any).role ?? "student"),
        organizationId: (currentUser as any).collegeId ?? null,
        action: "peer_compare_denied",
        entityType: "peer_comparison",
        entityId: studentId,
        outcome: "denied",
        reason: "consent_not_enabled",
      })
      return NextResponse.json(
        { error: "This student has not enabled comparison visibility for your request." },
        { status: 403 },
      )
    }

    const me = buildPublicComparisonProfile(meDoc, meMem, rangeDays)
    const peer = buildPublicComparisonProfile(peerDoc, peerMem, rangeDays)

    const sharedSkills = me.skills.filter((s: string) =>
      peer.skills.some((p: string) => p.toLowerCase() === s.toLowerCase()),
    )
    const onlyMySkills = me.skills.filter(
      (s: string) => !peer.skills.some((p: string) => p.toLowerCase() === s.toLowerCase()),
    )
    const onlyPeerSkills = peer.skills.filter(
      (s: string) => !me.skills.some((m: string) => m.toLowerCase() === s.toLowerCase()),
    )

    return NextResponse.json({
      range: rangeKey,
      rangeDays,
      minTopicSampleSize: MIN_TOPIC_SAMPLE_SIZE,
      me,
      peer,
      skillsComparison: { sharedSkills, onlyMySkills, onlyPeerSkills },
      recommendations: buildEvidenceRecommendations(me, peer),
    })
  } catch (error) {
    console.error("GET /api/student/compare error:", error)
    return NextResponse.json({ error: "Unable to load student comparison." }, { status: 500 })
  }
}
