/**
 * Coding Static Service
 * Serves coding problems from the unified assessment-coding-bank.
 * Total: 691 problems, zero AI.
 */

import {
  getAllCodingProblemsAsync,
  getProblemsForCompany,
  type AssessmentProblem,
} from "@/lib/assessment-coding-bank"

// ── Difficulty mapping per company ────────────────────────────────────────────
const COMPANY_DIFFICULTY: Record<string, "Easy" | "Medium" | "Hard"> = {
  tcs: "Easy", infosys: "Medium", wipro: "Easy", cognizant: "Easy",
  capgemini: "Medium", accenture: "Easy", hcl: "Easy", "tech-mahindra": "Easy",
  mphasis: "Medium", hexaware: "Easy", ltimindtree: "Medium", zensar: "Easy",
  persistent: "Medium", cyient: "Medium", birlasoft: "Easy",
  amazon: "Hard", google: "Hard", microsoft: "Medium", meta: "Hard",
  apple: "Hard", adobe: "Medium", atlassian: "Medium", salesforce: "Medium",
  qualcomm: "Hard", nvidia: "Hard", intel: "Hard", cisco: "Medium",
  flipkart: "Hard", swiggy: "Medium", zomato: "Medium", phonepe: "Hard",
  razorpay: "Medium", zoho: "Hard", freshworks: "Medium", dream11: "Medium",
  "jpmorgan": "Hard", "goldman-sachs": "Hard", "morgan-stanley": "Hard",
}

// ── Normalize a problem to assessment format ──────────────────────────────────
function normalize(p: AssessmentProblem, idx: number) {
  const example = p.examples?.[0] ?? {}

  const cleanInput = (s: string): string => {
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

  return {
    id:          idx + 1,
    title:       p.title,
    difficulty:  p.difficulty,
    statement:   p.desc,
    constraints: Array.isArray(p.constraints) ? p.constraints.join(", ") : (p.constraints ?? ""),
    example: {
      input:       cleanInput(example.input ?? ""),
      output:      String(example.output ?? "").trim(),
      explanation: example.explanation ?? "",
    },
    hints: [],
    topic: p.pattern,
    // Extra fields for problem-editor
    desc:          p.desc,
    examples:      p.examples ?? [],
    starters:      p.starters ?? {},
    stdin1:        cleanInput(p.testCases?.[0] ? "" : (example.input ?? "")),
    expected1:     p.testCases?.[0]?.expected ?? String(example.output ?? ""),
    public1:       true,
    stdin2:        cleanInput(p.examples?.[1]?.input ?? ""),
    expected2:     String(p.examples?.[1]?.output ?? ""),
    public2:       true,
    static:        true,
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

// ── Main export ───────────────────────────────────────────────────────────────
export async function getCodingProblems(params: {
  company:     string
  section:     string
  count:       number
  difficulty?: string
  topics?:     string[]
}): Promise<ReturnType<typeof normalize>[]> {
  const { company, section, count } = params
  const targetDiff = (params.difficulty ?? COMPANY_DIFFICULTY[company] ?? "Medium") as "Easy" | "Medium" | "Hard"

  // Get full bank (includes IT services bank)
  const allProblems = await getAllCodingProblemsAsync()

  // Company-specific problems first
  const companySpecific = shuffle(allProblems.filter(p => p.company === company))

  // For advanced-coding: prefer Medium/Hard; for basic-coding: prefer Easy
  const isAdvanced = section === "advanced-coding"
  const restByDiff = shuffle(allProblems.filter(p => {
    if (p.company === company) return false // already in companySpecific
    if (isAdvanced) return p.difficulty === "Hard" || p.difficulty === "Medium"
    return p.difficulty === "Easy" || p.difficulty === "Medium"
  }))

  // Fallback: everything else
  const restAll = shuffle(allProblems.filter(p =>
    p.company !== company &&
    !restByDiff.find(r => r.title === p.title)
  ))

  const ordered = [...companySpecific, ...restByDiff, ...restAll]

  // Deduplicate by title
  const seen = new Set<string>()
  const deduped = ordered.filter(p => {
    const k = p.title.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })

  return deduped.slice(0, count).map((p, i) => normalize(p, i))
}
