/**
 * Phase 30.6 & 30.8 — Canonical ATS Stage State Machine & Placement Aggregation.
 * Pure module (zero Next.js / MongoDB imports) — directly unit-testable.
 *
 * Clearly distinguishes unique placed students from total offers issued/accepted.
 */

export const ATS_STAGES = [
  "applied",
  "under_review",
  "shortlisted",
  "assessment",
  "interview",
  "selected",
  "offer_issued",
  "offer_accepted",
  "offer_declined",
  "rejected",
  "withdrawn",
] as const

export type AtsStage = (typeof ATS_STAGES)[number]

export const ATS_STAGE_LABELS: Readonly<Record<AtsStage, string>> = {
  applied: "Applied",
  under_review: "Under review",
  shortlisted: "Shortlisted",
  assessment: "Assessment",
  interview: "Interview",
  selected: "Selected",
  offer_issued: "Offer issued",
  offer_accepted: "Offer accepted",
  offer_declined: "Offer declined",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
}

export const ALLOWED_ATS_TRANSITIONS: Readonly<Record<AtsStage, ReadonlyArray<AtsStage>>> = {
  applied: ["under_review", "shortlisted", "assessment", "rejected", "withdrawn"],
  under_review: ["shortlisted", "assessment", "interview", "rejected", "withdrawn"],
  shortlisted: ["assessment", "interview", "selected", "rejected", "withdrawn"],
  assessment: ["interview", "selected", "rejected", "withdrawn"],
  interview: ["interview", "selected", "rejected", "withdrawn"],
  selected: ["offer_issued", "rejected", "withdrawn"],
  offer_issued: ["offer_accepted", "offer_declined", "withdrawn"],
  offer_accepted: ["withdrawn"],
  offer_declined: [],
  rejected: [],
  withdrawn: [],
}

export function canTransitionAtsStage(from: AtsStage, to: AtsStage): boolean {
  if (from === to) return true
  const allowed = ALLOWED_ATS_TRANSITIONS[from]
  return Array.isArray(allowed) && allowed.includes(to)
}

export const OFFER_STATUSES = [
  "issued",
  "accepted",
  "declined",
  "withdrawn",
  "expired",
] as const

export type OfferStatus = (typeof OFFER_STATUSES)[number]

export function isOfferActionable(offer: {
  status: OfferStatus
  expiresAt?: Date | string | null
}, nowMs = Date.now()): { actionable: boolean; reason?: string } {
  if (offer.status !== "issued") {
    return { actionable: false, reason: `Offer is already ${offer.status}.` }
  }
  if (offer.expiresAt) {
    const exp = new Date(offer.expiresAt).getTime()
    if (Number.isFinite(exp) && exp <= nowMs) {
      return { actionable: false, reason: "Offer has expired." }
    }
  }
  return { actionable: true }
}

export interface PlacementRecordLite {
  studentId: string
  status: OfferStatus | string
  packageLpa?: number | null
}

/**
 * Computes institutional placement counts accurately without conflating
 * multiple offers to the same student with unique placed students.
 */
export function summarizePlacements(
  records: ReadonlyArray<PlacementRecordLite>,
  eligibleStudentCount: number,
): {
  totalOffersIssued: number
  totalAcceptedOffers: number
  uniquePlacedStudents: number
  placementPercentage: number | null
  recordedCompensationCount: number
  averagePackageLpa: number | null
} {
  const issued = records.filter((r) =>
    ["issued", "accepted", "declined", "withdrawn", "expired"].includes(String(r.status)),
  )
  const accepted = records.filter((r) => String(r.status) === "accepted" || String(r.status) === "confirmed" || String(r.status) === "joined")
  const uniquePlaced = new Set(accepted.map((r) => String(r.studentId)).filter(Boolean))

  const compensations = accepted
    .map((r) => r.packageLpa)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0)

  const avg = compensations.length > 0
    ? Number((compensations.reduce((a, b) => a + b, 0) / compensations.length).toFixed(2))
    : null

  const pct = eligibleStudentCount > 0
    ? Number(((uniquePlaced.size / eligibleStudentCount) * 100).toFixed(1))
    : null

  return {
    totalOffersIssued: issued.length,
    totalAcceptedOffers: accepted.length,
    uniquePlacedStudents: uniquePlaced.size,
    placementPercentage: pct,
    recordedCompensationCount: compensations.length,
    averagePackageLpa: avg,
  }
}
