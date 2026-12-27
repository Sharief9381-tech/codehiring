/**
 * Canonical CodeHiring Score calculation.
 * Single source of truth - used by dashboard, profile, public profile, and API routes.
 *
 * Max 1000 pts breakdown:
 *   400 - Problems solved  (overlap-adjusted: best platform 100% + other platforms 50%, max at 400 effective)
 *   200 - Contest rating   (normalized per platform against its own benchmark; excludes non-rating practice scores)
 *   150 - GitHub contribs  (annual target: 365/year — 1/day average)
 *   150 - Contests         (target: 20 rated contests)
 *   100 - Profile complete (5 checklist items × 20 pts each)
 */

export const RATING_BENCHMARKS: Record<string, { label: string; benchmark: number }> = {
  leetcode: { label: "LeetCode", benchmark: 2000 },
  codeforces: { label: "Codeforces", benchmark: 1600 },
  codechef: { label: "CodeChef", benchmark: 1800 },
  atcoder: { label: "AtCoder", benchmark: 1200 },
  hackerearth: { label: "HackerEarth", benchmark: 1600 },
}

export const SCORE_TARGETS = {
  effectiveProblems: 400,
  secondaryPlatformWeight: 0.5,
  githubContributionsPerYear: 365,
  contests: 20,
  checklistItemPoints: 20,
} as const

export interface ScorePart {
  key: "problems" | "rating" | "github" | "contests" | "profile"
  label: string
  points: number
  maxPoints: number
  currentValue: number
  targetValue: number
  unit: string
  tip: string
}

export interface ProfileChecklistItem {
  key: string
  label: string
  done: boolean
  points: number
  href: string
}

export interface CodeHiringScoreBreakdown {
  total: number
  parts: ScorePart[]
  checklist: ProfileChecklistItem[]
  profileCompletionPct: number
  totalProblems: number
  effectiveProblems: number
  highestRating: number
  highestRatingPlatform: string | null
  ratingBenchmark: number | null
  ratingRatio: number
  githubContributions: number
  contestsAttended: number
}

function getTrueContestRating(platformId: string, stats: any): number {
  const id = platformId.toLowerCase()
  // Exclude cumulative practice/point scores (e.g., GeeksforGeeks codingScore, HackerRank totalScore)
  if (id === "github" || id === "geeksforgeeks" || id === "hackerrank") return 0
  if (id === "leetcode") {
    return Number(stats.contestRating ?? 0) || 0
  }
  return Math.max(
    Number(stats.rating ?? 0) || 0,
    Number(stats.currentRating ?? 0) || 0,
    Number(stats.highestRating ?? 0) || 0,
    Number(stats.contestRating ?? 0) || 0,
  )
}

export function getCodeHiringScoreBreakdown(student: any): CodeHiringScoreBreakdown {
  const linkedPlatforms: Record<string, any> = student?.linkedPlatforms || {}

  const solvedByPlatform: number[] = []
  let totalProblems = 0
  let bestNormalizedRatio = 0
  let highestRating = 0
  let highestRatingPlatform: string | null = null
  let ratingBenchmark: number | null = null
  let githubContributions = 0
  let contestsAttended = 0

  Object.entries(linkedPlatforms).forEach(([pid, data]) => {
    if (!data || typeof data !== "object") return
    const s = (data as any).stats
    if (!s) return

    const id = pid.toLowerCase()
    const solved = Number(s.totalSolved ?? s.problemsSolved ?? 0) || 0
    if (id !== "github" && solved > 0) {
      totalProblems += solved
      solvedByPlatform.push(solved)
    }

    if (id === "github") {
      githubContributions = Number(s.totalContributions ?? 0) || 0
    }

    const platformRating = getTrueContestRating(id, s)
    if (platformRating > 0) {
      const bench = RATING_BENCHMARKS[id]?.benchmark ?? 1600
      const ratio = Math.min(platformRating / bench, 1)
      if (
        ratio > bestNormalizedRatio ||
        (ratio === bestNormalizedRatio && platformRating > highestRating)
      ) {
        bestNormalizedRatio = ratio
        highestRating = Math.round(platformRating)
        highestRatingPlatform = RATING_BENCHMARKS[id]?.label ?? pid
        ratingBenchmark = bench
      }
    }

    const contestsHere =
      Array.isArray(s.contests) && s.contests.length > 0
        ? s.contests.length
        : Number(s.contestsParticipated ?? s.attendedContestsCount ?? 0) || 0
    contestsAttended += contestsHere
  })

  // Overlap-adjusted problems: credit strongest platform 100%, additional platforms 50%
  const maxSinglePlatform = solvedByPlatform.length > 0 ? Math.max(...solvedByPlatform) : 0
  const secondaryTotal = Math.max(0, totalProblems - maxSinglePlatform)
  const effectiveProblems = Math.round(
    maxSinglePlatform + secondaryTotal * SCORE_TARGETS.secondaryPlatformWeight,
  )

  const platformCount = Object.keys(linkedPlatforms).filter((k) => linkedPlatforms[k]).length
  const checklist: ProfileChecklistItem[] = [
    { key: "platform", label: "Link a coding platform", done: platformCount > 0, points: 20, href: "/student/platforms" },
    { key: "linkedin", label: "Add LinkedIn URL", done: !!student?.linkedinUrl, points: 20, href: "/student/profile" },
    { key: "skills", label: "Add at least one skill", done: (student?.skills?.length ?? 0) > 0, points: 20, href: "/student/profile" },
    { key: "openToWork", label: "Turn on Open to Work", done: !!student?.isOpenToWork, points: 20, href: "/student/profile" },
    { key: "github", label: "Link GitHub account", done: !!linkedPlatforms?.github, points: 20, href: "/student/platforms" },
  ]

  const checklistDone = checklist.filter((item) => item.done).length
  const profilePoints = checklistDone * SCORE_TARGETS.checklistItemPoints

  const problemsPoints = Math.min((effectiveProblems / SCORE_TARGETS.effectiveProblems) * 400, 400)
  const ratingPoints = Math.min(bestNormalizedRatio * 200, 200)
  const githubPoints = Math.min((githubContributions / SCORE_TARGETS.githubContributionsPerYear) * 150, 150)
  const contestsPoints = Math.min((contestsAttended / SCORE_TARGETS.contests) * 150, 150)

  const total = Math.min(
    1000,
    Math.round(problemsPoints + ratingPoints + githubPoints + contestsPoints + profilePoints),
  )

  const parts: ScorePart[] = [
    {
      key: "problems",
      label: "Problems solved",
      points: Math.round(problemsPoints),
      maxPoints: 400,
      currentValue: effectiveProblems,
      targetValue: SCORE_TARGETS.effectiveProblems,
      unit: "effective solved",
      tip:
        effectiveProblems >= SCORE_TARGETS.effectiveProblems
          ? `Maximum reached (${effectiveProblems} effective; ${totalProblems} raw across platforms).`
          : `${effectiveProblems} effective solved (${maxSinglePlatform} top platform + 50% of ${secondaryTotal} others to adjust for overlap). Target: ${SCORE_TARGETS.effectiveProblems}.`,
    },
    {
      key: "rating",
      label: "Contest rating",
      points: Math.round(ratingPoints),
      maxPoints: 200,
      currentValue: highestRating,
      targetValue: ratingBenchmark ?? 1600,
      unit: "rating",
      tip:
        highestRating === 0
          ? "Participate in a rated contest on LeetCode, CodeChef, Codeforces, or AtCoder to earn rating points."
          : bestNormalizedRatio >= 1
            ? `Maximum reached (${highestRatingPlatform} ${highestRating} / ${ratingBenchmark} benchmark).`
            : `Best normalized rating: ${highestRatingPlatform} ${highestRating} / ${ratingBenchmark} benchmark (${Math.round(bestNormalizedRatio * 100)}%). Each platform uses its own scale.`,
    },
    {
      key: "github",
      label: "GitHub contributions",
      points: Math.round(githubPoints),
      maxPoints: 150,
      currentValue: githubContributions,
      targetValue: SCORE_TARGETS.githubContributionsPerYear,
      unit: "contributions",
      tip:
        githubContributions >= SCORE_TARGETS.githubContributionsPerYear
          ? `Maximum reached (${githubContributions} / ${SCORE_TARGETS.githubContributionsPerYear} annual target).`
          : `${githubContributions} / ${SCORE_TARGETS.githubContributionsPerYear} annual contributions (1/day average).`,
    },
    {
      key: "contests",
      label: "Contests attended",
      points: Math.round(contestsPoints),
      maxPoints: 150,
      currentValue: contestsAttended,
      targetValue: SCORE_TARGETS.contests,
      unit: "contests",
      tip:
        contestsAttended >= SCORE_TARGETS.contests
          ? `Maximum reached (${contestsAttended} rated contests).`
          : `${contestsAttended} / ${SCORE_TARGETS.contests} rated contests attended.`,
    },
    {
      key: "profile",
      label: "Profile completeness",
      points: profilePoints,
      maxPoints: 100,
      currentValue: checklistDone,
      targetValue: checklist.length,
      unit: "items",
      tip:
        checklistDone >= checklist.length
          ? "All 5 checklist items complete."
          : `Complete ${checklist.length - checklistDone} remaining profile checklist item${checklist.length - checklistDone === 1 ? "" : "s"}.`,
    },
  ]

  return {
    total,
    parts,
    checklist,
    profileCompletionPct: profilePoints,
    totalProblems,
    effectiveProblems,
    highestRating,
    highestRatingPlatform,
    ratingBenchmark,
    ratingRatio: bestNormalizedRatio,
    githubContributions,
    contestsAttended,
  }
}

export function computeCodeHiringScore(student: any): number {
  return getCodeHiringScoreBreakdown(student).total
}
