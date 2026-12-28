/**
 * POST /api/student/smart-resume/enhance
 * Enhances a single work experience description using AI.
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { enforceResourceBudget } from "@/backend/lib/api-security-policy"
import { groqChat, isGroqAvailable } from "@/backend/lib/groq"

export async function POST(req: Request) {
  const flagRes = requireFeatureEnabled("resume_processing")
  if (flagRes) return flagRes
  const { user: _rlUser, userId, response: _rlRes } = await requireRole(["student"])
  if (_rlRes) return _rlRes
  const budget = await enforceResourceBudget({
    action: "smart-resume-enhance",
    category: "ai_request",
    userId,
    userRole: String(_rlUser.role ?? "student"),
    dailyUserLimit: 30,
    maxUserConcurrent: 2,
    maxGlobalConcurrent: 30,
    leaseTtlMs: 45_000,
  })
  if (!budget.allowed && budget.response) return budget.response
  try {
    const user = _rlUser
    if (!isGroqAvailable()) return NextResponse.json({ error: "AI service not configured" }, { status: 503 })

    const { title, company, description } = await req.json()
    if (!title || !company) return NextResponse.json({ error: "Job title and company are required" }, { status: 400 })

    const systemPrompt = `You are an expert resume writer. Rewrite the given work experience description to be:
- Strong and impactful with action verbs
- Quantified with metrics where possible (use realistic estimates if not provided)  
- ATS-optimized with relevant keywords
- 3-4 bullet points maximum
- Each bullet starting with a strong past-tense action verb

Return ONLY the enhanced description as plain text bullet points (using . character), no JSON, no explanation.`

    const userMsg = `Role: ${title} at ${company}
Current description: ${description || "Not provided - create from scratch based on the role"}`

    const enhanced = await groqChat(systemPrompt, userMsg, 400)
    return NextResponse.json({ success: true, enhanced: enhanced.trim() })
  } catch {
    return NextResponse.json({ error: "Enhancement failed" }, { status: 500 })
  } finally {
    await budget.release()
  }
}
