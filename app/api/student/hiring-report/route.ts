/**
 * POST /api/student/hiring-report
 * Generates a full Company Hiring Simulation & Recruitment Report via Groq AI.
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { ALL_COMPANIES } from "@/backend/lib/companies-data"
import { COMPANY_ASSESSMENT_PATTERNS } from "@/backend/lib/company-assessment-patterns"

const GROQ_API = "https://api.groq.com/openai/v1/chat/completions"

// Derive benchmark from COMPANY_ASSESSMENT_PATTERNS (single source of truth)
// Fallback tier based on category
const CATEGORY_BENCHMARKS: Record<string, number> = {
  "IT Services":      70,
  "Product":          82,
  "Consulting":       72,
  "BFSI":             70,
  "Core Engineering": 68,
  "Telecom":          65,
  "Analytics":        72,
  "Pharma":           65,
  "FMCG":             65,
  "EV/Auto":          65,
  "Defence":          68,
}

function getCompanyMeta(companyId: string) {
  const entry = ALL_COMPANIES.find(c => c.id === companyId)
  const pattern = COMPANY_ASSESSMENT_PATTERNS[companyId]

  // Benchmark from pattern difficulty or category
  const diffToBenchmark: Record<string, number> = {
    "Very Hard": 90, "Hard": 82, "Medium-Hard": 75, "Medium": 68, "Easy-Medium": 62, "Easy": 55
  }
  const benchmark = diffToBenchmark[entry?.difficulty ?? "Medium"] 
    ?? CATEGORY_BENCHMARKS[entry?.category ?? "IT Services"] 
    ?? 70

  // Focus areas from pattern sections
  const focusAreas = pattern
    ? Object.values(pattern.sections).map(s => s.name)
    : entry?.sections?.map(s => s.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())) ?? []

  // Rounds from pattern
  const rounds = pattern
    ? Object.values(pattern.sections).map(s => s.name)
    : ["Online Assessment", "Technical Interview", "HR Round"]

  return {
    benchmark,
    rounds,
    focusAreas,
    difficulty: entry?.difficulty ?? "Medium",
    cutoff: `${benchmark}%`,
    category: entry?.category ?? "IT Services",
  }
}

// Section key → display name map (used in prompt and fallback)
const SECTION_DISPLAY: Record<string, string> = {
  "quantitative":      "Quantitative Aptitude",
  "advanced-aptitude": "Logical Reasoning",
  "verbal":            "Verbal Ability",
  "basic-coding":      "Basic Coding",
  "advanced-coding":   "Advanced Coding",
  "logical":           "Logical Reasoning",
  "coding":            "Coding",
  "communication":     "Communication",
  "technical":         "Technical",
}
function sectionDisplayName(key: string): string {
  return SECTION_DISPLAY[key] ?? key.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())
}

export async function POST(req: Request) {
  const { user: _rlUser, response: _rlRes } = await requireRole(["student"])
  if (_rlRes) return _rlRes
  const _rl = await rateLimitDistributed(_rlUser._id?.toString() || getIP(req), "hiring-report", 10, 60000)
  if (!_rl.allowed) return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((_rl.resetAt - Date.now()) / 1000))) } })
  try {
    const body = await req.json()
    const {
      company,
      companyName,
      targetRole,
      scores,
      sectionRaw = {},  // { sectionKey: { correct: number; total: number } }
      candidateRatings,
      testHistory,
      violations,
      timeStats,
      topicScores,
      activeSections = [],
    } = body

    const meta = getCompanyMeta(company)
    const overallScore = scores?.overall ?? 0
    const sectionScores = scores?.sections ?? {}

    // Derive actual rounds from activeSections
    const hasCoding   = activeSections.some((s: string) => s.includes("coding"))
    const hasAptitude = activeSections.some((s: string) => s === "quantitative" || s === "advanced-aptitude" || s === "logical")
    const hasVerbal   = activeSections.some((s: string) => s === "verbal" || s === "communication")

    const actualRounds: string[] = []
    if (hasAptitude) actualRounds.push("Online Aptitude Test")
    if (hasCoding)   actualRounds.push("Coding Round")
    if (hasVerbal)   actualRounds.push("Communication Round")

    const readiness = Math.min(100, Math.round(
      (overallScore * 0.5) +
      ((candidateRatings?.coding ?? 50) * 0.2) +
      ((candidateRatings?.dsa ?? 50) * 0.15) +
      ((candidateRatings?.aptitude ?? 50) * 0.15)
    ))

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json({ report: buildFallbackReport({ company, companyName, overallScore, readiness, meta, targetRole, activeSections, hasCoding, hasVerbal, violations, sectionScores, sectionRaw }) })
    }

    // Build section analysis only for sections that were tested
    // Include raw marks (correct/total) if available
    const testedSections = Object.entries(sectionScores)
      .filter(([, v]) => typeof v === "number")
      .map(([k, v]) => {
        const raw = sectionRaw[k]
        const marksStr = raw ? ` (${raw.correct}/${raw.total} correct)` : ""
        return `- ${sectionDisplayName(k)}: ${v}%${marksStr}`
      })
      .join("\n")

    const prompt = `You are the Hiring Simulation Intelligence Engine for CodeHiring.

Generate a Company Hiring Assessment Report.

COMPANY: ${companyName || company.toUpperCase()}
TARGET ROLE: ${targetRole || "Software Engineer"}
OVERALL SCORE: ${overallScore}/100
BENCHMARK: ${meta.benchmark}%

SECTIONS TESTED (ONLY these were in the assessment):
${testedSections || "- Overall: " + overallScore + "%"}

CANDIDATE PERFORMANCE:
- Aptitude: ${candidateRatings?.aptitude ?? "N/A"}
- Coding: ${candidateRatings?.coding ?? "N/A"}
${hasVerbal ? `- Communication: ${candidateRatings?.communication ?? "N/A"}` : ""}
- CS Fundamentals: ${candidateRatings?.csFoundations ?? "N/A"}

ACTUAL ROUNDS IN THIS ASSESSMENT: ${actualRounds.join(" → ")}

INTEGRITY: Tab switches: ${violations?.tabSwitches ?? 0}, Fullscreen exits: ${violations?.fullscreenExits ?? 0}
TIME: ${timeStats?.totalTime ?? "N/A"} min total, avg ${timeStats?.avgTimePerQ ?? "N/A"}s/question

IMPORTANT RULES:
1. selectionProbability should be REALISTIC percentages (0-100, NOT 0-1). If score is 7%, probability is 2-5% not 0.05%.
2. sectionAnalysis MUST only include sections that were tested: ${Object.keys(sectionScores).join(", ")}
3. If communication was NOT tested, do NOT include communication in strengths/weaknesses
4. Selection probability should be on a 0-100 scale where:
   - Score 0-20%: probability 5-15%
   - Score 21-40%: probability 15-30%
   - Score 41-60%: probability 30-50%
   - Score 61-75%: probability 50-70%
   - Score 76-100%: probability 70-90%

Return ONLY valid JSON:
{
  "companyName": "${companyName || company.toUpperCase()}",
  "targetRole": "${targetRole || "Software Engineer"}",
  "overallScore": ${overallScore},
  "companyBenchmark": ${meta.benchmark},
  "readinessScore": <0-100>,
  "readinessLabel": "<Not Ready|Needs Improvement|Moderately Ready|Ready|Highly Ready>",
  "benchmarkStatus": "<Above Benchmark|At Benchmark|Below Benchmark>",
  "selectionProbability": {
    "overall": <realistic 0-100 percentage>
  },
  "sectionAnalysis": [
    ${Object.keys(sectionScores).map(k => {
      const raw = sectionRaw[k]
      const name = sectionDisplayName(k)
      return `{ "section": "${name}", "score": ${sectionScores[k]}, "correct": ${raw?.correct ?? Math.round((sectionScores[k]/100) * (raw?.total ?? 10))}, "total": ${raw?.total ?? 10}, "benchmark": ${meta.benchmark}, "status": "<Strong|Average|Weak>", "feedback": "specific feedback for ${name}" }`
    }).join(",\n    ")}
  ],
  "hrReport": {
    "candidateSummary": "2-3 sentence professional summary based only on tested sections",
    "strengths": ["strength based on actual scores"],
    "weaknesses": ["weakness based on actual scores"],
    "riskAreas": ["risk 1"],
    "behaviorIndicators": "assessment",
    "learningAbility": "assessment",
    "problemSolvingAbility": "assessment",
    ${hasVerbal ? '"communicationAssessment": "assessment",' : ''}
    "technicalAssessment": "assessment",
    "overallImpression": "honest hiring impression",
    "verdict": "<Strongly Recommended|Recommended|Borderline|Needs Improvement|Not Recommended>",
    "verdictReason": "specific reason"
  },
  "crackTheCompany": {
    "whyMayFail": ["reason 1", "reason 2"],
    "whyMaySucceed": ["reason 1"],
    "top5Improvements": [
      { "area": "area", "action": "specific action", "impact": "expected impact" }
    ],
    "topicsToRevise": ["topic 1", "topic 2", "topic 3"],
    "expectedImprovement": "Current: ${overallScore}% -> After improvement: XX%"
  },
  "preparationPlan": {
    "oneDay": ["task 1", "task 2"],
    "threeDays": ["focus 1", "focus 2", "focus 3"],
    "sevenDays": ["plan 1", "plan 2", "plan 3", "plan 4"],
    "fourteenDays": ["plan 1", "plan 2", "plan 3"],
    "thirtyDays": ["plan 1", "plan 2", "plan 3"]
  },
  "integrityAnalysis": {
    "integrityScore": <0-100>,
    "riskLevel": "<Low Risk|Medium Risk|High Risk>",
    "violations": [],
    "reasoning": "reasoning"
  },
  "companyInsights": {
    "hiringProcess": "description",
    "whatTheyLookFor": "what they look for",
    "commonMistakes": ["mistake 1", "mistake 2"],
    "insiderTips": ["tip 1", "tip 2"]
  }
}`

    const res = await fetch(GROQ_API, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.6,
        max_tokens: 4000,
      }),
    })

    if (!res.ok) {
      return NextResponse.json({ report: buildFallbackReport({ company, companyName, overallScore, readiness, meta, targetRole, activeSections, hasCoding, hasVerbal, violations, sectionScores, sectionRaw }) })
    }

    const data = await res.json()
    const msg = data.choices?.[0]?.message ?? {}
    // gpt-oss-* reasoning models return answer in msg.reasoning when msg.content is empty
    const rawText = (msg.content?.trim() || msg.reasoning?.trim() || "")
    const raw = rawText
    const json = raw.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim()

    try {
      const report = JSON.parse(json)
      // Normalise section names in case AI returned raw keys
      if (Array.isArray(report.sectionAnalysis)) {
        report.sectionAnalysis = report.sectionAnalysis.map((s: any) => ({
          ...s,
          section: sectionDisplayName(s.section ?? ""),
        }))
      }
      return NextResponse.json({ report })
    } catch {
      return NextResponse.json({ report: buildFallbackReport({ company, companyName, overallScore, readiness, meta, targetRole, activeSections, hasCoding, hasVerbal, violations, sectionScores, sectionRaw }) })
    }
  } catch (err) {
    console.error("Hiring report error:", err)
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 })
  }
}

function buildFallbackReport({ company, companyName, overallScore, readiness, meta, targetRole, activeSections = [], hasCoding = false, hasVerbal = false, violations = {}, sectionScores = {}, sectionRaw = {} }: any) {
  const above = overallScore >= meta.benchmark
  const baseProb = overallScore < 20 ? 5 :
                   overallScore < 40 ? 20 :
                   overallScore < 60 ? 35 :
                   overallScore < 75 ? 55 :
                   overallScore < 85 ? 70 : 85
  const prob = Math.min(95, Math.max(5, baseProb))

  const tabSwitches     = violations?.tabSwitches     ?? 0
  const fullscreenExits = violations?.fullscreenExits ?? 0
  const copyAttempts    = violations?.copyAttempts    ?? 0
  const pasteAttempts   = violations?.pasteAttempts   ?? 0
  const totalViolations = tabSwitches + fullscreenExits + copyAttempts + pasteAttempts
  const integrityScore  = Math.max(0, Math.min(100, 100 - (tabSwitches * 5) - (fullscreenExits * 8) - (copyAttempts * 10) - (pasteAttempts * 10)))
  const riskLevel       = integrityScore >= 85 ? "Low Risk" : integrityScore >= 65 ? "Medium Risk" : "High Risk"

  // Build sectionAnalysis from actual section scores if available, else use focusAreas
  const sectionAnalysis = Object.keys(sectionScores).length > 0
    ? Object.entries(sectionScores).map(([k, v]: any) => {
        const raw = sectionRaw[k]
        return {
          section: sectionDisplayName(k),
          score: v,
          correct: raw?.correct ?? Math.round((v / 100) * (raw?.total ?? 10)),
          total:   raw?.total   ?? 10,
          benchmark: meta.benchmark,
          status: v >= meta.benchmark ? "Strong" : v >= meta.benchmark * 0.7 ? "Average" : "Weak",
          feedback: `Focus on ${sectionDisplayName(k)} practice sets.`,
        }
      })
    : meta.focusAreas.map((s: string) => ({ section: sectionDisplayName(s), score: overallScore, correct: null, total: null, benchmark: meta.benchmark, status: above ? "Strong" : "Average", feedback: `Focus on ${sectionDisplayName(s)} practice sets.` }))

  return {
    companyName: companyName || company.toUpperCase(),
    targetRole: targetRole || "Software Engineer",
    overallScore,
    companyBenchmark: meta.benchmark,
    readinessScore: readiness,
    readinessLabel: overallScore >= 85 ? "Shortlisted" : readiness >= 91 ? "Highly Ready" : readiness >= 76 ? "Ready" : readiness >= 61 ? "Moderately Ready" : readiness >= 41 ? "Needs Improvement" : "Not Ready",
    benchmarkStatus: overallScore >= 85 ? "Shortlisted" : above ? "Above Benchmark" : overallScore === meta.benchmark ? "At Benchmark" : "Below Benchmark",
    selectionProbability: { overall: overallScore >= 85 ? Math.max(prob, 85) : prob },
    sectionAnalysis,
    hrReport: {
      candidateSummary: overallScore >= 85
        ? `Candidate demonstrated excellent performance in ${companyName || company} simulation and meets the selection threshold.`
        : `Candidate demonstrated ${above ? "above average" : "below average"} performance in ${companyName || company} simulation.`,
      strengths: ["Completed all sections", "Consistent attempt rate", "Technical awareness"],
      weaknesses: overallScore >= 85 ? ["Keep practising to maintain score"] : ["Needs more practice", "Speed improvement required", "Accuracy inconsistency"],
      riskAreas: overallScore >= 85 ? ["Maintain consistency in future rounds"] : ["Time management", "Weak topics need reinforcement"],
      behaviorIndicators: "Candidate showed consistent engagement throughout the test.",
      learningAbility: overallScore >= 85 ? "High - exceeds company selection threshold." : "Moderate - responds well to structured practice.",
      problemSolvingAbility: overallScore >= 85 ? "Excellent - cleared company selection cutoff." : above ? "Good - above company benchmark." : "Developing - below company benchmark.",
      communicationAssessment: hasVerbal ? "Evaluated through verbal section." : "Not evaluated in this simulation.",
      technicalAssessment: `Score of ${overallScore}% against ${meta.benchmark}% benchmark.`,
      overallImpression: overallScore >= 85
        ? "Candidate cleared the selection threshold (85%). Shortlisted for the next round."
        : above ? "Candidate shows promise and is worth moving forward." : "Candidate needs targeted improvement before the actual exam.",
      verdict: overallScore >= 85 ? "Shortlisted" : above ? "Recommended" : overallScore >= meta.benchmark * 0.7 ? "Borderline" : "Needs Improvement",
      verdictReason: overallScore >= 85
        ? "Score of " + overallScore + "% meets the 85% selection threshold. Candidate is shortlisted."
        : above ? "Score exceeds company benchmark." : "Score is below company selection cutoff.",
    },
    crackTheCompany: {
      whyMayFail: ["Below benchmark in key sections", "Needs more mock practice", "Speed may be an issue"],
      whyMaySucceed: ["Completed the test", "Shows potential in attempted questions"],
      top5Improvements: meta.focusAreas.slice(0, 5).map((area: string) => ({ area, action: `Practice 20 questions daily on ${area}`, impact: "+5-8% score improvement" })),
      topicsToRevise: meta.focusAreas,
      expectedImprovement: `Current: ${overallScore}% -> After 2 weeks of practice: ${Math.min(100, overallScore + 15)}%`,
    },
    preparationPlan: {
      oneDay: ["Revise all weak topics", "Solve 10 practice questions per section", "Take one mini-mock"],
      threeDays: ["Day 1: Focus on aptitude weak areas", "Day 2: Coding and technical practice", "Day 3: Full mock test"],
      sevenDays: ["Days 1-2: Topic mastery", "Days 3-4: Section tests", "Days 5-6: Full mocks", "Day 7: Review and revision"],
      fourteenDays: ["Week 1: Foundation strengthening", "Week 2: Mock tests and analysis", "Daily: 1 hour focused practice"],
      thirtyDays: ["Week 1-2: Topic mastery", "Week 3: Mock tests", "Week 4: Company-specific simulations", "Daily: Track improvement"],
    },
    integrityAnalysis: {
      integrityScore,
      riskLevel,
      violations: [],
      reasoning: totalViolations === 0
        ? "No integrity violations detected. Clean test-taking behavior."
        : `${totalViolations} violation(s) detected: ${[
            tabSwitches > 0 ? `${tabSwitches} tab switch(es)` : "",
            fullscreenExits > 0 ? `${fullscreenExits} fullscreen exit(s)` : "",
            copyAttempts > 0 ? `${copyAttempts} copy attempt(s)` : "",
            pasteAttempts > 0 ? `${pasteAttempts} paste attempt(s)` : "",
          ].filter(Boolean).join(", ")}.`,
    },
    companyInsights: {
      hiringProcess: `${companyName || company} follows a ${meta.rounds.join(" -> ")} process.`,
      whatTheyLookFor: `Strong ${meta.focusAreas.join(", ")} skills.`,
      commonMistakes: ["Not practicing enough mocks", "Ignoring verbal section", "Poor time management"],
      insiderTips: ["Practice previous year patterns", "Focus on accuracy over speed", "Attempt all questions"],
    },
  }
}
