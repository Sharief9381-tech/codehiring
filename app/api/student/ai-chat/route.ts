/**
 * POST /api/student/ai-chat
 * AI career chatbot for students - powered by Groq.
 * Maintains conversation context via messages array sent from client.
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { UserModel } from "@/backend/lib/models/user"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds } from "@/backend/lib/rate-limit-policy"
import {
  acquireConcurrencyLeases,
  releaseConcurrencyLeases,
  consumeDailyQuota,
  getDailyQuotaLimit,
} from "@/backend/lib/distributed-lease"
import { safeLogError } from "@/backend/lib/token-security"

function buildStudentContext(student: any): string {
  const lp: Record<string, any> = student.linkedPlatforms || {}
  const platformLines: string[] = []
  let totalProblems = 0, highestRating = 0, githubContributions = 0, contests = 0

  for (const [pid, data] of Object.entries(lp)) {
    if (!data || typeof data !== "object") continue
    const s = (data as any).stats
    const uname = (data as any).username || ""
    if (!s) { platformLines.push(`${pid}: @${uname} (not synced)`); continue }

    const solved  = s.totalSolved || s.problemsSolved || s.completedExercises || 0
    const rating  = s.rating || s.currentRating || s.highestRating || 0
    const easy    = s.easySolved || s.easyCount || 0
    const medium  = s.mediumSolved || s.mediumCount || 0
    const hard    = s.hardSolved || s.hardCount || 0
    const gh      = s.totalContributions || 0
    const repos   = s.publicRepos || 0
    const badges  = s.badges?.length || 0
    const score   = s.codingScore || s.score || 0
    const streak  = s.currentStreak || 0
    const rank    = s.rank || s.globalRank || ""
    const stars   = s.stars || ""
    const cntst   = s.contests?.length || s.contestsParticipated || s.attendedContestsCount || 0

    totalProblems += solved
    if (pid === "github") githubContributions = gh
    if (rating > highestRating) highestRating = rating
    contests += cntst

    let line = `${pid.charAt(0).toUpperCase()+pid.slice(1)}: @${uname}`
    if (solved) line += ` | ${solved} solved`
    if (easy || medium || hard) line += ` (Easy:${easy} Med:${medium} Hard:${hard})`
    if (rating) line += ` | Rating:${rating}${rank ? " "+rank : ""}${stars ? " "+stars : ""}`
    if (cntst) line += ` | ${cntst} contests`
    if (pid === "github") line += ` | ${gh} contributions, ${repos} repos`
    if (badges) line += ` | ${badges} badges`
    if (score) line += ` | Score:${score}`
    if (streak) line += ` | Streak:${streak}d`
    platformLines.push(line)
  }

  // Achievements
  const achievements: string[] = []
  const savedAch: any[] = student.achievements || []
  if (savedAch.length > 0) {
    achievements.push(...savedAch.slice(0, 8).map((a: any) => a.title || a))
  }

  // Resume
  const hasResume = !!(student.resumeUrl || student.resumeFile?.fileName)
  const resumeInfo = hasResume
    ? `Resume: ${student.resumeFile?.fileName || student.resumeUrl} (uploaded)`
    : "Resume: Not uploaded"

  return `=== STUDENT FULL PROFILE ===
Name: ${student.name}
Email: ${student.email}
Branch: ${student.branch || "N/A"} | Degree: ${student.degree || "B.Tech"} | Graduation: ${student.graduationYear || "N/A"}
College: ${student.collegeName || student.collegeCode || "N/A"} (Code: ${student.collegeCode || "N/A"})
Roll No: ${student.rollNumber || "N/A"} | Location: ${student.location || "N/A"}
Bio: ${student.bio || "Not provided"}

Skills: ${(student.skills || []).join(", ") || "None listed"}
LinkedIn: ${student.linkedinUrl ? student.linkedinUrl : "Not added"}
GitHub URL: ${student.githubUrl || "Not added"}
Portfolio: ${student.portfolioUrl || "Not added"}
${resumeInfo}

Open to Work: ${student.isOpenToWork ? "YES" : "No"}
Placement Status: ${student.placementStatus || "searching"}

=== CODING STATS (${platformLines.length} platforms) ===
Total Problems Solved: ${totalProblems}
Highest Rating: ${highestRating || "N/A"}
GitHub Contributions: ${githubContributions}
Total Contests: ${contests}

Per Platform:
${platformLines.map(l => "  . " + l).join("\n") || "  No platforms connected"}

${achievements.length > 0 ? `=== ACHIEVEMENTS ===\n${achievements.map(a => "  ?? " + a).join("\n")}` : ""}

=== SMART RESUME AI ANALYSIS ===
${student.smartResume?.analysis ? `ATS Score: ${student.smartResume.analysis.atsScore}/100
Recommended Roles: ${(student.smartResume.analysis.recommendedRoles || []).join(", ")}
Skills Found: ${(student.smartResume.analysis.skillsFound || []).slice(0, 8).join(", ")}` : "Not analysed yet"}
`
}

export async function POST(request: Request) {
  const flagRes = requireFeatureEnabled("ai_features")
  if (flagRes) return flagRes
  try {
    const { user, userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const policy = getRateLimitPolicy("ai_request")
    const rl = await rateLimitDistributed(userId, "ai-chat", policy.limit, policy.windowMs, {
      failClosed: policy.failClosed,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: rl.unavailable ? "Service temporarily unavailable." : "Too many AI requests. Please wait before sending more." },
        {
          status: rl.unavailable ? 503 : 429,
          headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
        },
      )
    }

    // Daily AI usage quota per user
    const aiQuota = await consumeDailyQuota(userId, "ai_chat", getDailyQuotaLimit("ai_chat", 100))
    if (!aiQuota.allowed) {
      return NextResponse.json(
        { error: aiQuota.unavailable ? "AI service temporarily unavailable." : "Daily AI chat limit reached. Please try again tomorrow." },
        { status: aiQuota.unavailable ? 503 : 429 },
      )
    }

    // Distributed expiring concurrency lease (user + global)
    const lease = await acquireConcurrencyLeases(
      [
        { name: `ai-chat:user:${userId}`, maxConcurrent: 2 },
        { name: "ai-chat:global", maxConcurrent: 50 },
      ],
      45_000,
    )
    if (!lease.acquired) {
      return NextResponse.json(
        { error: lease.unavailable ? "AI service temporarily unavailable." : "Too many simultaneous AI requests. Please wait a moment." },
        { status: lease.unavailable ? 503 : 429, headers: lease.unavailable ? undefined : { "Retry-After": "2" } },
      )
    }

    try {
      const groqKey = process.env.GROQ_API_KEY
    const openaiKey = process.env.OPENAI_API_KEY
    if (!groqKey && !openaiKey) {
      return NextResponse.json({ error: "AI not configured" }, { status: 503 })
    }

    const body = await request.json().catch(() => ({}))
    const message = typeof body?.message === "string" ? body.message.trim() : ""
    const history = Array.isArray(body?.history) ? body.history : []
    if (!message) return NextResponse.json({ error: "Message required" }, { status: 400 })
    if (message.length > 4000) return NextResponse.json({ error: "Message exceeds maximum length of 4000 characters." }, { status: 413 })

    const student = await UserModel.findById(user._id as string).catch(() => null)
    // Trim context to avoid token limit issues
    const rawContext = student ? buildStudentContext(student) : ""
    const studentContext = rawContext.length > 3000 ? rawContext.slice(0, 3000) + "\n[context trimmed]" : rawContext

    const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
    const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions"

    const systemPrompt = `You are CodeHiring AI - a smart, data-driven career advisor for software engineering students in India.
You have access to the student's profile including platform stats, skills, achievements, and placement status.

RESPONSE RULES:
- Be concise and focused � answer the specific question asked, don't dump everything you know
- Use bullet points (- item) for lists, **bold** for key terms
- Use ### for section headers only when the answer genuinely needs sections
- Keep answers under 300 words unless the user explicitly asks for a detailed plan
- Be direct and actionable � every point should be something the student can do today
- Use the student's actual stats when relevant (e.g. their LeetCode count, rating, etc.)

${studentContext}`

    const messages = [
      { role: "system", content: systemPrompt },
      ...history.slice(-8),
      { role: "user", content: message },
    ]

    // Try Groq first, fall back to OpenAI
    let reply = ""

    if (groqKey) {
      try {
        const res = await fetch(GROQ_API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${groqKey}` },
          body: JSON.stringify({ model: "openai/gpt-oss-20b", messages, max_tokens: 600, temperature: 0.7 }),
          signal: AbortSignal.timeout(20000),
        })
        if (res.ok) {
          const data = await res.json()
          reply = data.choices?.[0]?.message?.content ?? ""
        } else {
          safeLogError(`ai-chat:groq:${res.status}`, new Error("UpstreamAIError"))
        }
      } catch (e) {
        safeLogError("ai-chat:groq", e)
      }
    }

    if (!reply && openaiKey) {
      try {
        const res = await fetch(OPENAI_API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${openaiKey}` },
          body: JSON.stringify({ model: "gpt-4o-mini", messages, max_tokens: 600, temperature: 0.7 }),
          signal: AbortSignal.timeout(20000),
        })
        if (res.ok) {
          const data = await res.json()
          reply = data.choices?.[0]?.message?.content ?? ""
        }
      } catch (e) {
        console.error("OpenAI fetch failed:", e)
      }
    }

    if (!reply) {
      return NextResponse.json({ error: "AI temporarily unavailable" }, { status: 503 })
    }

    return NextResponse.json({ reply })
    } finally {
      await releaseConcurrencyLeases(lease.leaseIds)
    }
  } catch (error) {
    console.error("AI chat error:", error)
    return NextResponse.json({ error: "AI temporarily unavailable" }, { status: 500 })
  }
}
