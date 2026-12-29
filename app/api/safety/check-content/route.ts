/**
 * Phase 22 — Server-Side Recruitment Safety Content Check.
 * Evaluates text against configurable scam/fee/OTP/credential warning rules.
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { evaluateRecruitmentSafety } from "@/backend/lib/recruitment-safety"
import { inspectMessageLinks } from "@/backend/lib/anti-spam"

const CheckSchema = z.object({
  text: z.string().max(10_000),
})

export async function POST(request: Request) {
  const { response } = await requireAuth()
  if (response) return response
  const raw = await request.json().catch(() => ({}))
  const parsed = CheckSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid text payload." }, { status: 400 })
  }
  const safety = evaluateRecruitmentSafety(parsed.data.text)
  const links = inspectMessageLinks(parsed.data.text)
  return NextResponse.json({ ...safety, links })
}
