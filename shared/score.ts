/**
 * Canonical CodeHiring Score calculation.
 * Single source of truth - used by dashboard, profile, public profile, and API routes.
 *
 * Max 1000 pts breakdown:
 *   400 - Problems solved  (maxes at 500 problems)
 *   200 - Highest rating   (maxes at 1600)
 *   150 - GitHub contribs  (maxes at 365/year)
 *   150 - Contests         (maxes at 20)
 *   100 - Profile complete (5 checklist items × 20pts each)
 */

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
  highestRating: number
  highestRatingPlatform: string | null
  githubContributions: number
  contestsAttended: number
}

export function getCodeHiringScoreBreakdown(student: any): CodeHiringScoreBreakdown {
  const linkedPlatforms: Record<string, any> = student?.linkedPlatforms || {}

  let totalProblems = 0
  let highestRating = 0
  let highestRatingPlatform: string | null = null
  let githubContributions = 0
  let contestsAttended = 0

  Object.entries(linkedPlatforms).forEach(([pid, data]) => {
    if (!data || typeof data !== "object") return
    const s = (data as any).stats
    if (!s) return

    totalProblems += s.totalSolved || s.problemsSolved || 0

    if (pid === "github") {
      githubContributions = s.totalContributions || 0
    }

    const rating = Math.max(
      s.rating || 0,
      s.currentRating || 0,
      s.highestRating || 0,
      s.contestRating || 0,
      s.codingScore || 0,
    )
    if (rating > highestRating) {
      highestRating = rating
      highestRatingPlatform = pid
    }

    contestsAttended +=
      s.contests?.length ||
      s.contestsParticipated ||
      s.attendedContestsCount ||
      0
  })

  const platformCount = Object.keys(linkedPlatforms).filter((k) => linkedPlatforms[k]).length
  const checklist: ProfileChecklistItem[] = [
    { key: "platform", label: "Link a coding platform", done: platformCount > 0, points: 20, href: "/student/platforms" },
    { key: "linkedin", label: "Add LinkedIn URL", done: !!student?.linkedinUrl, points: 20, href: "/student/profile" },
    { key: "skills", label: "Add at least one skill", done: (student?.skills?.length ?? 0) > 0, points: 20, href: "/student/profile" },
    { key: "openToWork", label: "Turn on Open to Work", done: !!student?.isOpenToWork, points: 20, href: "/student/profile" },
    { key: "github", label: "Link GitHub account", done: !!linkedPlatforms?.github, points: 20, href: "/student/platforms" },
  ]

  const checklistDone = checklist.filter((item) => item.done).length
  const profilePoints = checklistDone * 20

  const problemsPoints = Math.min((totalProblems / 500) * 400, 400)
  const ratingPoints = Math.min((highestRating / 1600) * 200, 200)
  const githubPoints = Math.min((githubContributions / 365) * 150, 150)
  const contestsPoints = Math.min((contestsAttended / 20) * 150, 150)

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
      currentValue: totalProblems,
      targetValue: 500,
      unit: "problems",
      tip:
        totalProblems >= 500
          ? "Maximum reached."
          : `Solve ${500 - totalProblems} more problems to max out this section.`,
    },
    {
      key: "rating",
      label: "Highest rating",
      points: Math.round(ratingPoints),
      maxPoints: 200,
      currentValue: highestRating,
      targetValue: 1600,
      unit: "rating",
      tip:
        highestRating >= 1600
          ? "Maximum reached."
          : `Reach a 1600 rating on a linked judge (${1600 - highestRating} to go).`,
    },
    {
      key: "github",
      label: "GitHub contributions",
      points: Math.round(githubPoints),
      maxPoints: 150,
      currentValue: githubContributions,
      targetValue: 365,
      unit: "contributions",
      tip:
        githubContributions >= 365
          ? "Maximum reached."
          : `Add ${365 - githubContributions} more annual GitHub contributions.`,
    },
    {
      key: "contests",
      label: "Contests attended",
      points: Math.round(contestsPoints),
      maxPoints: 150,
      currentValue: contestsAttended,
      targetValue: 20,
      unit: "contests",
      tip:
        contestsAttended >= 20
          ? "Maximum reached."
          : `Participate in ${20 - contestsAttended} more rated contests.`,
    },
    {
      key: "profile",
      label: "Profile completeness",
      points: profilePoints,
      maxPoints: 100,
      currentValue: checklistDone,
      targetValue: 5,
      unit: "items",
      tip:
        checklistDone >= 5
          ? "All 5 checklist items complete."
          : `Complete ${5 - checklistDone} remaining profile checklist item${5 - checklistDone === 1 ? "" : "s"}.`,
    },
  ]

  return {
    total,
    parts,
    checklist,
    profileCompletionPct: profilePoints,
    totalProblems,
    highestRating,
    highestRatingPlatform,
    githubContributions,
    contestsAttended,
  }
}

export function computeCodeHiringScore(student: any): number {
  return getCodeHiringScoreBreakdown(student).total
}
