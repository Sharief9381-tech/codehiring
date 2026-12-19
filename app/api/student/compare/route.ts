/**
 * GET /api/student/compare?studentId=xxx  — compare current user vs another student
 * GET /api/student/compare?q=search        — search students
 */
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { UserModel } from "@/lib/models/user"
import { getDatabase } from "@/lib/database"

// ── Build profile from user doc + assessment history ──────────────────────────
async function buildProfile(user: any, db: any): Promise<any> {
  // Assessment history
  const history = await db.collection("assessment_history")
    .find({ userId: user._id?.toString() })
    .sort({ completedAt: -1 })
    .limit(100)
    .toArray()

  const attempts = history.length
  const scores   = history.map((a: any) => a.overallScore ?? 0).filter((s: number) => s > 0)
  const avgScore = scores.length > 0 ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : null
  const bestScore= scores.length > 0 ? Math.max(...scores) : null
  const times    = history.map((a: any) => a.timeTaken ?? 0).filter((t: number) => t > 0)
  const avgTimeMin = times.length > 0 ? Math.round(times.reduce((a: number, b: number) => a + b, 0) / times.length / 60) : null

  // Per-section averages
  const secMap: Record<string, number[]> = {}
  for (const a of history) {
    for (const [sec, score] of Object.entries(a.sectionScores ?? {})) {
      if (!secMap[sec]) secMap[sec] = []
      secMap[sec].push(Number(score))
    }
  }
  const sections: Record<string, number> = {}
  for (const [k, v] of Object.entries(secMap)) {
    sections[k] = Math.round((v as number[]).reduce((a, b) => a + b, 0) / (v as number[]).length)
  }

  // Platform stats
  const platforms: any[] = []
  const lp = user.linkedPlatforms ?? {}
  for (const [id, data] of Object.entries(lp) as [string, any][]) {
    if (!data?.stats) continue
    platforms.push({
      id,
      name: id.charAt(0).toUpperCase() + id.slice(1),
      username: data.username ?? "",
      url: data.url ?? null,
      stats: data.stats ?? {},
      recentSubmissions: data.recentSubmissions ?? [],
    })
  }

  // LeetCode summary
  const lc = lp.leetcode?.stats ?? {}
  const totalSolved = Object.values(lp).reduce((s: number, d: any) => s + (d?.stats?.totalSolved ?? d?.stats?.problemsSolved ?? 0), 0)

  return {
    id: user._id?.toString(),
    name: user.name ?? "Student",
    college: user.college ?? user.collegeName ?? "",
    collegeCode: user.collegeCode ?? "",
    branch: user.branch ?? "",
    degree: user.degree ?? "B.Tech",
    graduationYear: user.graduationYear ?? null,
    skills: user.skills ?? [],
    isOpenToWork: user.isOpenToWork ?? false,
    summary: {
      problemsSolved: totalSolved,
      contests: lc.contestsParticipated ?? 0,
      highestRating: lc.ranking ?? 0,
      githubContributions: lp.github?.stats?.totalContributions ?? 0,
      leetcode: {
        easy:    lc.easySolved   ?? lc.easyCount   ?? 0,
        medium:  lc.mediumSolved ?? lc.mediumCount ?? 0,
        hard:    lc.hardSolved   ?? lc.hardCount   ?? 0,
        ranking: lc.ranking ?? 0,
        streak:  lc.streak  ?? 0,
      },
    },
    platforms,
    assessments: { attempts, avgScore, bestScore, avgTimeMin, sections },
  }
}

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const q        = searchParams.get("q")
    const studentId = searchParams.get("studentId")

    // ── Search mode ──────────────────────────────────────────────────────────
    if (q) {
      const all = await UserModel.findAll({ role: "student" })
      const qLower = q.toLowerCase()
      const results = all
        .filter((s: any) =>
          s._id?.toString() !== user._id?.toString() && (
            s.name?.toLowerCase().includes(qLower) ||
            s.college?.toLowerCase().includes(qLower) ||
            s.branch?.toLowerCase().includes(qLower) ||
            String(s.graduationYear ?? "").includes(qLower)
          )
        )
        .slice(0, 10)
        .map((s: any) => ({
          id: s._id?.toString(),
          name: s.name ?? "Student",
          college: s.college ?? "",
          branch: s.branch ?? "",
          graduationYear: s.graduationYear ?? null,
        }))
      return NextResponse.json({ results })
    }

    // ── Compare mode ─────────────────────────────────────────────────────────
    if (!studentId) return NextResponse.json({ error: "studentId required" }, { status: 400 })

    const [meDoc, peerDoc] = await Promise.all([
      UserModel.findById(user._id as string),
      UserModel.findById(studentId),
    ])

    if (!meDoc) return NextResponse.json({ error: "Your profile not found" }, { status: 404 })
    if (!peerDoc) return NextResponse.json({ error: "Student not found" }, { status: 404 })

    const db = await getDatabase()
    const [me, peer] = await Promise.all([
      buildProfile(meDoc, db),
      buildProfile(peerDoc, db),
    ])

    return NextResponse.json({ me, peer })
  } catch (err: any) {
    console.error("Compare error:", err)
    return NextResponse.json({ error: "Failed to load comparison" }, { status: 500 })
  }
}
