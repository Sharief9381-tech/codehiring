/**
 * POST /api/student/generate-assessment
 *
 * MCQ sections (quantitative, advanced-aptitude, verbal, logical):
 *   → Served directly from static question banks (2303 + 2000 + 901 questions)
 *   → NO AI used — fast, reliable, no cost
 *
 * Coding sections (basic-coding, advanced-coding, coding):
 *   → AI generated via CodeHiring QGen pipeline (OpenAI → Groq fallback)
 *
 * Body: {
 *   company:    string   — company id e.g. "tcs"
 *   section:    string   — section id e.g. "quantitative"
 *   count:      number   — number of questions
 *   topics?:    string[] — topic overrides from live pattern
 *   difficulty? string   — difficulty override
 * }
 */

import { NextResponse }              from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { ALL_COMPANIES }             from "@/backend/lib/companies-data"
import { getCompanyPatternSections } from "@/backend/lib/rag/pattern-search"
import { getStaticQuestions, isStaticSection } from "@/backend/lib/question-gen/static-service"
import { getCodingProblems }         from "@/backend/lib/question-gen/coding-static-service"
import { getCompanyQuestions, hasCompanyQuestions } from "@/backend/lib/company-question-bank"

// ── Exact test formats per company (sections + question counts) ───────────────
// Based on real exam patterns from FALLBACK_PATTERNS in company-pattern.ts
const COMPANY_FORMATS: Record<string, Record<string, { count: number; topics: string[]; difficulty: string }>> = {
  tcs: {
    "quantitative":     { count:20, difficulty:"Medium",     topics:["Percentages","Time & Work","Speed & Distance","Profit & Loss","Number Series","Probability","Simple Interest"] },
    "advanced-aptitude":{ count:30, difficulty:"Medium",     topics:["Syllogisms","Blood Relations","Seating Arrangement","Coding-Decoding","Puzzles","Series","Directions"] },
    "advanced-coding":  { count:3,  difficulty:"Medium",     topics:["Array Manipulation","String Operations","Hash Map","Greedy","Sorting","Binary Search"] },
  },
  infosys: {
    "quantitative":     { count:15, difficulty:"Medium",     topics:["Ratios","Averages","Mixtures","Algebra","Geometry","Probability"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",     topics:["Puzzles","Series","Directions","Analogy","Data Interpretation"] },
    "verbal":           { count:20, difficulty:"Easy-Medium", topics:["Reading Comprehension","Grammar","Vocabulary","Error Detection"] },
    "advanced-coding":  { count:2,  difficulty:"Medium",     topics:["Arrays","Strings","Sorting","DP","Recursion","Trees","Hash Map"] },
  },
  wipro: {
    "quantitative":     { count:16, difficulty:"Easy-Medium", topics:["Percentages","SI/CI","Mensuration","Time & Distance","Permutation & Combination"] },
    "advanced-aptitude":{ count:14, difficulty:"Easy-Medium", topics:["Statement & Assumption","Course of Action","Analogy","Series","Directions"] },
    "verbal":           { count:9,  difficulty:"Easy",        topics:["Grammar","Vocabulary","Reading Comprehension","Error Detection"] },
    "advanced-coding":  { count:1,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Math","Sorting"] },
  },
  cognizant: {
    "quantitative":     { count:24, difficulty:"Easy-Medium", topics:["Arithmetic","Algebra","Data Interpretation","Logical Reasoning","Grammar"] },
    "advanced-aptitude":{ count:20, difficulty:"Easy-Medium", topics:["C Programming","OOP","Data Structures","DBMS","OS"] },
    "advanced-coding":  { count:2,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Sorting","Hash Map","Basic DP"] },
  },
  capgemini: {
    "quantitative":     { count:16, difficulty:"Medium",     topics:["Number System","Averages","Time & Work","Mensuration","Algebra"] },
    "advanced-aptitude":{ count:10, difficulty:"Medium",     topics:["Syllogisms","Series","Analogy","Puzzles"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Fill in the Blanks","Error Detection","Reading Comprehension"] },
    "basic-coding":     { count:5,  difficulty:"Easy",        topics:["Algorithm Tracing","Code Completion","Array Logic"] },
    "advanced-coding":  { count:1,  difficulty:"Medium",     topics:["Binary Search","Sorting","Hash Map","Stack","Two Pointers"] },
  },
  accenture: {
    "quantitative":     { count:90, difficulty:"Medium",     topics:["Data Interpretation","Number System","Profit & Loss","Percentages","Syllogisms","Puzzles","Reading Comprehension"] },
    "advanced-coding":  { count:2,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Loops","Sorting","Hash Map","Basic DP"] },
  },
  hcl: {
    "quantitative":     { count:15, difficulty:"Easy-Medium", topics:["Percentages","Time & Work","Speed & Distance","Averages","Number Series","Simple Interest","Profit & Loss"] },
    "advanced-aptitude":{ count:15, difficulty:"Easy-Medium", topics:["Blood Relations","Directions","Coding-Decoding","Series","Analogies","Statement & Conclusion","Syllogisms"] },
    "verbal":           { count:15, difficulty:"Easy",        topics:["Vocabulary","Reading Comprehension","Error Detection","Sentence Improvement","Idioms & Phrases"] },
    "basic-coding":     { count:5,  difficulty:"Easy",        topics:["Loops","Arrays","String Operations","Basic Math","Pattern Printing"] },
    "advanced-coding":  { count:1,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Sorting","Basic Recursion","Hash Map"] },
  },
  "tech-mahindra": {
    "quantitative":     { count:18, difficulty:"Easy-Medium", topics:["Percentages","Time & Work","Speed & Distance","Number Series","Averages","Profit & Loss"] },
    "advanced-aptitude":{ count:18, difficulty:"Easy-Medium", topics:["Coding-Decoding","Blood Relations","Directions","Series","Analogies"] },
    "verbal":           { count:9,  difficulty:"Easy",        topics:["Vocabulary","Grammar","Fill in the Blanks","Error Detection"] },
    "advanced-coding":  { count:1,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Sorting","Recursion","Math"] },
  },
  mphasis: {
    "quantitative":     { count:15, difficulty:"Easy-Medium", topics:["Percentages","Averages","Time & Work","Number Series","Algebra"] },
    "advanced-aptitude":{ count:15, difficulty:"Easy-Medium", topics:["Puzzles","Series","Blood Relations","Directions","Analogies"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Reading Comprehension","Grammar","Vocabulary","Error Detection"] },
    "advanced-coding":  { count:2,  difficulty:"Medium",      topics:["Arrays","Strings","Hash Map","Sorting","Basic DP"] },
  },
  hexaware: {
    "quantitative":     { count:15, difficulty:"Easy-Medium", topics:["Percentages","Time & Work","Averages","Number Series","Profit & Loss"] },
    "advanced-aptitude":{ count:15, difficulty:"Easy-Medium", topics:["Series","Blood Relations","Directions","Puzzles","Syllogisms"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Grammar","Vocabulary","Reading Comprehension","Error Detection"] },
    "advanced-coding":  { count:2,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Sorting","Loops","Math"] },
  },
  ltimindtree: {
    "quantitative":     { count:15, difficulty:"Medium",      topics:["Percentages","Time & Work","Speed & Distance","Averages","Number Series","Probability"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Syllogisms","Puzzles","Series","Blood Relations","Seating Arrangement"] },
    "verbal":           { count:10, difficulty:"Easy-Medium", topics:["Reading Comprehension","Vocabulary","Grammar","Error Detection"] },
    "basic-coding":     { count:1,  difficulty:"Easy",        topics:["Basic Arrays","String Operations","Simple Loops"] },
    "advanced-coding":  { count:1,  difficulty:"Medium",      topics:["Sorting","Hash Map","Recursion","Trees","Linked Lists"] },
  },
  persistent: {
    "quantitative":     { count:15, difficulty:"Medium",      topics:["Percentages","Time & Work","Averages","Number Series","Algebra"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Puzzles","Series","Directions","Blood Relations","Syllogisms"] },
    "verbal":           { count:10, difficulty:"Easy-Medium", topics:["Reading Comprehension","Vocabulary","Grammar","Para Jumbles"] },
    "advanced-coding":  { count:2,  difficulty:"Medium",      topics:["Arrays","Hash Map","String Manipulation","Binary Search","DP"] },
  },
  zensar: {
    "quantitative":     { count:15, difficulty:"Easy-Medium", topics:["Percentages","Averages","Time & Work","Number Series","Profit & Loss"] },
    "advanced-aptitude":{ count:15, difficulty:"Easy-Medium", topics:["Series","Directions","Blood Relations","Puzzles","Syllogisms"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Grammar","Vocabulary","Reading Comprehension","Error Detection"] },
    "advanced-coding":  { count:1,  difficulty:"Easy-Medium", topics:["Arrays","Strings","Sorting","Loops","Math"] },
  },
  deloitte: {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Data Interpretation","Percentages","Averages","Ratio & Proportion"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Deductive Reasoning","Abstract Patterns","Syllogisms","Series"] },
    "verbal":           { count:15, difficulty:"Medium",      topics:["Reading Comprehension","Sentence Improvement","Grammar","Vocabulary"] },
  },
  pwc: {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Data Interpretation","Business Math","Percentages","Ratio & Proportion"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Deductive Reasoning","Abstract Patterns","Series","Analogy"] },
    "verbal":           { count:10, difficulty:"Medium",      topics:["Reading Comprehension","Grammar","Vocabulary"] },
  },
  kpmg: {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Number System","Averages","Percentages","Data Interpretation","Algebra"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Seating Arrangement","Blood Relations","Coding-Decoding","Syllogisms","Puzzles"] },
    "verbal":           { count:15, difficulty:"Medium",      topics:["Vocabulary","Reading Comprehension","Fill in the Blanks","Error Detection"] },
  },
  ey: {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Time & Work","Speed & Distance","Permutation & Combination","Probability","Data Interpretation"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Pattern Recognition","Analogy","Deductive Reasoning","Critical Reasoning"] },
    "verbal":           { count:10, difficulty:"Medium",      topics:["Para Jumbles","Reading Comprehension","Sentence Improvement","Vocabulary"] },
  },
  mckinsey: {
    "quantitative":     { count:26, difficulty:"Hard",        topics:["Data Interpretation","Business Math","Statistics","Financial Math"] },
    "advanced-aptitude":{ count:14, difficulty:"Hard",        topics:["Critical Reasoning","Deductive Reasoning","Abstract Patterns"] },
    "verbal":           { count:10, difficulty:"Hard",        topics:["Reading Comprehension","Critical Reasoning","Vocabulary"] },
  },
  bcg: {
    "quantitative":     { count:25, difficulty:"Hard",        topics:["Business Math","Data Interpretation","Financial Analysis"] },
    "advanced-aptitude":{ count:15, difficulty:"Hard",        topics:["Abstract Reasoning","Deductive Reasoning","Pattern Recognition"] },
    "verbal":           { count:10, difficulty:"Hard",        topics:["Reading Comprehension","Vocabulary","Grammar"] },
  },
  jpmorgan: {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Data Interpretation","Financial Math","Percentages"] },
    "advanced-coding":  { count:2,  difficulty:"Hard",        topics:["Dynamic Programming","Graph Algorithms","Binary Search"] },
  },
  "goldman-sachs": {
    "quantitative":     { count:20, difficulty:"Hard",        topics:["Probability","Statistics","Financial Math","Data Interpretation"] },
    "advanced-coding":  { count:2,  difficulty:"Hard",        topics:["Dynamic Programming","Graph Algorithms","Binary Search","Math"] },
  },
  icici: {
    "quantitative":     { count:20, difficulty:"Easy-Medium", topics:["Data Interpretation","Arithmetic","Percentages","Ratios","Time & Work"] },
    "advanced-aptitude":{ count:20, difficulty:"Easy-Medium", topics:["Syllogisms","Blood Relations","Series","Directions","Puzzles"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Grammar","Vocabulary","Reading Comprehension","Error Detection"] },
  },
  hdfc: {
    "quantitative":     { count:20, difficulty:"Easy-Medium", topics:["Data Interpretation","Arithmetic","Percentages","Ratios","Simple Interest","Profit & Loss"] },
    "advanced-aptitude":{ count:20, difficulty:"Easy-Medium", topics:["Syllogisms","Series","Blood Relations","Directions","Analogies"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Grammar","Vocabulary","Reading Comprehension","Error Detection"] },
  },
  sbi: {
    "quantitative":     { count:50, difficulty:"Medium",      topics:["Data Interpretation","Number Series","Simplification","Percentage","Ratio","Time & Work","Probability"] },
    "advanced-aptitude":{ count:50, difficulty:"Medium",      topics:["Seating Arrangement","Puzzles","Syllogisms","Blood Relations","Coding-Decoding","Input-Output"] },
    "verbal":           { count:40, difficulty:"Medium",      topics:["Reading Comprehension","Error Detection","Para Jumbles","Fill in the Blanks","Vocabulary"] },
  },
  amazon: {
    "basic-coding":     { count:2,  difficulty:"Medium-Hard", topics:["Sliding Window","Two Pointers","Hash Map","Arrays","Priority Queue"] },
    "advanced-coding":  { count:1,  difficulty:"Hard",        topics:["Dynamic Programming","Graphs","Binary Search","Interval Merging"] },
  },
  microsoft: {
    "basic-coding":     { count:2,  difficulty:"Medium",      topics:["Arrays","Hash Map","String Manipulation","Binary Search","Stack"] },
    "advanced-coding":  { count:1,  difficulty:"Medium-Hard", topics:["Dynamic Programming","Recursion","Linked List","Graphs"] },
  },
  google: {
    "advanced-coding":  { count:2,  difficulty:"Hard",        topics:["Dynamic Programming","Graph Algorithms","Tree DP","Topological Sort"] },
  },
  meta: {
    "advanced-coding":  { count:2,  difficulty:"Very Hard",   topics:["Dynamic Programming","Graphs","Tree Algorithms","Sliding Window"] },
  },
  flipkart: {
    "quantitative":     { count:15, difficulty:"Medium",      topics:["Data Interpretation","Percentages","Averages","Number Series"] },
    "advanced-aptitude":{ count:10, difficulty:"Medium",      topics:["Puzzles","Series","Blood Relations","Directions"] },
    "basic-coding":     { count:2,  difficulty:"Medium-Hard", topics:["Sliding Window","Two Pointers","Hash Map","BFS/DFS"] },
    "advanced-coding":  { count:1,  difficulty:"Hard",        topics:["Dynamic Programming","Graph Algorithms","Tree DP","Greedy"] },
  },
  zoho: {
    "quantitative":     { count:30, difficulty:"Medium",      topics:["Number System","Averages","Time & Work","Mensuration","Probability","Algebra"] },
    "advanced-aptitude":{ count:20, difficulty:"Medium",      topics:["Puzzles","Seating Arrangement","Series","Analogy"] },
    "advanced-coding":  { count:3,  difficulty:"Hard",        topics:["Complex Algorithms","DP","Graphs","Recursion","Math"] },
  },
  freshworks: {
    "quantitative":     { count:15, difficulty:"Medium",      topics:["Percentages","Time & Work","Averages","Data Interpretation"] },
    "advanced-aptitude":{ count:10, difficulty:"Medium",      topics:["Puzzles","Series","Blood Relations","Directions"] },
    "advanced-coding":  { count:2,  difficulty:"Medium-Hard", topics:["Arrays","Hash Map","Sliding Window","Recursion","DP"] },
  },
}

// ── Default format for companies not in COMPANY_FORMATS ─────────────────────
const CATEGORY_DEFAULT_FORMAT: Record<string, Record<string, { count: number; topics: string[]; difficulty: string }>> = {
  "IT Services": {
    "quantitative":     { count:15, difficulty:"Easy-Medium", topics:["Percentages","Time & Work","Speed & Distance","Number Series","Averages","Profit & Loss"] },
    "advanced-aptitude":{ count:15, difficulty:"Easy-Medium", topics:["Syllogisms","Blood Relations","Seating Arrangement","Coding-Decoding","Series","Puzzles"] },
    "verbal":           { count:10, difficulty:"Easy",        topics:["Vocabulary","Grammar","Fill in the Blanks","Error Detection","Reading Comprehension"] },
    "basic-coding":     { count:1,  difficulty:"Easy",        topics:["Arrays","Strings","Loops","Basic Math"] },
    "advanced-coding":  { count:1,  difficulty:"Medium",      topics:["Sorting","Recursion","Hash Map","Trees"] },
  },
  "Product": {
    "basic-coding":     { count:2,  difficulty:"Medium-Hard", topics:["Sliding Window","Two Pointers","Hash Map","BFS/DFS","Binary Search"] },
    "advanced-coding":  { count:1,  difficulty:"Hard",        topics:["Advanced DP","Graph Algorithms","Tree DP"] },
  },
  "Startups": {
    "basic-coding":     { count:2,  difficulty:"Medium",      topics:["Arrays","Strings","Hash Map","BFS/DFS","Sorting","Two Pointers"] },
    "advanced-coding":  { count:1,  difficulty:"Hard",        topics:["Dynamic Programming","Graphs","Advanced Data Structures"] },
  },
  "Consulting": {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Data Interpretation","Business Math","Percentages","Ratios","Statistics"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Deductive Reasoning","Abstract Patterns","Syllogisms","Critical Reasoning"] },
    "verbal":           { count:15, difficulty:"Medium",      topics:["Reading Comprehension","Vocabulary","Grammar","Para Jumbles"] },
  },
  "BFSI": {
    "quantitative":     { count:20, difficulty:"Medium",      topics:["Data Interpretation","Financial Math","Percentages","Ratios","Statistics","Probability"] },
    "advanced-aptitude":{ count:15, difficulty:"Medium",      topics:["Seating Arrangement","Blood Relations","Coding-Decoding","Syllogisms","Puzzles"] },
    "verbal":           { count:10, difficulty:"Easy-Medium", topics:["Reading Comprehension","Grammar","Vocabulary","Error Detection"] },
    "basic-coding":     { count:2,  difficulty:"Medium",      topics:["Arrays","Hash Map","Sorting","Graphs","DP"] },
  },
  "Core Engg": {
    "quantitative":     { count:25, difficulty:"Medium",      topics:["Data Interpretation","Algebra","Geometry","Statistics","Number System"] },
    "advanced-aptitude":{ count:25, difficulty:"Medium",      topics:["Analogies","Series","Abstract Patterns","Directions","Syllogisms"] },
    "verbal":           { count:20, difficulty:"Easy-Medium", topics:["Grammar","Reading Comprehension","Vocabulary","Error Detection"] },
    "advanced-coding":  { count:2,  difficulty:"Medium",      topics:["Algorithms","Data Structures","C/C++","Embedded Logic"] },
  },
}

// ── Resolve format for a company + section ───────────────────────────────────
function getFormat(companyId: string, section: string, category: string) {
  // Company-specific first
  const companyFmt = COMPANY_FORMATS[companyId]?.[section]
  if (companyFmt) return companyFmt

  // Category default
  const catFmt = CATEGORY_DEFAULT_FORMAT[category]?.[section]
  if (catFmt) return catFmt

  // Generic fallback
  const isCoding = section.includes("coding")
  return {
    count:      isCoding ? 2 : 10,
    difficulty: "Medium",
    topics:     [],
  }
}

// ── POST handler ──────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const { user, response } = await requireRole(["student"])
  if (response) return response

  const rl = await rateLimitDistributed(user._id?.toString() || getIP(req), "generate-assessment", 20, 60 * 1000)
  if (!rl.allowed) return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } })

  try {
    const body      = await req.json()
    const company   = String(body.company ?? "")
    const section   = String(body.section ?? "")
    const liveTopics: string[] | undefined = body.topics?.length ? body.topics : undefined

    if (!company) return NextResponse.json({ error: "company required" }, { status: 400 })
    if (!section) return NextResponse.json({ error: "section required" }, { status: 400 })

    // Resolve company metadata
    const companyEntry = ALL_COMPANIES.find(c => c.id === company)
    const companyName  = companyEntry?.name ?? company
    const category     = companyEntry?.category ?? "IT Services"

    // Get exact format for this company + section
    let format = getFormat(company, section, category)

    // Override with live pattern from vector store if available
    try {
      const patternDocs = await getCompanyPatternSections(company)
      const sectionDoc  = patternDocs.find(d => d.sectionId === section)
      if (sectionDoc) {
        format = {
          count:      body.count ?? sectionDoc.questions ?? format.count,
          difficulty: sectionDoc.difficulty ?? format.difficulty,
          topics:     liveTopics ?? sectionDoc.topics ?? format.topics,
        }
      }
    } catch {}

    // Count from body takes highest priority
    const count = Number(body.count ?? format.count)
    const topics = liveTopics ?? format.topics
    const difficulty = body.difficulty ?? format.difficulty

    // ── MCQ sections: company-specific bank first, then generic static bank ──
    if (isStaticSection(section)) {
      // Try company-specific hardcoded questions first
      if (hasCompanyQuestions(company, section)) {
        const companyQs = getCompanyQuestions(company, section, count, difficulty)
        if (companyQs.length >= Math.min(count, 3)) {
          const formatted = companyQs.map((q, i) => ({
            id:          i + 1,
            question:    q.question,
            options:     q.options,
            correct:     q.correct,
            explanation: q.explanation,
            topic:       q.topic,
            difficulty:  q.difficulty,
          }))
          // Top up with generic bank if not enough company-specific questions
          if (formatted.length < count) {
            const extra = getStaticQuestions({ section, topics, difficulty, count: count - formatted.length })
            formatted.push(...extra.map((q, i) => ({ ...q, id: formatted.length + i + 1 })))
          }
          return NextResponse.json({ success: true, questions: formatted, source: "company-static" })
        }
      }

      // Fall back to generic static bank
      const questions = getStaticQuestions({
        section,
        topics,
        difficulty,
        count,
      })

      return NextResponse.json({
        questions,
        company:   companyName,
        section:   section,
        source:    "static_bank",
        count:     questions.length,
      })
    }

    // ── Coding sections: serve from static problem banks (NO AI) ────────────
    const problems = await getCodingProblems({
      company,
      section,
      count,
      difficulty,
      topics,
    })

    return NextResponse.json({
      questions: problems,
      company:   companyName,
      section:   section,
      source:    "static_coding_bank",
      count:     problems.length,
    })

  } catch (err: any) {
    console.error("[generate-assessment]", err instanceof Error ? err.name : "UnknownError")
    return NextResponse.json({ error: "Failed to generate questions" }, { status: 500 })
  }
}
