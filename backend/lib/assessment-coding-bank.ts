/**
 * Assessment Coding Bank — Unified index of all 691 coding problems
 *
 * Sources:
 *   problem-bank.ts          — 396 general DSA problems (all difficulties)
 *   service-company-problems.ts — 100 IT services company problems
 *                               (TCS, Infosys, Wipro, Cognizant, Accenture, HCL, Tech Mahindra)
 *   it-services-problems.ts  — 256 extended IT services problems
 *                               (Capgemini, Mphasis, Hexaware, LTIMindtree, etc.)
 *   fintech-problem-bank.ts  — 134 fintech/BFSI problems
 *                               (Flipkart, Amazon, Swiggy, Goldman Sachs, etc.)
 *
 * Usage:
 *   import { ALL_CODING_PROBLEMS, getProblemsForCompany, getProblemsForDifficulty } from "@/backend/lib/assessment-coding-bank"
 */

import { PROBLEM_BANK,         type StaticProblem }  from "./problem-bank"
import { SERVICE_PROBLEM_BANK }                       from "./service-company-problems"
import { FINTECH_PROBLEM_BANK }                       from "./fintech-problem-bank"
// IT_SERVICES_PROBLEM_BANK imported lazily to avoid Turbopack bundling issues

export type { StaticProblem }

export interface AssessmentProblem extends StaticProblem {
  key:        string    // unique key within the bank
  company?:   string    // company this problem is tagged to (e.g. "tcs")
  companies?: string[]  // multiple company tags
  pattern:    string    // algorithm pattern (e.g. "Hash Map", "Dynamic Programming")
  tags:       string[]  // difficulty + pattern + company
}

// ── Build a unified problem array from all sources ────────────────────────────
function buildBank(): AssessmentProblem[] {
  const problems: AssessmentProblem[] = []
  const seen = new Set<string>()

  const addProblem = (key: string, p: any) => {
    // Deduplicate by lowercase title
    const titleKey = (p.title ?? key).toLowerCase().trim()
    if (seen.has(titleKey)) return
    seen.add(titleKey)

    problems.push({
      key,
      company:   p.company,
      companies: p.companies,
      pattern:   p.pattern ?? "DSA",
      tags: [
        p.company ?? "general",
        (p.difficulty ?? "Medium").toLowerCase(),
        (p.pattern ?? "DSA").toLowerCase(),
      ],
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

  // 1. Service company problems (TCS, Infosys, Wipro, etc.) — highest specificity
  for (const [key, p] of Object.entries(SERVICE_PROBLEM_BANK)) {
    addProblem(key, p)
  }

  // 2. Fintech problems
  for (const [key, p] of Object.entries(FINTECH_PROBLEM_BANK)) {
    addProblem(key, p)
  }

  // 3. General DSA bank
  for (const [key, p] of Object.entries(PROBLEM_BANK)) {
    addProblem(key, p)
  }

  return problems
}

// ── Lazy-loaded unified bank ──────────────────────────────────────────────────
let _bank: AssessmentProblem[] | null = null

export function getAllCodingProblems(): AssessmentProblem[] {
  if (!_bank) _bank = buildBank()
  return _bank
}

// ── Also export the IT services bank loader (async due to Turbopack) ──────────
export async function getAllCodingProblemsAsync(): Promise<AssessmentProblem[]> {
  const base = getAllCodingProblems()

  try {
    const { IT_SERVICES_PROBLEM_BANK } = await import("./it-services-problems")
    const extra: AssessmentProblem[] = []
    const existingTitles = new Set(base.map(p => p.title.toLowerCase()))

    for (const [key, p] of Object.entries(IT_SERVICES_PROBLEM_BANK as any)) {
      const titleKey = ((p as any).title ?? key).toLowerCase()
      if (!existingTitles.has(titleKey)) {
        extra.push({
          key,
          company:   (p as any).company,
          pattern:   (p as any).pattern ?? "DSA",
          tags:      [(p as any).company ?? "general", ((p as any).difficulty ?? "Medium").toLowerCase()],
          ...(p as any),
        })
        existingTitles.add(titleKey)
      }
    }
    return [...base, ...extra]
  } catch {
    return base
  }
}

// ── Query helpers ─────────────────────────────────────────────────────────────

/** Get all problems for a specific company (exact match + fallback to general) */
export function getProblemsForCompany(
  companyId: string,
  difficulty?: string
): AssessmentProblem[] {
  const bank = getAllCodingProblems()
  let results = bank.filter(p =>
    p.company === companyId ||
    p.companies?.includes(companyId)
  )
  if (difficulty && results.length > 0) {
    const diffFiltered = results.filter(p => p.difficulty === difficulty)
    if (diffFiltered.length > 0) results = diffFiltered
  }
  return results
}

/** Get problems by difficulty */
export function getProblemsForDifficulty(
  difficulty: "Easy" | "Medium" | "Hard",
  count?: number
): AssessmentProblem[] {
  const bank = getAllCodingProblems()
  const filtered = bank.filter(p => p.difficulty === difficulty)
  if (!count) return filtered
  const shuffled = [...filtered].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, count)
}

/** Get problems by pattern/topic */
export function getProblemsForPattern(
  pattern: string,
  count?: number
): AssessmentProblem[] {
  const bank = getAllCodingProblems()
  const filtered = bank.filter(p =>
    p.pattern.toLowerCase().includes(pattern.toLowerCase()) ||
    pattern.toLowerCase().includes(p.pattern.toLowerCase())
  )
  if (!count) return filtered
  const shuffled = [...filtered].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, count)
}

/** Get a random selection of problems */
export function getRandomProblems(
  count: number,
  options?: { difficulty?: string; excludeCompany?: string }
): AssessmentProblem[] {
  let bank = getAllCodingProblems()
  if (options?.difficulty) {
    const filtered = bank.filter(p => p.difficulty === options.difficulty)
    if (filtered.length >= count) bank = filtered
  }
  if (options?.excludeCompany) {
    bank = bank.filter(p => p.company !== options.excludeCompany)
  }
  return [...bank].sort(() => Math.random() - 0.5).slice(0, count)
}

/** Stats */
export function getBankStats() {
  const bank = getAllCodingProblems()
  const byDiff = { Easy: 0, Medium: 0, Hard: 0 }
  const byCompany: Record<string, number> = {}
  const byPattern: Record<string, number> = {}

  for (const p of bank) {
    if (p.difficulty in byDiff) byDiff[p.difficulty as keyof typeof byDiff]++
    if (p.company) byCompany[p.company] = (byCompany[p.company] ?? 0) + 1
    byPattern[p.pattern] = (byPattern[p.pattern] ?? 0) + 1
  }

  return { total: bank.length, byDiff, byCompany, byPattern }
}
