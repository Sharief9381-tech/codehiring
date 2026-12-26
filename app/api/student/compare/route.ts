import { NextResponse } from "next/server"
import { getCurrentUser } from "@/backend/lib/auth"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase } from "@/backend/lib/database"

const PLATFORM_URLS: Record<string, (username: string) => string> = {
  leetcode:      username => `https://leetcode.com/u/${encodeURIComponent(username)}/`,
  codeforces:    username => `https://codeforces.com/profile/${encodeURIComponent(username)}`,
  codechef:      username => `https://www.codechef.com/users/${encodeURIComponent(username)}`,
  github:        username => `https://github.com/${encodeURIComponent(username)}`,
  hackerrank:    username => `https://www.hackerrank.com/profile/${encodeURIComponent(username)}`,
  hackerearth:   username => `https://www.hackerearth.com/@${encodeURIComponent(username)}`,
  atcoder:       username => `https://atcoder.jp/users/${encodeURIComponent(username)}`,
  geeksforgeeks: username => `https://www.geeksforgeeks.org/user/${encodeURIComponent(username)}/`,
}

function safePlatformStats(platformId: string, data: any) {
  const stats = data?.stats && typeof data.stats === "object" ? data.stats : {}
  const numericStats: Record<string, number | string | boolean> = {}
  for (const [key, value] of Object.entries(stats)) {
    if (["string", "number", "boolean"].includes(typeof value) && String(key).toLowerCase() !== "username") {
      numericStats[key] = value as number | string | boolean
    }
  }
  const recent = [
    ...(Array.isArray(stats.recentAcSubmissions) ? stats.recentAcSubmissions : []),
    ...(Array.isArray(stats.submissions) ? stats.submissions.filter((s: any) => s?.verdict === "OK") : []),
  ].map((s: any) => ({
    title:      String(s.title || s.titleSlug || s.problem?.name || "Accepted submission"),
    language:   s.lang || s.language || null,
    difficulty: s.difficulty || s.problem?.rating || null,
    date:       s.timestamp || s.time || s.date || s.creationTimeSeconds || null,
  })).slice(0, 8)

  const username = typeof data?.username === "string" ? data.username : ""
  return {
    id: platformId,
    name: platformId.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase()),
    username,
    url: username ? PLATFORM_URLS[platformId.toLowerCase()]?.(username) || null : null,
    stats: numericStats,
    recentSubmissions: recent,
  }
}

// Summarises a student's CodeHiring assessment attempts. Returns null per metric when
// there is no record, so the UI can show "Not available" instead of a misleading zero.
async function buildAssessmentSummary(userId: string) {
  const empty = {
    attempts: 0,
    avgScore:   null as number | null,
    bestScore:  null as number | null,
    avgTimeMin: null as number | null,
    sections: {} as Record<string, number>,
  }
  try {
    const db = await getDatabase()
    const rows = await db.collection("assessment_history")
      .find({ userId })
      .sort({ completedAt: -1 })
      .limit(100)
      .toArray()
    if (!rows.length) return empty

    const scores = rows.map((r: any) => Number(r.overallScore)).filter(n => Number.isFinite(n))
    const times  = rows.map((r: any) => Number(r.timeTaken)).filter(n => Number.isFinite(n) && n > 0)

    const buckets: Record<string, number[]> = {}
    for (const r of rows as any[]) {
      for (const [key, value] of Object.entries(r.sectionScores || {})) {
        const n = Number(value)
        if (Number.isFinite(n)) (buckets[key.toLowerCase()] ||= []).push(n)
      }
    }
    const avg = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) / list.length)
    const sections: Record<string, number> = {}
    for (const [key, list] of Object.entries(buckets)) sections[key] = avg(list)

    // timeTaken is stored by the assessment flow; treat values above 600 as seconds, otherwise minutes.
    const avgTime = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null
    return {
      attempts:   rows.length,
      avgScore:   scores.length ? avg(scores) : null,
      bestScore:  scores.length ? Math.max(...scores.map(Math.round)) : null,
      avgTimeMin: avgTime === null ? null : Math.round(avgTime > 600 ? avgTime / 60 : avgTime),
      sections,
    }
  } catch {
    return empty
  }
}

function buildProfile(student: any) {
  const linked = student.linkedPlatforms && typeof student.linkedPlatforms === "object"
    ? student.linkedPlatforms : {}
  const platforms = Object.entries(linked)
    .filter(([, data]: [string, any]) => !!data?.username)
    .map(([id, data]: [string, any]) => safePlatformStats(id, data))

  const stats = Object.values(linked).map((data: any) => data?.stats || {})
  const sum = (keys: string[]) =>
    stats.reduce((total: number, item: any) =>
      total + keys.reduce((v, key) => v + (Number(item?.[key]) || 0), 0), 0)
  const max = (keys: string[]) =>
    stats.reduce((best: number, item: any) =>
      Math.max(best, ...keys.map(key => Number(item?.[key]) || 0)), 0)

  const leetcode = linked.leetcode?.stats || {}
  const github   = linked.github?.stats   || {}

  return {
    id:             student._id?.toString(),
    name:           student.name         || "Student",
    college:        student.collegeName  || student.collegeCode || "College not provided",
    collegeCode:    student.collegeCode  || "",
    branch:         student.branch       || "",
    degree:         student.degree       || "",
    graduationYear: student.graduationYear || null,
    location:       student.location     || "",
    bio:            student.bio          || "",
    skills:         Array.isArray(student.skills) ? student.skills : [],
    isOpenToWork:   !!student.isOpenToWork,
    joinedAt:       student.createdAt    || null,
    links: {
      github:    student.githubUrl    || null,
      linkedin:  student.linkedinUrl  || null,
      portfolio: student.portfolioUrl || null,
      twitter:   student.twitterUrl   || null,
    },
    summary: {
      problemsSolved:      sum(["totalSolved", "problemsSolved"]),
      contests:            sum(["contestsParticipated", "attendedContestsCount"]),
      highestRating:       max(["rating", "currentRating", "highestRating", "contestRating"]),
      githubContributions: Number(github.totalContributions) || 0,
      leetcode: {
        easy:    Number(leetcode.easySolved)  || 0,
        medium:  Number(leetcode.mediumSolved) || 0,
        hard:    Number(leetcode.hardSolved)  || 0,
        ranking: Number(leetcode.ranking)     || 0,
        streak:  Number(leetcode.streak)      || 0,
      },
    },
    platforms,
  }
}

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const query     = (searchParams.get("q") || "").trim().toLowerCase()
    const studentId = searchParams.get("studentId") || ""

    if (query) {
      if (query.length < 2) return NextResponse.json({ results: [] })
      const students = await UserModel.findAll({ role: "student" })
      const results = students
        .filter((student: any) => student._id?.toString() !== currentUser._id?.toString())
        .filter((student: any) =>
          [student.name, student.collegeName, student.collegeCode, student.branch, String(student.graduationYear || "")]
            .some(value => String(value || "").toLowerCase().includes(query)))
        .slice(0, 12)
        .map((student: any) => ({
          id:             student._id?.toString(),
          name:           student.name         || "Student",
          college:        student.collegeName  || student.collegeCode || "College not provided",
          branch:         student.branch       || "",
          graduationYear: student.graduationYear || null,
        }))
      return NextResponse.json({ results })
    }

    if (!/^[a-f0-9]{24}$/i.test(studentId)) {
      return NextResponse.json({ error: "A valid student selection is required" }, { status: 400 })
    }

    const [me, peer] = await Promise.all([
      UserModel.findById(currentUser._id as string),
      UserModel.findById(studentId),
    ])

    if (!me || me.role !== "student" || !peer || peer.role !== "student") {
      return NextResponse.json({ error: "Student profile not found" }, { status: 404 })
    }

    const [meAssessments, peerAssessments] = await Promise.all([
      buildAssessmentSummary(me._id!.toString()),
      buildAssessmentSummary(peer._id!.toString()),
    ])

    return NextResponse.json({
      me:   { ...buildProfile(me),   assessments: meAssessments   },
      peer: { ...buildProfile(peer), assessments: peerAssessments },
    })
  } catch (error) {
    console.error("Student comparison error:", error)
    return NextResponse.json({ error: "Unable to load student comparison" }, { status: 500 })
  }
}
