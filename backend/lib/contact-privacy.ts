/**
 * Phase 20 — Contact Privacy, Independent Consent Controls & Resume Redaction.
 * Pure Node module (zero Next.js / MongoDB imports) — directly unit-testable.
 *
 * PRIVACY BY DEFAULT: missing, null, or invalid values ALWAYS resolve to false.
 */

export const PRIVACY_COMMUNICATION_KEYS = [
  "allowPublicProfile",
  "allowRecruiterDiscovery",
  "allowCodingStatsVisibility",
  "allowPeerComparison",
  "allowCrossCollegeComparison",
  "allowDirectMessages",
  "allowInterviewInvitations",
  "showPhoneToRecruiters",
  "showEmailToRecruiters",
  "showResumeToRecruiters",
  "allowCollegeVisibility",
  "allowMarketingCommunications",
] as const

export type PrivacyCommunicationKey = (typeof PRIVACY_COMMUNICATION_KEYS)[number]

export type ContactField = "phone" | "email" | "whatsapp" | "address" | "resume"

export type NormalizedPrivacySettings = Record<PrivacyCommunicationKey, boolean>

export function normalizePrivacySettings(raw: unknown): NormalizedPrivacySettings {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const out = {} as NormalizedPrivacySettings
  for (const key of PRIVACY_COMMUNICATION_KEYS) {
    out[key] = src[key] === true
  }
  return out
}

export interface ContactPermissionRecord {
  studentId: string
  recipientId: string
  recipientOrgId?: string | null
  fields: ContactField[]
  purpose: string
  status: "pending" | "approved" | "rejected" | "withdrawn" | "expired"
  expiresAt?: Date | string | null
  revokedAt?: Date | string | null
}

/**
 * Evaluates whether a specific recruiter/recipient may access a specific student contact field.
 * Accepting a connection NEVER automatically discloses contact details — an explicit,
 * unexpired, non-revoked, approved permission covering that exact field is required.
 */
export function evaluateContactFieldAccess(params: {
  studentPrivacy: unknown
  field: ContactField
  permission: ContactPermissionRecord | null
  isBlocked: boolean
  isAuthorizedCollegeViewer?: boolean
  nowMs?: number
}): { allowed: boolean; reason: string } {
  if (params.isBlocked) {
    return { allowed: false, reason: "blocked" }
  }
  const now = params.nowMs ?? Date.now()
  const privacy = normalizePrivacySettings(params.studentPrivacy)

  // Authorized college viewer respects student's college visibility preference for institutional scope
  if (params.isAuthorizedCollegeViewer && privacy.allowCollegeVisibility) {
    return { allowed: true, reason: "authorized_college_visibility" }
  }

  // Global opt-in flag check for recruiters
  if (params.field === "email" && !privacy.showEmailToRecruiters && !params.permission) {
    return { allowed: false, reason: "email_private_by_default" }
  }
  if (params.field === "phone" && !privacy.showPhoneToRecruiters && !params.permission) {
    return { allowed: false, reason: "phone_private_by_default" }
  }
  if (params.field === "resume" && !privacy.showResumeToRecruiters && !params.permission) {
    return { allowed: false, reason: "resume_private_by_default" }
  }

  const perm = params.permission
  if (!perm) {
    return { allowed: false, reason: "explicit_consent_required" }
  }
  if (perm.revokedAt || perm.status === "withdrawn") {
    return { allowed: false, reason: "consent_withdrawn" }
  }
  if (perm.status !== "approved") {
    return { allowed: false, reason: `permission_${perm.status}` }
  }
  if (perm.expiresAt) {
    const exp = new Date(perm.expiresAt).getTime()
    if (!Number.isFinite(exp) || exp <= now) {
      return { allowed: false, reason: "permission_expired" }
    }
  }
  if (!Array.isArray(perm.fields) || !perm.fields.includes(params.field)) {
    return { allowed: false, reason: "field_not_approved" }
  }

  return { allowed: true, reason: "explicit_recipient_consent" }
}

/**
 * Redacts personal contact details (email, phone, WhatsApp, Indian PIN address hints)
 * from resume text previews before sharing with recruiters.
 */
export function redactResumeContactInfo(text: string): {
  redactedText: string
  redactedCount: number
} {
  let redactedCount = 0
  const replace = (pattern: RegExp, label: string, input: string) =>
    input.replace(pattern, () => {
      redactedCount++
      return label
    })

  let out = String(text ?? "")
  out = replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[EMAIL REDACTED]", out)
  out = replace(/(?:\+91[\s.-]?|\b0)?[6-9]\d{4}[\s.-]?\d{5}\b/g, "[PHONE REDACTED]", out)
  out = replace(/(?:\+\d{1,3}[\s.-]?)\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, "[PHONE REDACTED]", out)
  out = replace(/https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[^\s]+/gi, "[WHATSAPP REDACTED]", out)
  out = replace(/\b(?:PIN|Pincode)\s*[:.-]?\s*\d{6}\b/gi, "[ADDRESS REDACTED]", out)

  return { redactedText: out, redactedCount }
}
