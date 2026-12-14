/**
 * scripts/seed-all-problems.ts
 *
 * Seeds ALL 720 coding problems from TOPIC_QUESTIONS into MongoDB
 * `problem_details_v8` collection with stdin-format test cases.
 *
 * Each problem is generated ONCE via AI and cached permanently.
 * After this runs, the problem-detail API never calls AI for known problems.
 *
 * Usage:
 *   npx tsx scripts/seed-all-problems.ts
 *   npx tsx scripts/seed-all-problems.ts --start 100   # resume from offset
 *   npx tsx scripts/seed-all-problems.ts --topic arrays # only one topic
 *   npx tsx scripts/seed-all-problems.ts --dry-run      # list only, no generation
 *
 * Requires: MONGODB_URI, GEMINI_API_KEY (or OPENAI_API_KEY or GROQ_API_KEY)
 */

import "dotenv/config"
import { MongoClient } from "mongodb"
import { TOPIC_QUESTIONS } from "../lib/topic-questions"

const URI = process.env.MONGODB_URI
if (!URI) { console.error("MONGODB_URI not set"); process.exit(1) }

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const getArg = (flag: string, def: string = "") => {
  const i = args.indexOf(flag); return i >= 0 ? args[i + 1] ?? def : def
}
const DRY_RUN   = args.includes("--dry-run")
const START     = parseInt(getArg("--start", "0"), 10)
const TOPIC_FILTER = getArg("--topic", "").toLowerCase()
const DELAY_MS  = 300   // ms between AI calls (Groq is fast)

// ── All problems flat ─────────────────────────────────────────────────────────
const ALL_PROBLEMS = TOPIC_QUESTIONS.flatMap(t =>
  t.questions.map(q => ({ ...q, topicLabel: t.label }))
).filter(p => !TOPIC_FILTER || p.topicLabel.toLowerCase().includes(TOPIC_FILTER))

// ── AI call ───────────────────────────────────────────────────────────────────
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"

function buildPrompt(title: string, difficulty: string, topic: string): string {
  return `Generate a complete coding problem specification for "${title}" (${difficulty}, topic: ${topic}).

Use stdin/stdout format — students write full programs that read from stdin and print to stdout.
No LeetCode-style function signatures.

REQUIREMENTS:
- inputFormat: exact stdin description  
- outputFormat: what to print
- All 5 test cases MUST have 100% correct expected outputs (verify mentally)
- stdin uses plain numbers only — no "nums=[1,2]" notation:
  * Arrays: space-separated on one line: "1 2 3 4"
  * Multiple inputs: separate lines
  * Grids: n on line 1, then n lines of space-separated values

Return ONLY valid JSON (no markdown, no text before/after):
{
  "desc": "2-3 sentence problem description. Use backticks for variable names.",
  "inputFormat": "Describe stdin exactly",
  "outputFormat": "Describe what to print",
  "constraints": ["constraint1", "constraint2", "constraint3"],
  "examples": [
    {"input": "exact stdin", "output": "exact stdout", "explanation": "brief"},
    {"input": "stdin 2", "output": "stdout 2", "explanation": "brief"}
  ],
  "pythonStarter": "# read input\\n# solve\\n# print output\\n",
  "jsStarter": "const lines = require('fs').readFileSync('/dev/stdin','utf8').trim().split('\\\\n');\\n",
  "tsStarter": "const lines = require('fs').readFileSync('/dev/stdin','utf8').trim().split('\\\\n');\\n",
  "javaStarter": "import java.util.*;\\npublic class Main {\\n    public static void main(String[] args) {\\n        Scanner sc = new Scanner(System.in);\\n    }\\n}",
  "cppStarter": "#include<bits/stdc++.h>\\nusing namespace std;\\nint main(){\\n    return 0;\\n}",
  "testCases": [
    {"stdin": "stdin1", "expected": "output1", "isPublic": true},
    {"stdin": "stdin2", "expected": "output2", "isPublic": true},
    {"stdin": "edge case", "expected": "output3", "isPublic": false},
    {"stdin": "larger", "expected": "output4", "isPublic": false},
    {"stdin": "boundary", "expected": "output5", "isPublic": false}
  ]
}`
}

async function callAI(title: string, difficulty: string, topic: string): Promise<any | null> {
  const prompt = buildPrompt(title, difficulty, topic)

  const fixStarters = (parsed: any) => {
    for (const k of ["pythonStarter","jsStarter","tsStarter","javaStarter","cppStarter"]) {
      if (typeof parsed[k] === "string") {
        parsed[k] = parsed[k].replace(/\\n/g, "\n").replace(/\\t/g, "  ")
      }
    }
    return parsed
  }

  const parseJSON = (raw: string) => {
    raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim()
    if (raw.length < 100) return null
    return fixStarters(JSON.parse(raw))
  }

  // ── 1. Groq (fastest, no daily rate limit) ────────────────────────────────
  if (process.env.GROQ_API_KEY) {
    for (const model of ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]) {
      try {
        const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature: 0.1, max_tokens: 1800 }),
          signal: AbortSignal.timeout(30000),
        })
        if (r.ok) {
          const d = await r.json()
          const msg = d.choices?.[0]?.message ?? {}
          // gpt-oss-* reasoning models: answer is in msg.reasoning when msg.content is empty
          const raw = (msg.content?.trim() || msg.reasoning?.trim() || "")
          const parsed = parseJSON(raw)
          if (parsed) return parsed
        } else if (r.status === 429) {
          await new Promise(res => setTimeout(res, 5000))
          continue
        }
      } catch { continue }
    }
  }

  // ── 2. OpenAI fallback ────────────────────────────────────────────────────
  if (process.env.OPENAI_API_KEY) {
    try {
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: prompt }], temperature: 0.1, max_tokens: 1800 }),
        signal: AbortSignal.timeout(30000),
      })
      if (r.ok) {
        const d = await r.json()
        const raw = d.choices?.[0]?.message?.content?.trim() ?? ""
        const parsed = parseJSON(raw)
        if (parsed) return parsed
      }
    } catch {}
  }

  // ── 3. Gemini (last resort — may be rate-limited) ─────────────────────────
  const geminiKeys = [
    process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
  ].filter(Boolean) as string[]

  for (const key of geminiKeys) {
    try {
      const r = await fetch(`${GEMINI_URL}?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1800, temperature: 0.1 },
        }),
        signal: AbortSignal.timeout(30000),
      })
      if (r.ok) {
        const d = await r.json()
        const raw = d.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? ""
        const parsed = parseJSON(raw)
        if (parsed) return parsed
      } else if (r.status === 429 || r.status === 403) {
        await new Promise(res => setTimeout(res, 15000))
        continue
      }
    } catch { continue }
  }

  return null
}

// ── Build problem document from AI response ───────────────────────────────────
function buildProblemDoc(title: string, difficulty: string, aiData: any) {
  const tc = (i: number) => aiData.testCases?.[i]
  return {
    title, difficulty, badge: difficulty,
    desc:         aiData.desc         ?? title,
    inputFormat:  aiData.inputFormat  ?? "Read input from stdin.",
    outputFormat: aiData.outputFormat ?? "Print the answer on a single line.",
    constraints:  Array.isArray(aiData.constraints) ? aiData.constraints : [],
    examples:     Array.isArray(aiData.examples)    ? aiData.examples    : [],
    starters: {
      Python:     aiData.pythonStarter ?? "# read input\n",
      JavaScript: aiData.jsStarter     ?? "const lines = require('fs').readFileSync('/dev/stdin','utf8').trim().split('\\n');\n",
      TypeScript: aiData.tsStarter     ?? "const lines = require('fs').readFileSync('/dev/stdin','utf8').trim().split('\\n');\n",
      Java:       aiData.javaStarter   ?? "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n    }\n}",
      "C++":      aiData.cppStarter    ?? "#include<bits/stdc++.h>\nusing namespace std;\nint main(){\n    return 0;\n}",
    },
    stdin1:    tc(0)?.stdin ?? aiData.examples?.[0]?.input ?? "",
    expected1: tc(0)?.expected ?? aiData.examples?.[0]?.output ?? "",
    public1:   tc(0)?.isPublic !== false,
    stdin2:    tc(1)?.stdin ?? aiData.examples?.[1]?.input ?? "",
    expected2: tc(1)?.expected ?? aiData.examples?.[1]?.output ?? "",
    public2:   tc(1)?.isPublic !== false,
    stdin3:    tc(2)?.stdin ?? "",
    expected3: tc(2)?.expected ?? "",
    public3:   tc(2)?.isPublic === true,
    stdin4:    tc(3)?.stdin ?? "",
    expected4: tc(3)?.expected ?? "",
    public4:   tc(3)?.isPublic === true,
    stdin5:    tc(4)?.stdin ?? "",
    expected5: tc(4)?.expected ?? "",
    public5:   tc(4)?.isPublic === true,
    static: true,
    seededAt: new Date(),
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const client = new MongoClient(URI!)
  await client.connect()
  const db  = client.db()
  const col = db.collection("problem_details_v8")

  // Create index for fast lookups
  await col.createIndex({ cacheKey: 1 }, { unique: true })

  const total  = ALL_PROBLEMS.length
  console.log(`\nTotal problems to seed: ${total}`)
  console.log(`Starting at offset: ${START}`)
  if (DRY_RUN) { console.log("DRY RUN — no DB writes"); }

  let seeded = 0, skipped = 0, failed = 0

  for (let i = START; i < total; i++) {
    const p = ALL_PROBLEMS[i]
    const cacheKey = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")

    // Check if already seeded
    const existing = await col.findOne({ cacheKey })
    if (existing?.problem?.stdin1?.trim() && existing.problem.static) {
      skipped++
      process.stdout.write(`\r  [${i+1}/${total}] ✓ skip  ${p.title.slice(0,40).padEnd(40)} | seeded:${seeded} skip:${skipped} fail:${failed}`)
      continue
    }

    if (DRY_RUN) {
      console.log(`  [${i+1}] WOULD seed: ${p.title} (${p.difficulty})`)
      continue
    }

    process.stdout.write(`\r  [${i+1}/${total}] ⟳ gen   ${p.title.slice(0,40).padEnd(40)} | seeded:${seeded} skip:${skipped} fail:${failed}`)

    const aiData = await callAI(p.title, p.difficulty, p.topicLabel)
    if (!aiData) {
      failed++
      console.log(`\n  ✗ FAILED: ${p.title}`)
    } else {
      const problem = buildProblemDoc(p.title, p.difficulty, aiData)
      await col.updateOne(
        { cacheKey },
        { $set: { cacheKey, problem } },
        { upsert: true }
      )
      seeded++
    }

    // Rate limit delay
    await new Promise(r => setTimeout(r, DELAY_MS))
  }

  console.log(`\n\nDone!`)
  console.log(`  Seeded : ${seeded}`)
  console.log(`  Skipped: ${skipped} (already in DB)`)
  console.log(`  Failed : ${failed}`)
  console.log(`\nTotal in collection: ${await col.countDocuments()}`)

  await client.close()
}

main().catch(e => { console.error(e); process.exit(1) })
