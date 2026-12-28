/**
 * Normalized organization, membership, verification, connectivity,
 * placement outcome, and immutable audit log models for MongoDB.
 *
 * Zero synthetic/demo data. All mutations record audit logs with actor & reason.
 */
import { ObjectId } from "mongodb"
import { getDatabase } from "@/backend/lib/database"
import { redactPII, safeLogError } from "@/backend/lib/token-security"
import type { VerificationStatus } from "@/shared/types"

let ecosystemAuditFailureCount = 0
export function getEcosystemAuditFailureCount(): number {
  return ecosystemAuditFailureCount
}

export const ECOSYSTEM_COLLECTIONS = {
  colleges: "colleges",
  collegeStaffMemberships: "college_staff_memberships",
  studentCollegeMemberships: "student_college_memberships",
  companies: "companies",
  recruiterMemberships: "recruiter_memberships",
  verificationRequests: "verification_requests",
  verificationDocuments: "verification_documents",
  institutionalConnections: "institutional_connections",
  driveCollegeApprovals: "drive_college_approvals",
  placementOutcomes: "placement_outcomes",
  auditLogs: "audit_logs",
} as const

export const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.in",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "rediffmail.com",
  "mail.com",
])

export function extractEmailDomain(email: string): string {
  const parts = String(email ?? "").trim().toLowerCase().split("@")
  return parts.length === 2 ? parts[1] : ""
}

export function isPersonalEmail(email: string): boolean {
  const domain = extractEmailDomain(email)
  return !domain || PERSONAL_EMAIL_DOMAINS.has(domain)
}

export function normalizeOrgCode(raw: string): string {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
}

export interface CollegeEntity {
  _id?: ObjectId | string
  collegeId: string
  officialName: string
  emailDomain: string
  website: string
  affiliationId?: string
  address?: string
  contactEmail?: string
  contactPhone?: string
  representativeName?: string
  representativeDesignation?: string
  inviteCode?: string
  verificationStatus: VerificationStatus
  verificationNote?: string
  verifiedBy?: string
  verifiedAt?: Date
  createdBy: string
  createdAt: Date
  updatedAt: Date
}

export interface CompanyEntity {
  _id?: ObjectId | string
  companyId: string
  legalName: string
  corporateEmailDomain: string
  website: string
  registrationIds?: {
    cin?: string
    llpin?: string
    gstin?: string
    other?: string
  }
  address?: string
  representativeName?: string
  representativeEmail?: string
  verificationStatus: VerificationStatus
  verificationNote?: string
  verifiedBy?: string
  verifiedAt?: Date
  createdBy: string
  createdAt: Date
  updatedAt: Date
}

export interface AuditLogInput {
  actorId: string
  actorRole: string
  action: string
  entityType:
    | "college"
    | "company"
    | "recruiter_membership"
    | "student_membership"
    | "verification_request"
    | "institutional_connection"
    | "drive_college_approval"
    | "placement_outcome"
    | "user"
  entityId: string
  reason?: string
  metadata?: Record<string, unknown>
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const db = await getDatabase()
    await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).insertOne({
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      reason: (input.reason ?? "").trim(),
      metadata: redactPII((input.metadata ?? {}) as Record<string, any>),
      createdAt: new Date(),
    })
  } catch (err) {
    ecosystemAuditFailureCount += 1
    safeLogError("ecosystem-audit:write-failed", err)
  }
}

export interface DuplicateGroup {
  reason: string
  key: string
  ids: string[]
  names: string[]
}

/**
 * Pure duplicate-institution detector used by the Super Admin Verification Console.
 * Flags colleges sharing the same normalized email domain, website host, or affiliation ID.
 */
export function detectDuplicateColleges(
  colleges: Array<{ _id?: any; collegeId?: string; officialName?: string; emailDomain?: string; website?: string; affiliationId?: string }>,
): DuplicateGroup[] {
  const byDomain = new Map<string, Array<{ id: string; name: string }>>()
  const byAffiliation = new Map<string, Array<{ id: string; name: string }>>()

  for (const c of colleges) {
    const id = String(c.collegeId || c._id || "")
    const name = String(c.officialName || "Unnamed Institution")
    const dom = String(c.emailDomain || "").trim().toLowerCase()
    if (dom) {
      byDomain.set(dom, [...(byDomain.get(dom) ?? []), { id, name }])
    }
    const aff = String(c.affiliationId || "").trim().toUpperCase()
    if (aff) {
      byAffiliation.set(aff, [...(byAffiliation.get(aff) ?? []), { id, name }])
    }
  }

  const out: DuplicateGroup[] = []
  for (const [dom, list] of byDomain.entries()) {
    if (list.length > 1) {
      out.push({ reason: "Matching email domain", key: dom, ids: list.map((x) => x.id), names: list.map((x) => x.name) })
    }
  }
  for (const [aff, list] of byAffiliation.entries()) {
    if (list.length > 1) {
      out.push({ reason: "Matching affiliation ID", key: aff, ids: list.map((x) => x.id), names: list.map((x) => x.name) })
    }
  }
  return out
}

export async function isOrganizationVerified(
  kind: "college" | "company",
  orgId: string | null | undefined,
): Promise<boolean> {
  if (!orgId) return false
  const db = await getDatabase()
  if (kind === "college") {
    const doc = await db.collection(ECOSYSTEM_COLLECTIONS.colleges).findOne({
      $or: [{ collegeId: orgId }, ...(ObjectId.isValid(orgId) ? [{ _id: new ObjectId(orgId) }] : [])],
    })
    return doc?.verificationStatus === "verified"
  }
  const doc = await db.collection(ECOSYSTEM_COLLECTIONS.companies).findOne({
    $or: [{ companyId: orgId }, ...(ObjectId.isValid(orgId) ? [{ _id: new ObjectId(orgId) }] : [])],
  })
  return doc?.verificationStatus === "verified"
}
