/**
 * Canonical institutional helpers for the CodeHiring College Workspace.
 * Used identically across API routes, Dashboard, Students Directory,
 * Analytics, and Reports so counts and definitions never drift.
 */

const DEPT_ALIASES: Array<[RegExp, string]> = [
  [/^(c\.?s\.?e\.?|cs|comp(?:uter)?\s*(?:sci(?:ence)?|eng(?:ineering)?)(?:\s*(?:&|and)\s*eng(?:ineering)?)?)$/i, "CSE"],
  [/^(c\.?s\.?e\.?\s*[-–/(&]?\s*(?:ai|aiml|ai\s*&?\s*ml)|ai\s*&?\s*ml|aiml|artificial\s*intelligence.*)$/i, "AI & ML"],
  [/^(c\.?s\.?e\.?\s*[-–/(&]?\s*(?:ds|data\s*sci(?:ence)?)|ds|data\s*science.*)$/i, "Data Science"],
  [/^(i\.?t\.?|info(?:rmation)?\s*tech(?:nology)?)$/i, "IT"],
  [/^(e\.?c\.?e\.?|electronics?\s*(?:&|and)\s*comm(?:unication)?.*)$/i, "ECE"],
  [/^(e\.?e\.?e\.?|electrical\s*(?:&|and)\s*electronics?.*|ee|electrical)$/i, "EEE"],
  [/^(m\.?e\.?|mech(?:anical)?(?:\s*eng(?:ineering)?)?)$/i, "MECH"],
  [/^(c\.?e\.?|civil(?:\s*eng(?:ineering)?)?)$/i, "CIVIL"],
  [/^(chem(?:ical)?(?:\s*eng(?:ineering)?)?)$/i, "Chemical"],
  [/^(bio(?:tech(?:nology)?)?)$/i, "Biotech"],
  [/^(mca|master\s*of\s*computer\s*applications?)$/i, "MCA"],
  [/^(mba|master\s*of\s*business\s*administration)$/i, "MBA"],
]

export function normalizeDepartment(raw: unknown): string {
  const cleaned = String(raw ?? "").trim().replace(/\s+/g, " ")
  if (!cleaned || /^(unknown|n\/?a|none|-|null|undefined)$/i.test(cleaned)) {
    return "Unspecified"
  }
  for (const [re, canonical] of DEPT_ALIASES) {
    if (re.test(cleaned)) return canonical
  }
  // Keep readable casing for custom departments (e.g., "Robotics" or "CSBS")
  if (cleaned.length <= 5 && cleaned === cleaned.toUpperCase()) return cleaned
  return cleaned
    .split(" ")
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ")
}

export function getStudentPlatformIds(student: any): string[] {
  const lp = student?.linkedPlatforms
  if (!lp || typeof lp !== "object") return []
  return Object.keys(lp).filter((k) => {
    const val = lp[k]
    return Boolean(val && typeof val === "object" ? val.username || val.stats : val)
  })
}

export function getStudentCodingTotals(student: any): {
  totalProblems: number
  githubContributions: number
  contestsAttended: number
  currentRating: number
  easySolved: number
  mediumSolved: number
  hardSolved: number
  activityLevel: string
  overallRank: string
  primaryLanguages: string[]
} {
  const agg = student?.aggregatedStats
  const lp = student?.linkedPlatforms || {}
  const lc = lp?.leetcode?.stats || {}

  let totalProblems = Number(agg?.totalProblems ?? student?.stats?.totalProblems ?? 0) || 0
  let githubContributions = Number(agg?.githubContributions ?? 0) || 0
  let contestsAttended = Number(agg?.contestsAttended ?? 0) || 0
  let currentRating = Number(agg?.currentRating ?? 0) || 0

  // Fallback directly to linkedPlatforms if aggregatedStats hasn't run yet
  if (totalProblems === 0 && Object.keys(lp).length > 0) {
    for (const [pid, raw] of Object.entries(lp)) {
      if (pid === "github" || !raw || typeof raw !== "object") continue
      const s = (raw as any).stats
      if (!s) continue
      totalProblems += Number(s.totalSolved ?? s.problemsSolved ?? 0) || 0
      const c =
        Array.isArray(s.contests) && s.contests.length > 0
          ? s.contests.length
          : Number(s.contestsParticipated ?? s.attendedContestsCount ?? 0) || 0
      contestsAttended += c
      const r =
        pid === "leetcode"
          ? Number(s.contestRating ?? 0) || 0
          : Math.max(Number(s.currentRating ?? 0) || 0, Number(s.rating ?? 0) || 0)
      if (r > currentRating) currentRating = Math.round(r)
    }
  }
  if (githubContributions === 0 && lp?.github?.stats?.totalContributions) {
    githubContributions = Number(lp.github.stats.totalContributions) || 0
  }

  const easySolved = Number(lc.easySolved ?? agg?.difficultyDistribution?.easy ?? 0) || 0
  const mediumSolved = Number(lc.mediumSolved ?? agg?.difficultyDistribution?.medium ?? 0) || 0
  const hardSolved = Number(lc.hardSolved ?? agg?.difficultyDistribution?.hard ?? 0) || 0

  const derivedActivity =
    agg?.skillsAnalysis?.activityLevel ||
    (totalProblems >= 300 || githubContributions >= 400
      ? "Very High"
      : totalProblems >= 150 || githubContributions >= 150
        ? "High"
        : totalProblems >= 50 || githubContributions >= 30
          ? "Medium"
          : "Low")

  const derivedRank =
    agg?.skillsAnalysis?.overallRank ||
    (totalProblems >= 350 || currentRating >= 1800
      ? "Expert"
      : totalProblems >= 200 || currentRating >= 1500
        ? "Advanced"
        : totalProblems >= 75 || currentRating >= 1200
          ? "Intermediate"
          : "Beginner")

  const langSet = new Set<string>(
    Array.isArray(agg?.skillsAnalysis?.primaryLanguages)
      ? agg.skillsAnalysis.primaryLanguages.filter(Boolean)
      : [],
  )
  if (langSet.size === 0 && lp?.github?.stats?.languages && typeof lp.github.stats.languages === "object") {
    for (const lang of Object.keys(lp.github.stats.languages)) langSet.add(lang)
  }

  return {
    totalProblems,
    githubContributions,
    contestsAttended,
    currentRating: Math.round(currentRating),
    easySolved,
    mediumSolved,
    hardSolved,
    activityLevel: derivedActivity,
    overallRank: derivedRank,
    primaryLanguages: Array.from(langSet).slice(0, 5),
  }
}

export interface ProfileCompletionResult {
  pct: number
  doneCount: number
  totalCount: number
  missing: string[]
}

export function computeStudentProfileCompletion(student: any): ProfileCompletionResult {
  const dept = normalizeDepartment(student?.branch ?? student?.department)
  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: dept !== "Unspecified", label: "Department" },
    { ok: Boolean(student?.rollNumber && String(student.rollNumber).trim()), label: "Roll number" },
    { ok: Boolean(student?.graduationYear), label: "Graduation year" },
    { ok: Array.isArray(student?.skills) && student.skills.filter(Boolean).length > 0, label: "Skills" },
    { ok: Boolean(student?.linkedinUrl), label: "LinkedIn profile" },
    { ok: Boolean(student?.resumeFile || student?.resumeUrl), label: "Resume" },
    { ok: getStudentPlatformIds(student).length > 0, label: "Coding platform" },
  ]
  const doneCount = checks.filter((c) => c.ok).length
  const missing = checks.filter((c) => !c.ok).map((c) => c.label)
  return {
    pct: Math.round((doneCount / checks.length) * 100),
    doneCount,
    totalCount: checks.length,
    missing,
  }
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? "")
  // Protect Excel / Sheets from formula injection
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`
  return `"${str.replace(/"/g, '""')}"`
}

export function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ]
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function formatReadableDate(value: string | Date | null | undefined): string {
  if (!value) return "Not specified"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "Not specified"
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function formatPackageLpa(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return "Not recorded"
  return `₹${value.toFixed(1).replace(/\.0$/, "")} LPA`
}

/**
 * Shared Recharts tooltip style using raw CSS variables (never hsl(var(--...))).
 */
export const INSTITUTIONAL_TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--foreground)",
  boxShadow: "0 8px 20px -4px rgba(15, 23, 42, 0.14)",
}
