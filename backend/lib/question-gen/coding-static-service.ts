/**
 * Coding Static Service
 * Serves coding problems from lib/all-coding-problems.ts
 * Single file, zero AI, zero imports from other bank files.
 */

import { ALL_CODING_PROBLEMS, type CodingProblem } from "@/backend/lib/all-coding-problems"

const COMPANY_DIFFICULTY: Record<string, "Easy" | "Medium" | "Hard"> = {
  tcs:"Easy", infosys:"Medium", wipro:"Easy", cognizant:"Easy",
  capgemini:"Medium", accenture:"Easy", hcl:"Easy", "tech-mahindra":"Easy",
  mphasis:"Medium", hexaware:"Easy", ltimindtree:"Medium", zensar:"Easy",
  persistent:"Medium", cyient:"Medium", birlasoft:"Easy",
  amazon:"Hard", google:"Hard", microsoft:"Medium", meta:"Hard",
  apple:"Hard", adobe:"Medium", atlassian:"Medium", salesforce:"Medium",
  qualcomm:"Hard", nvidia:"Hard", intel:"Hard", cisco:"Medium",
  flipkart:"Hard", swiggy:"Medium", zomato:"Medium", phonepe:"Hard",
  razorpay:"Medium", zoho:"Hard", freshworks:"Medium",
  jpmorgan:"Hard", "goldman-sachs":"Hard", "morgan-stanley":"Hard",
}

function cleanStdin(s: string): string {
  if (!s) return ""
  if (/^[\d\s\-+.\n]+$/.test(s.trim())) return s.trim()
  const arrays = s.match(/\[([^\]]*)\]/g)
  const parts: string[] = []
  if (arrays) {
    for (const arr of arrays) {
      const nums = arr.replace(/[\[\]]/g, "").split(",").map((x: string) => x.trim()).filter(Boolean)
      parts.push(nums.join(" "))
    }
  }
  const standalones = s.replace(/\[([^\]]*)\]/g, "").match(/-?\d+(\.\d+)?/g)
  if (standalones) parts.push(...standalones)
  return parts.length > 0 ? parts.join("\n").trim() : s.trim()
}

function normalize(p: CodingProblem, idx: number) {
  const ex = p.examples?.[0] ?? {}
  return {
    id:          idx + 1,
    title:       p.title,
    difficulty:  p.difficulty,
    statement:   p.desc,
    constraints: Array.isArray(p.constraints) ? p.constraints.join(", ") : (p.constraints ?? ""),
    example: {
      input:       cleanStdin(ex.input ?? ""),
      output:      String(ex.output ?? "").trim(),
      explanation: ex.explanation ?? "",
    },
    hints:     [],
    topic:     p.pattern,
    desc:      p.desc,
    examples:  p.examples ?? [],
    starters:  p.starters ?? {},
    stdin1:    cleanStdin(p.testCases?.[0] ? "" : (ex.input ?? "")),
    expected1: p.testCases?.[0]?.expected ?? String(ex.output ?? ""),
    public1:   true,
    stdin2:    cleanStdin(p.examples?.[1]?.input ?? ""),
    expected2: String(p.examples?.[1]?.output ?? ""),
    public2:   true,
    static:    true,
  }
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function getCodingProblems(params: {
  company:     string
  section:     string
  count:       number
  difficulty?: string
  topics?:     string[]
}): ReturnType<typeof normalize>[] {
  const { company, section, count } = params
  const isAdvanced = section === "advanced-coding"

  const all = ALL_CODING_PROBLEMS()

  const companySpecific = shuffle(all.filter(p => p.company === company))
  const byDiff = shuffle(all.filter(p => {
    if (p.company === company) return false
    return isAdvanced
      ? p.difficulty === "Hard" || p.difficulty === "Medium"
      : p.difficulty === "Easy" || p.difficulty === "Medium"
  }))
  const rest = shuffle(all.filter(p =>
    p.company !== company && !byDiff.find(r => r.title === p.title)
  ))

  const seen = new Set<string>()
  const ordered = [...companySpecific, ...byDiff, ...rest].filter(p => {
    const k = p.title.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })

  return ordered.slice(0, count).map((p, i) => normalize(p, i))
}
