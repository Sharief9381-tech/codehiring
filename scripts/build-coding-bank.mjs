>
./**
 * Builds lib/all-coding-problems.ts — a single self-contained file
 * with ALL coding problems from all bank files.
 * Run: node scripts/build-coding-bank.mjs
 */
import { readFileSync, writeFileSync } from "fs"
import { fileURLToPath } from "url"
import { dirname, join } from "path"

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, "..")

// Read all source files
const src = {
  problem:    readFileSync(join(root, "lib/problem-bank.ts"), "utf8"),
  service:    readFileSync(join(root, "lib/service-company-problems.ts"), "utf8"),
  it:         readFileSync(join(root, "lib/it-services-problems.ts"), "utf8"),
  fintech:    readFileSync(join(root, "lib/fintech-problem-bank.ts"), "utf8"),
}

// Extract content inside the exported const (between first { and last })
function extractBankContent(source) {
  // Remove imports, comments at top
  let s = source
    .replace(/^\/\*[\s\S]*?\*\//m, "")
    .replace(/^import.*$/gm, "")
    .trim()

  // Find the const declaration and get its body
  const match = s.match(/export const \w+[^=]*=\s*\{([\s\S]*)\}/)
  if (!match) return ""
  return match[1].trim()
}

const problemContent  = extractBankContent(src.problem)
const serviceContent  = extractBankContent(src.service)
const itContent       = extractBankContent(src.it)
const fintechContent  = extractBankContent(src.fintech)

// Count problems
const countProblems = (s) => (s.match(/company:|title:/g) || []).length

console.log("problem-bank:", countProblems(problemContent))
console.log("service-company-problems:", countProblems(serviceContent))
console.log("it-services-problems:", countProblems(itContent))
console.log("fintech-problem-bank:", countProblems(fintechContent))

const output = `/**
 * ALL CODING PROBLEMS — Single unified file
 * Generated from: problem-bank.ts + service-company-problems.ts +
 *                 it-services-problems.ts + fintech-problem-bank.ts
 *
 * Total: ~691 problems
 * Companies: TCS, Infosys, Wipro, Cognizant, Accenture, HCL, Tech Mahindra,
 *   Capgemini, Mphasis, Hexaware, LTIMindtree, Persistent, Cyient, Birlasoft,
 *   Sonata, Tata Elxsi, Nisum, Xoriant, Mastech, 3i Infotech, Info Edge,
 *   NIIT Tech, Flipkart, Amazon, Swiggy, Goldman Sachs, JP Morgan + general DSA
 *
 * Usage:
 *   import { ALL_CODING_PROBLEMS, getByCompany, getByDifficulty } from "@/lib/all-coding-problems"
 */

export interface ProblemExample {
  input: string
  output: string
  explanation?: string
}

export interface ProblemTestCase {
  script:   string
  expected: string
  isPublic: boolean
}

export interface CodingProblem {
  key:               string
  company?:          string
  pattern:           string
  title:             string
  difficulty:        "Easy" | "Medium" | "Hard"
  desc:              string
  examples:          ProblemExample[]
  constraints:       string[]
  functionSignature?: string
  starters:          Record<string, string>
  testCases:         ProblemTestCase[]
}

// ── Raw bank data (all 4 sources merged) ──────────────────────────────────────

const _SERVICE_PROBLEMS: Record<string, Omit<CodingProblem, "key">> = {
${serviceContent}
}

const _IT_SERVICES_PROBLEMS: Record<string, Omit<CodingProblem, "key">> = {
${itContent}
}

const _FINTECH_PROBLEMS: Record<string, Omit<CodingProblem, "key">> = {
${fintechContent}
}

const _GENERAL_PROBLEMS: Record<string, Omit<CodingProblem, "key"> & { pattern?: string }> = {
${problemContent}
}

// ── Build unified array (deduplicated by title) ───────────────────────────────

function buildAll(): CodingProblem[] {
  const seen = new Set<string>()
  const result: CodingProblem[] = []

  const add = (key: string, p: any) => {
    const t = (p.title ?? key).toLowerCase().trim()
    if (seen.has(t)) return
    seen.add(t)
    result.push({
      key,
      company:           p.company,
      pattern:           p.pattern ?? "DSA",
      title:             p.title ?? key,
      difficulty:        p.difficulty ?? "Medium",
      desc:              p.desc ?? "",
      examples:          p.examples ?? [],
      constraints:       p.constraints ?? [],
      functionSignature: p.functionSignature,
      starters:          p.starters ?? {},
      testCases:         p.testCases ?? [],
    })
  }

  for (const [k, p] of Object.entries(_SERVICE_PROBLEMS))  add(k, p)
  for (const [k, p] of Object.entries(_IT_SERVICES_PROBLEMS)) add(k, p)
  for (const [k, p] of Object.entries(_FINTECH_PROBLEMS))  add(k, p)
  for (const [k, p] of Object.entries(_GENERAL_PROBLEMS))  add(k, p)

  return result
}

let _cache: CodingProblem[] | null = null
export const ALL_CODING_PROBLEMS = (): CodingProblem[] => {
  if (!_cache) _cache = buildAll()
  return _cache
}

// ── Query helpers ─────────────────────────────────────────────────────────────

export function getByCompany(companyId: string): CodingProblem[] {
  return ALL_CODING_PROBLEMS().filter(p => p.company === companyId)
}

export function getByDifficulty(diff: "Easy" | "Medium" | "Hard"): CodingProblem[] {
  return ALL_CODING_PROBLEMS().filter(p => p.difficulty === diff)
}

export function getByPattern(pattern: string): CodingProblem[] {
  const p = pattern.toLowerCase()
  return ALL_CODING_PROBLEMS().filter(q =>
    q.pattern.toLowerCase().includes(p) || p.includes(q.pattern.toLowerCase())
  )
}

export function getRandom(count: number, options?: {
  difficulty?: "Easy" | "Medium" | "Hard"
  company?: string
}): CodingProblem[] {
  let pool = ALL_CODING_PROBLEMS()
  if (options?.difficulty) pool = pool.filter(p => p.difficulty === options.difficulty)
  if (options?.company)    pool = pool.filter(p => p.company === options.company)
  return [...pool].sort(() => Math.random() - 0.5).slice(0, count)
}

export function getStats() {
  const all = ALL_CODING_PROBLEMS()
  const byDiff   = all.reduce((a, p) => { a[p.difficulty] = (a[p.difficulty] ?? 0) + 1; return a }, {} as Record<string, number>)
  const byCompany = all.reduce((a, p) => { if (p.company) a[p.company] = (a[p.company] ?? 0) + 1; return a }, {} as Record<string, number>)
  return { total: all.length, byDiff, byCompany }
}
`

writeFileSync(join(root, "lib/all-coding-problems.ts"), output, "utf8")
console.log("\nWritten: lib/all-coding-problems.ts")
