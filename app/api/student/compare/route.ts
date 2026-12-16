import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth"
import { UserModel } from "@/lib/models/user"

const PLATFORM_URLS: Record<string, (username: string) => string> = {
  leetcode: username => `https://leetcode.com/u/${encodeURIComponent(username)}/`,
  codeforces: username => `https://codeforces.com/profile/${encodeURIComponent(username)}`,
  codechef: username => `https://www.codechef.com/users/${encodeURIComponent(username)}`,
  github: username => `https://github.com/${encodeURIComponent(username)}`,
  hackerrank: username => `https://www.hackerrank.com/profile/${encodeURIComponent(username)}`,
  hackerearth: username => `https://www.hackerearth.com/@${encodeURIComponent(username)}`,
  atcoder: username => `https://atcoder.jp/users/${encodeURIComponent(username)}`,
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
    title: String(s.title || s.titleSlug || s.problem?.name || "Accepted submission"),
    language: s.lang || s.language || null,
    difficulty: s.difficulty || s.problem?.rating || null,
    date: s.timestamp || s.time || s.date || s.creationTimeSeconds || null,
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

function buildProfile(student: any) {
  const linked = student.linkedPlatforms && typeof student.linkedPlatforms === "object" ? student.linkedPlatforms : {}
  const platforms = Object.entries(linked)
    .filter(([, data]: [string, any]) => !!data?.username)
    .map(([id, data]: [string, any]) => safePlatformStats(id, data))
  const stats = Object.values(linked).map((data: any) => data?.stats || {})
  const sum = (keys: string[]) => stats.reduce((total: number, item: any) => total + keys.reduce((v, key) => v + (Number(item?.[key]) || 0), 0), 0)
  const max = (keys: string[]) => stats.reduce((best: number, item: any) => Math.max(best, ...keys.map(key => Number(item?.[key]) || 0)), 0)
  const leetcode = linked.leetcode?.stats || {}
  const github = linked.github?.stats || {}
  return {
    id: student._id?.toString(),
    name: student.name || "Student",
    college: student.collegeName || student.collegeCode || "College not provided",
    collegeCode: student.collegeCode || "",
    branch: student.branch || "",
    degree: student.degree || "",
    graduationYear: student.graduationYear || null,
    location: student.location || "",
    bio: student.bio || "",
    skills: Array.isArray(student.skills) ? student.skills : [],
    isOpenToWork: !!student.isOpenToWork,
    joinedAt: student.createdAt || null,
    links: {
      github: student.githubUrl || null,
      linkedin: student.linkedinUrl || null,
      portfolio: student.portfolioUrl || null,
      twitter: student.twitterUrl || null,
    },
    summary: {
      problemsSolved: sum(["totalSolved", "problemsSolved"]),
      contests: sum(["contestsParticipated", "attendedContestsCount"]),
      highestRating: max(["rating", "currentRating", "highestRating", "contestRating"]),
      githubContributions: Number(github.totalContributions) || 0,
      leetcode: {
        easy: Number(leetcode.easySolved) || 0,
        medium: Number(leetcode.mediumSolved) || 0,
        hard: Number(leetcode.hardSolved) || 0,
        ranking: Number(leetcode.ranking) || 0,
        streak: Number(leetcode.streak) || 0,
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
    const query = (searchParams.get("q") || "").trim().toLowerCase()
    const studentId = searchParams.get("studentId") || ""

    if (query) {
      if (query.length < 2) return NextResponse.json({ results: [] })
      const students = await UserModel.findAll({ role: "student" })
      const results = students
        .filter((student: any) => student._id?.toString() !== currentUser._id?.toString())
        .filter((student: any) => [student.name, student.collegeName, student.collegeCode, student.branch, String(student.graduationYear || "")]
          .some(value => String(value || "").toLowerCase().includes(query)))
        .slice(0, 12)
        .map((student: any) => ({
          id: student._id?.toString(),
          name: student.name || "Student",
          college: student.collegeName || student.collegeCode || "College not provided",
          branch: student.branch || "",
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
    return NextResponse.json({ me: buildProfile(me), peer: buildProfile(peer) })
  } catch (error) {
    console.error("Student comparison error:", error)
    return NextResponse.json({ error: "Unable to load student comparison" }, { status: 500 })
  }
}
