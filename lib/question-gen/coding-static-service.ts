/**
 * Coding Static Service
 * Serves coding problems from pre-built banks — NO AI.
 *
 * Banks:
 *   PROBLEM_BANK            — 396 problems (general DSA, all topics)
 *   SERVICE_PROBLEM_BANK    — 100 problems (TCS, Infosys, Wipro, Cognizant, etc.)
 *   IT_SERVICES_PROBLEMS    — 61  problems (IT services companies)
 *   FINTECH_PROBLEM_BANK    — 134 problems (Fintech/BFSI companies)
 *
 * Total: 691 coding problems with full test cases, starters, examples.
 */

import { PROBLEM_BANK }         from "@/lib/problem-bank"
import { SERVICE_PROBLEM_BANK } from "@/lib/service-company-problems"
import { FINTECH_PROBLEM_BANK } from "@/lib/fintech-problem-bank"

// IT services problems (import carefully - large file)
let IT_SERVICES_PROBLEMS_CACHE: any = null
async function getITServicesBank() {
  if (!IT_SERVICES_PROBLEMS_CACHE) {
    try {
      const m = await import("@/lib/it-services-problems")
      IT_SERVICES_PROBLEMS_CACHE = m.IT_SERVICES_PROBLEMS ?? {}
    } catch { IT_SERVICES_PROBLEMS_CACHE = {} }
  }
  return IT_SERVICES_PROBLEMS_CACHE
}

// ── Difficulty to topic map for each company ──────────────────────────────────
const COMPANY_DIFFICULTY: Record<string, "Easy" | "Medium" | "Hard"> = {
  tcs: "Easy", infosys: "Medium", wipro: "Easy", cognizant: "Easy",
  capgemini: "Medium", accenture: "Easy", hcl: "Easy", "tech-mahindra": "Easy",
  amazon: "Hard", google: "Hard", microsoft: "Medium", meta: "Hard",
  apple: "Hard", adobe: "Medium", atlassian: "Medium", salesforce: "Medium",
  flipkart: "Hard", swiggy: "Medium", zomato: "Medium", phonepe: "Hard",
  razorpay: "Medium", zoho: "Hard", freshworks: "Medium",
}

// ── Topic tags per section ────────────────────────────────────────────────────
const SECTION_TOPICS: Record<string, string[]> = {
  "basic-coding":    ["Arrays","Strings","Math","Two Pointers","Sliding Window","Hash Map"],
  "advanced-coding": ["Dynamic Programming","Graphs","Trees","Binary Search","Stack","Queue","Linked List","Greedy","Bit Manipulation"],
  "coding":          ["Arrays","Strings","Math","Two Pointers","Hash Map","Sorting","Recursion"],
}

// ── Normalize a problem to the format expected by the frontend ────────────────
function normalizeProblem(key: string, p: any, idx: number, company?: string) {
  const example = p.examples?.[0] ?? {}
  // Extract plain stdin from example input (strip variable names)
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
    title:       p.title ?? key,
    difficulty:  p.difficulty ?? "Medium",
    statement:   p.desc ?? p.statement ?? "",
    constraints: Array.isArray(p.constraints) ? p.constraints.join(", ") : (p.constraints ?? ""),
    example: {
      input:       cleanInput(example.input ?? ""),
      output:      String(example.output ?? "").trim(),
      explanation: example.explanation ?? "",
    },
    hints: [],
    topic: p.pattern ?? p.topic ?? "DSA",
    // Include full problem data for problem-editor (stdin-based test cases)
    // The prep page will use these for ProblemEditor rendering
    desc:          p.desc ?? p.statement ?? "",
    examples:      p.examples ?? [],
    starters:      p.starters ?? {},
    stdin1:        cleanInput(p.testCases?.[0]?.stdin ?? example.input ?? ""),
    expected1:     p.testCases?.[0]?.expected ?? String(example.output ?? ""),
    public1:       true,
    stdin2:        cleanInput(p.testCases?.[1]?.stdin ?? p.examples?.[1]?.input ?? ""),
    expected2:     p.testCases?.[1]?.expected ?? String(p.examples?.[1]?.output ?? ""),
    public2:       true,
    static:        true,
  }
}

// ── Shuffle ───────────────────────────────────────────────────────────────────
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ── Main function ─────────────────────────────────────────────────────────────
export async function getCodingProblems(params: {
  company:    string
  section:    string
  count:      number
  difficulty?: string
  topics?:    string[]
}): Promise<ReturnType<typeof normalizeProblem>[]> {
  const { company, section, count } = params
  const targetDiff = params.difficulty ?? COMPANY_DIFFICULTY[company] ?? "Medium"
  const targetTopics = params.topics ?? SECTION_TOPICS[section] ?? []

  // Collect all candidates from all banks
  let candidates: Array<[string, any]> = []

  // 1. Service-company bank (company-specific, highest priority)
  const serviceEntries = Object.entries(SERVICE_PROBLEM_BANK)
    .filter(([, p]: any) => p.company === company)
  candidates.push(...serviceEntries)

  // 2. IT services bank
  try {
    const itBank = await getITServicesBank()
    const itEntries = Object.entries(itBank)
      .filter(([, p]: any) => p.company === company || p.companies?.includes(company))
    candidates.push(...itEntries)
  } catch {}

  // 3. Fintech bank for fintech/BFSI companies
  const fintechEntries = Object.entries(FINTECH_PROBLEM_BANK)
    .filter(([, p]: any) => p.company === company)
  candidates.push(...fintechEntries)

  // 4. If still not enough, add from general PROBLEM_BANK filtered by difficulty/topics
  if (candidates.length < count) {
    const generalEntries = Object.entries(PROBLEM_BANK).filter(([, p]) => {
      const diffMatch = !targetDiff || p.difficulty === targetDiff || true // include all if needed
      const topicMatch = targetTopics.length === 0 ||
        targetTopics.some(t => (p.desc + p.title).toLowerCase().includes(t.toLowerCase()))
      return diffMatch
    })
    candidates.push(...generalEntries)
  }

  // 5. Final fallback: entire PROBLEM_BANK if still not enough
  if (candidates.length < count) {
    candidates.push(...Object.entries(PROBLEM_BANK))
  }

  // Deduplicate by title
  const seen = new Set<string>()
  const deduped = candidates.filter(([, p]) => {
    const t = (p.title ?? "").toLowerCase()
    if (seen.has(t)) return false
    seen.add(t)
    return true
  })

  // Sort: company-specific first, then by difficulty match
  const sorted = deduped.sort(([, a]: any, [, b]: any) => {
    const aMatch = a.company === company ? 0 : 1
    const bMatch = b.company === company ? 0 : 1
    if (aMatch !== bMatch) return aMatch - bMatch
    const aDiff = a.difficulty === targetDiff ? 0 : 1
    const bDiff = b.difficulty === targetDiff ? 0 : 1
    return aDiff - bDiff
  })

  // Shuffle within same priority tier, slice to count
  const companySpecific = shuffle(sorted.filter(([, p]: any) => p.company === company))
  const rest            = shuffle(sorted.filter(([, p]: any) => p.company !== company))
  const final           = [...companySpecific, ...rest].slice(0, count)

  return final.map(([key, p], i) => normalizeProblem(key, p, i, company))
}
