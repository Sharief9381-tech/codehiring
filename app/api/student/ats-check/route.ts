/**
 * POST /api/student/ats-check
 *
 * Accepts a resume file (PDF, DOC, DOCX, TXT – max 5 MB) as multipart form data.
 * Uses Gemini (gemini-3.8-flash) exclusively for ATS analysis, rotating across
 * all GEMINI_API_KEY env vars to handle rate limits.
 * Does NOT save anything to the user record.
 */
import { NextResponse } from "next/server"
import { requireAuth } from "@/backend/lib/auth-guards"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { getCurrentUser } from "@/backend/lib/auth"

const ALLOWED_EXTS = ["pdf", "doc", "docx", "txt"]
const MAX_BYTES    = 5 * 1024 * 1024

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent"

// ── PDF text extraction ───────────────────────────────────────────────────────
// Two-pass approach: first try to extract text from PDF stream objects,
// then fall back to any printable ASCII run >= 4 chars.
function extractPDFText(buf: Buffer): string {
  const str = buf.toString("latin1")

  // Pass 1 — extract BT…ET text blocks (proper PDF text operators)
  const blocks: string[] = []
  const btRe = /BT([\s\S]*?)ET/g
  let m: RegExpExecArray | null
  while ((m = btRe.exec(str)) !== null) {
    // Tj / TJ operators carry the actual text
    const block = m[1]
    const tjRe  = /\(([^)]*)\)\s*Tj/g
    const tjArr: string[] = []
    let tj: RegExpExecArray | null
    while ((tj = tjRe.exec(block)) !== null) {
      tjArr.push(tj[1].replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))))
    }
    // TJ arrays  [ (text) n (text) n … ] TJ
    const tjArrRe = /\[([^\]]*)\]\s*TJ/g
    let tja: RegExpExecArray | null
    while ((tja = tjArrRe.exec(block)) !== null) {
      const inner = tja[1]
      const pRe   = /\(([^)]*)\)/g
      let p: RegExpExecArray | null
      while ((p = pRe.exec(inner)) !== null) {
        tjArr.push(p[1])
      }
    }
    if (tjArr.length) blocks.push(tjArr.join(" "))
  }

  if (blocks.length > 0) {
    return blocks.join("\n").replace(/\s{2,}/g, " ").trim()
  }

  // Pass 2 — raw printable ASCII runs (catches some older PDF encodings)
  const runs = str.match(/[\x20-\x7E]{4,}/g) ?? []
  return runs
    .filter(r => /[a-zA-Z]{2,}/.test(r)) // keep only runs with at least 2 letters
    .join(" ")
    .replace(/\s{2,}/g, " ")
    .trim()
}

function cleanText(t: string): string {
  return t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ").replace(/\s{2,}/g, " ").trim()
}

function extractText(buf: Buffer, ext: string): string {
  if (ext === "pdf")  return extractPDFText(buf)
  if (ext === "txt")  return buf.toString("utf-8")
  // DOC/DOCX: attempt UTF-8 first, fall back to ASCII runs
  try {
    const utf8 = cleanText(buf.toString("utf-8"))
    if (utf8.length > 50) return utf8
  } catch {}
  const runs = buf.toString("latin1").match(/[\x20-\x7E]{4,}/g) ?? []
  return runs.filter(r => /[a-zA-Z]{2,}/.test(r)).join(" ").replace(/\s{2,}/g, " ").trim()
}

// ── Gemini-only call, rotates across all keys ─────────────────────────────────
async function callGemini(prompt: string): Promise<string> {
  const keys = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
  ].filter(Boolean) as string[]

  if (keys.length === 0) {
    throw new Error(
      "No Gemini API key configured. Add GEMINI_API_KEY to your environment variables.",
    )
  }

  const errors: string[] = []

  for (const key of keys) {
    try {
      const res = await fetch(`${GEMINI_URL}?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1500, temperature: 0.3 },
        }),
        signal: AbortSignal.timeout(30000),
      })

      if (res.ok) {
        const d = await res.json()
        const t = d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? ""
        if (t) return t
        // Empty candidates — try next key
        errors.push(`Key ...${key.slice(-6)}: empty response`)
        continue
      }

      const body = await res.text().catch(() => "")
      errors.push(`Key ...${key.slice(-6)}: HTTP ${res.status} — ${body.slice(0, 120)}`)

      // 429 quota / 403 invalid — try next key
      if (res.status === 429 || res.status === 403) continue

      // Any other non-ok status — still try next key
    } catch (err: any) {
      errors.push(`Key ...${key.slice(-6)}: ${err?.message ?? String(err)}`)
    }
  }

  throw new Error(`All Gemini keys failed:\n${errors.join("\n")}`)
}

// ── Handler ───────────────────────────────────────────────────────────────────
export async function POST(request: Request) {
  const { user: _rlUser, response: _rlRes } = await requireAuth()
  if (_rlRes) return _rlRes
  const _rl = await rateLimitDistributed(_rlUser._id?.toString() || getIP(request), "ats-check", 15, 60000)
  if (!_rl.allowed) return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 })
  try {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })

    const hasGemini = !!(
      process.env.GEMINI_API_KEY   || process.env.GOOGLE_API_KEY   ||
      process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY_3 ||
      process.env.GEMINI_API_KEY_4
    )
    if (!hasGemini) {
      return NextResponse.json(
        { error: "Gemini API key not configured. Add GEMINI_API_KEY to your environment." },
        { status: 503 },
      )
    }

    // Parse multipart form
    let formData: FormData
    try {
      formData = await request.formData()
    } catch (e: any) {
      return NextResponse.json(
        { error: `Could not parse upload: ${e?.message ?? "invalid form data"}` },
        { status: 400 },
      )
    }

    const file = formData.get("file") as File | null
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 })

    const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
    if (!ALLOWED_EXTS.includes(ext)) {
      return NextResponse.json(
        { error: "Only PDF, DOC, DOCX, or TXT files are supported" },
        { status: 400 },
      )
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large — max 5 MB" }, { status: 400 })
    }

    // Extract text
    const arrayBuffer = await file.arrayBuffer()
    const buf         = Buffer.from(arrayBuffer)
    const rawText     = extractText(buf, ext).slice(0, 5000)

    if (rawText.trim().length < 30) {
      return NextResponse.json(
        {
          error:
            ext === "pdf"
              ? "Could not extract text from this PDF — it may be image-based or scanned. Try saving it as a text-based PDF or export as TXT."
              : "Could not read enough text from this file. Try a plain-text (.txt) or standard PDF resume.",
        },
        { status: 422 },
      )
    }

    const prompt = `You are an ATS (Applicant Tracking System) expert and senior technical recruiter.
Analyse the resume text below for a Software Development Engineer (SDE) role in India.
Return ONLY valid JSON — no markdown fences, no explanation text, just the raw JSON object.

{
  "atsScore": <integer 0-100>,
  "atsReason": "2-sentence explanation citing specific missing/present keywords",
  "overallScore": <integer 0-100>,
  "overallReason": "2-sentence holistic assessment",
  "keywords": {
    "found": ["keyword1", "keyword2"],
    "missing": ["keyword1", "keyword2", "keyword3"]
  },
  "quickWins": [
    { "action": "Specific 1-line fix", "impact": "high" },
    { "action": "Specific 1-line fix", "impact": "medium" },
    { "action": "Specific 1-line fix", "impact": "low" }
  ]
}

RESUME TEXT:
${rawText}`

    let raw: string
    try {
      raw = await callGemini(prompt)
    } catch (aiErr: any) {
      console.error("[ATS] Gemini failed:", aiErr?.message)

      // Gemini unavailable — fall back to Groq
      const groqKey = process.env.GROQ_API_KEY
      if (!groqKey) {
        return NextResponse.json(
          { error: "AI unavailable: Gemini is under high demand and no fallback is configured. Please try again in a minute." },
          { status: 503 },
        )
      }

      try {
        const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${groqKey}` },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: prompt }],
            temperature: 0.3,
            max_tokens: 1500,
          }),
          signal: AbortSignal.timeout(30000),
        })
        if (!groqRes.ok) {
          const errText = await groqRes.text().catch(() => "")
          return NextResponse.json(
            { error: `AI unavailable: Gemini overloaded and Groq returned ${groqRes.status}. Please try again shortly.` },
            { status: 503 },
          )
        }
        const groqData = await groqRes.json()
        raw = groqData.choices?.[0]?.message?.content?.trim() ?? ""
        if (!raw) {
          return NextResponse.json(
            { error: "AI unavailable: both Gemini and Groq returned empty responses. Please try again." },
            { status: 503 },
          )
        }
      } catch (groqErr: any) {
        return NextResponse.json(
          { error: `AI unavailable: Gemini overloaded, Groq also failed (${groqErr?.message ?? "timeout"}). Please try again in a minute.` },
          { status: 503 },
        )
      }
    }

    // Strip markdown fences if Gemini wrapped the JSON anyway
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/i, "")
      .trim()

    const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.error("[ATS] No JSON in Gemini response:", raw.slice(0, 300))
      return NextResponse.json(
        { error: "AI returned an unexpected format. Please try again." },
        { status: 500 },
      )
    }

    let result: any
    try {
      result = JSON.parse(jsonMatch[0])
    } catch (parseErr: any) {
      console.error("[ATS] JSON parse error:", parseErr?.message, "raw:", jsonMatch[0].slice(0, 200))
      return NextResponse.json(
        { error: "AI response could not be parsed. Please try again." },
        { status: 500 },
      )
    }

    // Sanitise and normalise
    result.atsScore     = Math.min(100, Math.max(0, Number(result.atsScore)     || 0))
    result.overallScore = Math.min(100, Math.max(0, Number(result.overallScore) || 0))
    result.atsReason    = result.atsReason    || ""
    result.overallReason = result.overallReason || ""
    result.keywords     = {
      found:   Array.isArray(result.keywords?.found)   ? result.keywords.found   : [],
      missing: Array.isArray(result.keywords?.missing) ? result.keywords.missing : [],
    }
    result.quickWins = Array.isArray(result.quickWins) ? result.quickWins.slice(0, 5) : []

    return NextResponse.json({ success: true, ...result })
  } catch (err: any) {
    console.error("[ATS] Unexpected error:", err?.message ?? err)
    return NextResponse.json(
      { error: err?.message ?? "ATS analysis failed unexpectedly" },
      { status: 500 },
    )
  }
}
