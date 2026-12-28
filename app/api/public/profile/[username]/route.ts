/**
 * GET /api/public/profile/[username]
 * Returns a privacy-safe public student profile by name slug.
 * - Never matches email prefixes (prevents email enumeration).
 * - Respects student visibility opt-out & suspension status.
 * - Never exposes private contact details, roll numbers, CGPA, or resumes.
 */
import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { isStudentPubliclyVisible } from "@/backend/lib/data-privacy"
import { isSafeHttpUrl } from "@/backend/lib/rbac"
import { safeLogError } from "@/backend/lib/token-security"
import { computeCodeHiringScore } from "@/shared/score"

export async function GET(
  req: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const ip = getIP(req)
  const rl = await rateLimitDistributed(`public-profile:${ip}`, "public-profile", 30, 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
      },
    )
  }
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 })
  }

  try {
    const db = await getDatabase()
    const { username } = await params
    const slug = String(username || "").trim().toLowerCase().slice(0, 80)
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    // Never match email prefixes and exclude suspended / opted-out accounts
    const students = await db
      .collection("users")
      .find(
        {
          role: "student",
          accountStatus: { $nin: ["suspended", "deleted"] },
          verificationStatus: { $ne: "suspended" },
          "privacySettings.allowPublicProfile": true,
        },
        {
          projection: {
            _id: 1,
            name: 1,
            branch: 1,
            graduationYear: 1,
            skills: 1,
            isOpenToWork: 1,
            linkedinUrl: 1,
            linkedPlatforms: 1,
            stats: 1,
            createdAt: 1,
            accountStatus: 1,
            verificationStatus: 1,
            privacySettings: 1,
          },
        },
      )
      .limit(500)
      .toArray()

    const student = students.find((s) => {
      const nameSlug = String(s.name ?? "").trim().toLowerCase().replace(/\s+/g, "-")
      return nameSlug === slug
    })

    if (!student || !isStudentPubliclyVisible(student as any)) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    // Aggregate public coding statistics without leaking raw internal platform payloads
    let totalProblems = 0, highestRating = 0, githubContributions = 0, contests = 0
    const platformSummary: Record<string, any> = {}

    Object.entries(student.linkedPlatforms || {}).forEach(([pid, data]: [string, any]) => {
      if (!data) return
      const s = data.stats
      const handle = data.username || ""
      if (!s) {
        platformSummary[pid] = { username: handle, connected: true }
        return
      }
      const problems = Number(s.totalSolved || s.problemsSolved || 0)
      const rating = Math.max(
        Number(s.rating || 0),
        Number(s.currentRating || 0),
        Number(s.highestRating || 0),
        Number(s.contestRating || 0),
      )
      const contribs = pid === "github" ? Number(s.totalContributions || 0) : 0

      totalProblems += problems
      if (pid === "github") githubContributions = contribs
      if (rating > highestRating) highestRating = rating
      contests += Number(s.contests?.length || s.contestsParticipated || s.attendedContestsCount || 0)

      platformSummary[pid] = { username: handle, problems, rating, contributions: contribs }
    })

    const codetrackScore = computeCodeHiringScore(student)

    return NextResponse.json({
      profile: {
        name: student.name,
        branch: student.branch || "",
        graduationYear: student.graduationYear || null,
        skills: Array.isArray(student.skills) ? student.skills.slice(0, 25) : [],
        isOpenToWork: Boolean(student.isOpenToWork),
        linkedinUrl: isSafeHttpUrl(student.linkedinUrl) ? (student.linkedinUrl || null) : null,
        joinedAt: student.createdAt,
      },
      stats: { totalProblems, highestRating, githubContributions, contests },
      platforms: platformSummary,
      codetrackScore,
      slug,
    })
  } catch (error) {
    safeLogError("public-profile", error)
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 })
  }
}
