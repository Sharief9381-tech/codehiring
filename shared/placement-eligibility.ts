/**
 * Phase 29.4 — Deterministic Placement Eligibility Evaluator.
 * Pure module (zero Next.js / MongoDB imports) — directly unit-testable.
 *
 * AI never makes final eligibility or hiring decisions. Every decision returns
 * an explicit, human-readable list of passed/failed/missing reasons.
 */

export interface EligibilityRules {
  allowedGraduationYears?: number[]
  allowedDepartments?: string[]
  minCgpa?: number | null
  maxActiveBacklogs?: number | null
  requiredSkills?: string[]
  allowAlreadyPlaced?: boolean
  maxExistingOffers?: number | null
  minProblemsSolved?: number | null
}

export interface StudentEligibilityCandidate {
  graduationYear?: number | null
  department?: string | null
  cgpa?: number | null
  activeBacklogs?: number | null
  skills?: string[] | null
  isPlaced?: boolean
  acceptedOfferCount?: number | null
  problemsSolved?: number | null
  membershipVerified?: boolean
}

export interface EligibilityCheckDetail {
  criterion: string
  status: "passed" | "failed" | "missing_data"
  message: string
}

export interface EligibilityResult {
  eligible: boolean
  needsHumanReview: boolean
  checks: EligibilityCheckDetail[]
  summary: string
}

function norm(s: string): string {
  return String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ")
}

export function evaluatePlacementEligibility(
  student: StudentEligibilityCandidate,
  rules: EligibilityRules,
): EligibilityResult {
  const checks: EligibilityCheckDetail[] = []

  // Verified membership requirement for campus drives
  if (student.membershipVerified === false) {
    checks.push({
      criterion: "college_membership",
      status: "failed",
      message: "College membership is not yet verified.",
    })
  } else if (student.membershipVerified === true) {
    checks.push({
      criterion: "college_membership",
      status: "passed",
      message: "Verified college membership.",
    })
  }

  if (Array.isArray(rules.allowedGraduationYears) && rules.allowedGraduationYears.length > 0) {
    const gy = student.graduationYear
    if (typeof gy !== "number" || !Number.isFinite(gy)) {
      checks.push({
        criterion: "graduation_year",
        status: "missing_data",
        message: "Graduation year is not recorded on the student profile.",
      })
    } else if (rules.allowedGraduationYears.includes(gy)) {
      checks.push({
        criterion: "graduation_year",
        status: "passed",
        message: `Graduation year ${gy} is eligible.`,
      })
    } else {
      checks.push({
        criterion: "graduation_year",
        status: "failed",
        message: `Graduation year ${gy} is outside allowed batches (${rules.allowedGraduationYears.join(", ")}).`,
      })
    }
  }

  if (Array.isArray(rules.allowedDepartments) && rules.allowedDepartments.length > 0) {
    const allowed = new Set(rules.allowedDepartments.map(norm).filter(Boolean))
    const dept = norm(student.department ?? "")
    if (!dept) {
      checks.push({
        criterion: "department",
        status: "missing_data",
        message: "Department is not recorded on the student profile.",
      })
    } else if (allowed.has(dept)) {
      checks.push({
        criterion: "department",
        status: "passed",
        message: `Department "${student.department}" is eligible.`,
      })
    } else {
      checks.push({
        criterion: "department",
        status: "failed",
        message: `Department "${student.department}" is not in the eligible department list.`,
      })
    }
  }

  if (typeof rules.minCgpa === "number" && Number.isFinite(rules.minCgpa) && rules.minCgpa > 0) {
    if (typeof student.cgpa !== "number" || !Number.isFinite(student.cgpa)) {
      checks.push({
        criterion: "cgpa",
        status: "missing_data",
        message: "Academic CGPA is not recorded; human review required.",
      })
    } else if (student.cgpa >= rules.minCgpa) {
      checks.push({
        criterion: "cgpa",
        status: "passed",
        message: `CGPA ${student.cgpa.toFixed(2)} meets minimum ${rules.minCgpa.toFixed(2)}.`,
      })
    } else {
      checks.push({
        criterion: "cgpa",
        status: "failed",
        message: `CGPA ${student.cgpa.toFixed(2)} is below minimum ${rules.minCgpa.toFixed(2)}.`,
      })
    }
  }

  if (typeof rules.maxActiveBacklogs === "number" && Number.isFinite(rules.maxActiveBacklogs) && rules.maxActiveBacklogs >= 0) {
    if (typeof student.activeBacklogs !== "number" || !Number.isFinite(student.activeBacklogs)) {
      checks.push({
        criterion: "active_backlogs",
        status: "missing_data",
        message: "Active backlog count is not recorded; human review required.",
      })
    } else if (student.activeBacklogs <= rules.maxActiveBacklogs) {
      checks.push({
        criterion: "active_backlogs",
        status: "passed",
        message: `Active backlogs (${student.activeBacklogs}) within limit (${rules.maxActiveBacklogs}).`,
      })
    } else {
      checks.push({
        criterion: "active_backlogs",
        status: "failed",
        message: `Active backlogs (${student.activeBacklogs}) exceed allowed maximum (${rules.maxActiveBacklogs}).`,
      })
    }
  }

  if (Array.isArray(rules.requiredSkills) && rules.requiredSkills.length > 0) {
    const owned = new Set((student.skills ?? []).map(norm).filter(Boolean))
    const missing = rules.requiredSkills.filter((sk) => !owned.has(norm(sk)))
    if (missing.length === 0) {
      checks.push({
        criterion: "required_skills",
        status: "passed",
        message: "All required skills are listed on the student profile.",
      })
    } else {
      checks.push({
        criterion: "required_skills",
        status: "failed",
        message: `Missing required skill(s): ${missing.join(", ")}.`,
      })
    }
  }

  if (rules.allowAlreadyPlaced === false && student.isPlaced === true) {
    checks.push({
      criterion: "placement_policy",
      status: "failed",
      message: "Student is already marked placed under current institutional policy.",
    })
  }

  if (typeof rules.maxExistingOffers === "number" && Number.isFinite(rules.maxExistingOffers)) {
    const offers = student.acceptedOfferCount ?? 0
    if (offers > rules.maxExistingOffers) {
      checks.push({
        criterion: "existing_offers",
        status: "failed",
        message: `Existing accepted offers (${offers}) exceed policy cap (${rules.maxExistingOffers}).`,
      })
    } else {
      checks.push({
        criterion: "existing_offers",
        status: "passed",
        message: `Existing accepted offers (${offers}) within policy cap (${rules.maxExistingOffers}).`,
      })
    }
  }

  if (typeof rules.minProblemsSolved === "number" && Number.isFinite(rules.minProblemsSolved) && rules.minProblemsSolved > 0) {
    if (typeof student.problemsSolved !== "number" || !Number.isFinite(student.problemsSolved)) {
      checks.push({
        criterion: "problems_solved",
        status: "missing_data",
        message: "Coding problems solved is unavailable (platform not connected or not synced).",
      })
    } else if (student.problemsSolved >= rules.minProblemsSolved) {
      checks.push({
        criterion: "problems_solved",
        status: "passed",
        message: `${student.problemsSolved} problems solved meets minimum ${rules.minProblemsSolved}.`,
      })
    } else {
      checks.push({
        criterion: "problems_solved",
        status: "failed",
        message: `${student.problemsSolved} problems solved is below minimum ${rules.minProblemsSolved}.`,
      })
    }
  }

  const failed = checks.filter((c) => c.status === "failed")
  const missing = checks.filter((c) => c.status === "missing_data")
  const eligible = failed.length === 0 && missing.length === 0
  const needsHumanReview = failed.length === 0 && missing.length > 0

  const summary = eligible
    ? "Meets all configured eligibility criteria."
    : needsHumanReview
      ? `Requires human review: ${missing.length} criterion/criteria missing recorded data.`
      : `Not eligible: ${failed.length} criterion/criteria not met.`

  return { eligible, needsHumanReview, checks, summary }
}
