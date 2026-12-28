/**
 * GET /api/recruiter/search
 * Search real students from MongoDB with transparent platform-specific filters.
 * Missing platform metrics are preserved as null with explicit availability states
 * (never substituted with 0). Incompatible platform ratings are never combined.
 */
import { NextResponse } from "next/server"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds } from "@/backend/lib/rate-limit-policy"
import { evaluateStudentDiscoveryAccess } from "@/backend/lib/rbac"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { aggregateStudentStats } from "@/backend/lib/services/stats-aggregator"
import { extractAllPlatformSnapshots, getNumericOrNull } from "@/shared/recruiter-utils"

function getArrayCount(val: unknown): number {
  return Array.isArray(val) ? val.length : 0
}

export async function GET(request: Request) {
  try {
    const { user, userId, response: authRes } = await requireRole(["recruiter"])
    if (authRes) return authRes

    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck

    // Prevent bulk candidate extraction (fail-closed policy)
    const searchPolicy = getRateLimitPolicy("recruiter_search")
    const rl = await rateLimitDistributed(`recruiter-search:${userId}`, "recruiter-search", searchPolicy.limit, searchPolicy.windowMs, {
      failClosed: searchPolicy.failClosed,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: rl.unavailable ? "Search service temporarily unavailable." : "Too many search requests. Please wait a moment before searching again." },
        {
          status: rl.unavailable ? 503 : 429,
          headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
        },
      )
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ candidates: [], total: 0 })
    }

    const { searchParams } = new URL(request.url)
    const q = (searchParams.get("q") ?? "").trim().toLowerCase()
    const minProblems = Number(searchParams.get("minProblems") ?? 0) || 0
    const leetcodeMinRating = Number(searchParams.get("leetcodeMinRating") ?? 0) || 0
    const codechefMinRating = Number(searchParams.get("codechefMinRating") ?? 0) || 0
    const codeforcesMinRating = Number(searchParams.get("codeforcesMinRating") ?? 0) || 0
    const skillsParam = searchParams.get("skills") ?? ""
    const collegesParam = searchParams.get("colleges") ?? ""
    const openToWork = searchParams.get("openToWork")
    const hasResume = searchParams.get("hasResume")
    const sort = searchParams.get("sort") ?? "problems"

    const filterSkills = skillsParam
      ? skillsParam.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
      : []
    const filterColleges = collegesParam
      ? collegesParam.split(",").map((c) => c.trim().toLowerCase()).filter(Boolean)
      : []

    const rawStudents = await UserModel.findByRole("student")
    // Enforce student privacy preferences & block suspended accounts before returning results
    const students = rawStudents.filter(
      (s) => evaluateStudentDiscoveryAccess(s as any, { isOwnApplicant: false }).allowed,
    )

    const studentsWithStats = await Promise.all(
      students.map(async (s) => {
        const hasLinkedPlatforms = Object.keys(s.linkedPlatforms ?? {}).length > 0
        const statsEmpty = !s.stats || (s.stats.totalProblems === 0 && s.stats.rating === 0)
        if (hasLinkedPlatforms && statsEmpty) {
          try {
            const freshStats = await aggregateStudentStats(s._id!.toString())
            return { ...s, stats: freshStats }
          } catch {
            return s
          }
        }
        return s
      }),
    )

    const enriched = studentsWithStats.map((s) => {
      const linkedPlatforms = (s.linkedPlatforms ?? {}) as Record<string, any>
      const platformSnapshots = extractAllPlatformSnapshots(linkedPlatforms)

      const connectedPlatforms = Object.keys(linkedPlatforms).filter(
        (k) => linkedPlatforms[k]?.isActive !== false,
      )
      const hasAnyConnected = connectedPlatforms.length > 0

      // Sync timestamps across connected platforms
      const lastSyncTimes = connectedPlatforms
        .map((k) => linkedPlatforms[k]?.lastSync)
        .filter(Boolean)
        .map((t) => new Date(t).getTime())
        .filter((ms) => !Number.isNaN(ms))
      const lastSync =
        lastSyncTimes.length > 0 ? new Date(Math.max(...lastSyncTimes)).toISOString() : null

      // Compute deduplicated/reported problems solved ONLY when platforms are connected
      const rawTotalProblems = getNumericOrNull(s.stats?.totalProblems)
      const totalProblems: number | null = hasAnyConnected
        ? rawTotalProblems ?? null
        : null

      const githubSnap = platformSnapshots.github
      const githubContributions: number | null =
        githubSnap && githubSnap.availability !== "not_connected"
          ? githubSnap.extraMetrics.find((m) => m.label === "Contributions")?.value as number | null
          : null

      const resumeUrl =
        (s as any).resumeUrl ||
        (s as any).resume?.url ||
        (s as any).resumes?.find?.((r: any) => r?.isPrimary)?.url ||
        null

      const projectsCount = getArrayCount((s as any).projects)
      const experienceCount = getArrayCount((s as any).experience ?? (s as any).internships)
      const certificationsCount = getArrayCount((s as any).certifications)

      const isStale = lastSync
        ? Date.now() - new Date(lastSync).getTime() > 14 * 24 * 60 * 60 * 1000
        : false

      return {
        _id: s._id?.toString(),
        name: s.name || "Unnamed Candidate",
        college: (s as any).collegeName ?? s.collegeCode ?? "",
        branch: (s as any).branch ?? "",
        degree: (s as any).degree ?? "",
        year: (s as any).graduationYear ?? null,
        skills: Array.isArray(s.skills) ? s.skills : [],
        isOpenToWork: Boolean((s as any).isOpenToWork),
        resumeAvailable: Boolean(resumeUrl || (s as any).resumeFilename || (s as any).resume?.filename),
        projectsCount,
        experienceCount,
        certificationsCount,
        platforms: connectedPlatforms,
        platformSnapshots,
        problems: totalProblems,
        githubContributions,
        lastSync,
        dataFreshness: !hasAnyConnected
          ? "not_connected"
          : isStale
            ? "stale"
            : lastSync
              ? "value"
              : "sync_pending",
        stats: {
          totalProblems,
          easyProblems: hasAnyConnected ? getNumericOrNull(s.stats?.easyProblems) : null,
          mediumProblems: hasAnyConnected ? getNumericOrNull(s.stats?.mediumProblems) : null,
          hardProblems: hasAnyConnected ? getNumericOrNull(s.stats?.hardProblems) : null,
          githubContributions,
          contestsParticipated: hasAnyConnected
            ? getNumericOrNull(s.stats?.contestsParticipated)
            : null,
        },
      }
    })

    const filtered = enriched.filter((c) => {
      if (q) {
        const nameMatch = c.name.toLowerCase().includes(q)
        const skillMatch = c.skills.some((sk: string) => sk.toLowerCase().includes(q))
        const collegeMatch = c.college.toLowerCase().includes(q)
        const branchMatch = c.branch.toLowerCase().includes(q)
        if (!nameMatch && !skillMatch && !collegeMatch && !branchMatch) return false
      }

      if (minProblems > 0) {
        // Never penalize silently by substituting null with 0 in display; exclude if filter requires >= minProblems
        if (c.problems === null || c.problems < minProblems) return false
      }

      if (leetcodeMinRating > 0) {
        const lr = c.platformSnapshots.leetcode?.currentRating
        if (lr === null || lr === undefined || lr < leetcodeMinRating) return false
      }

      if (codechefMinRating > 0) {
        const cr = c.platformSnapshots.codechef?.currentRating
        if (cr === null || cr === undefined || cr < codechefMinRating) return false
      }

      if (codeforcesMinRating > 0) {
        const cfr = c.platformSnapshots.codeforces?.currentRating
        if (cfr === null || cfr === undefined || cfr < codeforcesMinRating) return false
      }

      if (filterSkills.length > 0) {
        const studentSkills = c.skills.map((sk: string) => sk.toLowerCase())
        if (!filterSkills.some((fs) => studentSkills.includes(fs))) return false
      }

      if (filterColleges.length > 0) {
        const collegeLower = c.college.toLowerCase()
        if (!filterColleges.some((fc) => collegeLower.includes(fc))) return false
      }

      if (openToWork === "true" && !c.isOpenToWork) return false
      if (hasResume === "true" && !c.resumeAvailable) return false

      return true
    })

    filtered.sort((a, b) => {
      if (sort === "leetcode_rating") {
        return (b.platformSnapshots.leetcode?.currentRating ?? -1) - (a.platformSnapshots.leetcode?.currentRating ?? -1)
      }
      if (sort === "codechef_rating") {
        return (b.platformSnapshots.codechef?.currentRating ?? -1) - (a.platformSnapshots.codechef?.currentRating ?? -1)
      }
      if (sort === "codeforces_rating") {
        return (b.platformSnapshots.codeforces?.currentRating ?? -1) - (a.platformSnapshots.codeforces?.currentRating ?? -1)
      }
      if (sort === "recent") {
        const ta = a.lastSync ? new Date(a.lastSync).getTime() : 0
        const tb = b.lastSync ? new Date(b.lastSync).getTime() : 0
        return tb - ta
      }
      return (b.problems ?? -1) - (a.problems ?? -1)
    })

    return NextResponse.json({ candidates: filtered, total: filtered.length })
  } catch (error) {
    console.error("GET /api/recruiter/search error:", error)
    return NextResponse.json({ error: "Search failed" }, { status: 500 })
  }
}
