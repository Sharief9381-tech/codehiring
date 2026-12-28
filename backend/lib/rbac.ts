/**
 * Centralized Phase 2 RBAC, Ownership, Privacy, Field-Allowlist & Verification Policy.
 *
 * Pure module (zero Next.js or MongoDB imports) so the entire authorization matrix
 * can be unit-tested offline via `node --experimental-strip-types --test`.
 *
 * Design principle: DENY BY DEFAULT unless explicitly authorized.
 */

export type CanonicalRole =
  | "SUPER_ADMIN"
  | "COLLEGE_ADMIN"
  | "PLACEMENT_OFFICER"
  | "STUDENT"
  | "COMPANY_ADMIN"
  | "RECRUITER"

export type Permission =
  // Student
  | "student:profile:self"
  | "student:platforms:self"
  | "student:analytics:self"
  | "student:resume:self"
  | "student:opportunities:view"
  | "student:applications:self"
  | "student:interviews:self"
  | "student:compare:peer"
  | "student:privacy:self"
  // College
  | "college:org:manage"
  | "college:staff:manage"
  | "college:memberships:review"
  | "college:students:read"
  | "college:students:resume"
  | "college:drives:manage"
  | "college:jobs:manage"
  | "college:announcements:manage"
  | "college:reports:export"
  | "college:connections:manage"
  | "college:outcomes:manage"
  // Company / Recruiter
  | "company:org:manage"
  | "company:staff:manage"
  | "recruiter:jobs:manage"
  | "recruiter:candidates:discover"
  | "recruiter:applicants:manage"
  | "recruiter:shortlists:manage"
  | "recruiter:interviews:manage"
  | "recruiter:drives:manage"
  | "recruiter:connections:manage"
  | "recruiter:outcomes:manage"
  // Shared
  | "drive:delete"
  // Super Admin
  | "admin:verifications:manage"
  | "admin:memberships:investigate"
  | "admin:fraud:manage"
  | "admin:orgs:suspend"
  | "admin:audit:read"

/**
 * Lossless mapping from stored DB role strings (including legacy names)
 * to canonical RBAC roles. Unknown strings return null (deny by default).
 */
export function normalizeCanonicalRole(role: string | null | undefined): CanonicalRole | null {
  switch (String(role ?? "").trim().toLowerCase()) {
    case "super_admin":
    case "admin":
      return "SUPER_ADMIN"
    case "college_admin":
    case "college":
      return "COLLEGE_ADMIN"
    case "placement_officer":
      return "PLACEMENT_OFFICER"
    case "student":
      return "STUDENT"
    case "company_admin":
      return "COMPANY_ADMIN"
    case "recruiter":
      return "RECRUITER"
    default:
      return null
  }
}

export const ROLE_PERMISSIONS: Readonly<Record<CanonicalRole, ReadonlySet<Permission>>> = {
  STUDENT: new Set<Permission>([
    "student:profile:self",
    "student:platforms:self",
    "student:analytics:self",
    "student:resume:self",
    "student:opportunities:view",
    "student:applications:self",
    "student:interviews:self",
    "student:compare:peer",
    "student:privacy:self",
  ]),
  PLACEMENT_OFFICER: new Set<Permission>([
    "college:memberships:review",
    "college:students:read",
    "college:students:resume",
    "college:drives:manage",
    "college:jobs:manage",
    "college:announcements:manage",
    "college:reports:export",
    "college:connections:manage",
    "college:outcomes:manage",
  ]),
  COLLEGE_ADMIN: new Set<Permission>([
    "college:org:manage",
    "college:staff:manage",
    "college:memberships:review",
    "college:students:read",
    "college:students:resume",
    "college:drives:manage",
    "college:jobs:manage",
    "college:announcements:manage",
    "college:reports:export",
    "college:connections:manage",
    "college:outcomes:manage",
    "drive:delete",
  ]),
  RECRUITER: new Set<Permission>([
    "recruiter:jobs:manage",
    "recruiter:candidates:discover",
    "recruiter:applicants:manage",
    "recruiter:shortlists:manage",
    "recruiter:interviews:manage",
    "recruiter:drives:manage",
    "recruiter:connections:manage",
    "recruiter:outcomes:manage",
    "drive:delete",
  ]),
  COMPANY_ADMIN: new Set<Permission>([
    "company:org:manage",
    "company:staff:manage",
    "recruiter:jobs:manage",
    "recruiter:candidates:discover",
    "recruiter:applicants:manage",
    "recruiter:shortlists:manage",
    "recruiter:interviews:manage",
    "recruiter:drives:manage",
    "recruiter:connections:manage",
    "recruiter:outcomes:manage",
    "drive:delete",
  ]),
  SUPER_ADMIN: new Set<Permission>([
    "admin:verifications:manage",
    "admin:memberships:investigate",
    "admin:fraud:manage",
    "admin:orgs:suspend",
    "admin:audit:read",
    "college:memberships:review",
    "drive:delete",
  ]),
}

export function hasPermission(role: string | null | undefined, permission: Permission): boolean {
  const canonical = normalizeCanonicalRole(role)
  if (!canonical) return false
  return ROLE_PERMISSIONS[canonical].has(permission)
}

export const BLOCKED_ORG_STATUSES = new Set([
  "pending",
  "pending_verification",
  "under_review",
  "additional_info_required",
  "rejected",
  "suspended",
  "revoked",
])

/**
 * Checks whether an organization verificationStatus allows privileged actions.
 * STRICT BY DEFAULT: missing, empty, pending, under_review, additional_info_required,
 * rejected, suspended, and revoked statuses are ALL denied.
 * Only explicit `verified` status is allowed.
 */
export function isOrganizationStatusAllowed(
  status: string | null | undefined,
  options: { allowLegacyUnset?: boolean } = {},
): { allowed: boolean; reason: string | null } {
  const norm = String(status ?? "").trim().toLowerCase()
  if (!norm) {
    return options.allowLegacyUnset === true
      ? { allowed: true, reason: null }
      : { allowed: false, reason: "Organization verification status is missing. Verified status is required." }
  }
  if (norm === "verified") {
    return { allowed: true, reason: null }
  }
  if (norm === "revoked") {
    return { allowed: false, reason: "Organization verification has been revoked." }
  }
  if (norm === "suspended") {
    return { allowed: false, reason: "This organization is suspended." }
  }
  if (norm === "rejected") {
    return { allowed: false, reason: "Organization verification was rejected." }
  }
  if (BLOCKED_ORG_STATUSES.has(norm)) {
    return {
      allowed: false,
      reason: `Organization verification is currently ${norm.replace(/_/g, " ")}. Restricted actions require verified status.`,
    }
  }
  return { allowed: false, reason: "Organization verification status is not valid for this action." }
}

/**
 * Validates an authoritative recruiter_memberships database record.
 * Requires matching companyId, status === "approved", and verificationStatus === "verified".
 */
export function isVerifiedRecruiterMembership(
  membership: { companyId?: string | null; status?: string | null; verificationStatus?: string | null } | null | undefined,
  expectedCompanyId: string | null | undefined,
): boolean {
  if (!membership || !expectedCompanyId) return false
  if (String(membership.companyId ?? "").trim() !== String(expectedCompanyId).trim()) return false
  const status = String(membership.status ?? "").trim().toLowerCase()
  const verStatus = String(membership.verificationStatus ?? "").trim().toLowerCase()
  return status === "approved" && verStatus === "verified"
}

/**
 * Validates an authoritative college_staff_memberships database record.
 * Requires matching collegeId and active approved/verified status.
 */
export function isVerifiedCollegeStaffMembership(
  membership: { collegeId?: string | null; status?: string | null } | null | undefined,
  expectedCollegeId: string | null | undefined,
): boolean {
  if (!membership || !expectedCollegeId) return false
  if (String(membership.collegeId ?? "").trim() !== String(expectedCollegeId).trim()) return false
  const status = String(membership.status ?? "").trim().toLowerCase()
  return status === "approved" || status === "verified"
}

/**
 * Authoritative college-to-student scope check.
 * STRICT: requires matching database-backed `collegeId` and verified membership `collegeId`.
 * NEVER authorizes solely by college name, college code, or email domain.
 */
export function canCollegeAccessStudent(
  caller: { role?: string; collegeId?: string | null; collegeCode?: string | null } | null | undefined,
  student: { collegeId?: string | null; collegeCode?: string | null } | null | undefined,
  verifiedMembershipCollegeId?: string | null,
): boolean {
  if (!caller || !student) return false
  const role = normalizeCanonicalRole(caller.role)
  if (role === "SUPER_ADMIN") return true
  if (role !== "COLLEGE_ADMIN" && role !== "PLACEMENT_OFFICER") return false

  const callerCollegeId = String(caller.collegeId ?? "").trim()
  const membershipCollegeId = String(verifiedMembershipCollegeId ?? "").trim()
  if (!callerCollegeId || !membershipCollegeId) return false
  // If student record also carries a collegeId, it must not conflict with verified membership
  const studentCollegeId = String(student.collegeId ?? "").trim()
  if (studentCollegeId && studentCollegeId !== membershipCollegeId) return false

  return callerCollegeId === membershipCollegeId
}

/**
 * Checks whether a student can be discovered/viewed by a recruiter.
 * Applicants to the recruiter/company's own jobs/drives are always viewable by that org.
 */
export function evaluateStudentDiscoveryAccess(
  student: Record<string, any> | null | undefined,
  options: { isOwnApplicant: boolean; isAdmin?: boolean },
): { allowed: boolean; canViewPrivateContact: boolean; reason: string | null } {
  if (!student) return { allowed: false, canViewPrivateContact: false, reason: "not_found" }
  if (options.isAdmin) {
    return { allowed: true, canViewPrivateContact: true, reason: null }
  }
  if (student.accountStatus === "suspended" || student.verificationStatus === "suspended") {
    return { allowed: false, canViewPrivateContact: false, reason: "account_suspended" }
  }
  if (options.isOwnApplicant) {
    return { allowed: true, canViewPrivateContact: true, reason: null }
  }
  const privacy = (student.privacySettings && typeof student.privacySettings === "object")
    ? student.privacySettings
    : {}
  if (privacy.allowRecruiterDiscovery === false) {
    return { allowed: false, canViewPrivateContact: false, reason: "discovery_disabled" }
  }
  if (student.isOpenToWork === false && privacy.allowRecruiterDiscovery !== true) {
    return { allowed: false, canViewPrivateContact: false, reason: "not_open_to_work" }
  }
  return {
    allowed: true,
    canViewPrivateContact: privacy.showContactToRecruiters === true,
    reason: null,
  }
}

export const PROTECTED_USER_FIELDS = new Set([
  "_id",
  "id",
  "role",
  "password",
  "collegeId",
  "companyId",
  "collegeCode",
  "collegeMembershipStatus",
  "verificationStatus",
  "accountStatus",
  "emailVerified",
  "stats",
  "readinessScore",
  "overallRank",
  "sessionSeq",
  "resetToken",
  "resetTokenHash",
  "resetTokenExpires",
  "emailVerificationToken",
  "emailVerificationTokenHash",
  "emailVerificationExpires",
  "otp",
  "otpHash",
  "createdAt",
])

/**
 * Picks ONLY explicitly allowlisted fields from a client request body
 * and rejects/strips protected mass-assignment fields.
 */
export function sanitizeClientUpdate(
  body: Record<string, any> | null | undefined,
  allowedFields: Iterable<string>,
): { updates: Record<string, any>; rejectedProtected: string[] } {
  const allowed = new Set(allowedFields)
  const updates: Record<string, any> = {}
  const rejectedProtected: string[] = []
  if (!body || typeof body !== "object") return { updates, rejectedProtected }

  for (const [key, value] of Object.entries(body)) {
    if (value === undefined) continue
    if (PROTECTED_USER_FIELDS.has(key) && !allowed.has(key)) {
      rejectedProtected.push(key)
      continue
    }
    if (allowed.has(key)) {
      updates[key] = value
    }
  }
  return { updates, rejectedProtected }
}

export const VALID_JOB_APPLICATION_STATUSES = new Set([
  "applied",
  "under_review",
  "shortlisted",
  "assessment",
  "technical_interview",
  "hr_interview",
  "interview",
  "offer_sent",
  "offer_issued",
  "offer_accepted",
  "hired",
  "rejected",
  "withdrawn",
])

export const VALID_DRIVE_STATUSES = new Set([
  "draft",
  "scheduled",
  "applications_open",
  "active",
  "shortlisting",
  "assessment",
  "interview",
  "interviews",
  "offer_processing",
  "offers",
  "completed",
  "cancelled",
])

export function isValidJobApplicationStatus(status: string | null | undefined): boolean {
  return VALID_JOB_APPLICATION_STATUSES.has(String(status ?? "").trim())
}

export function isValidDriveStatus(status: string | null | undefined): boolean {
  return VALID_DRIVE_STATUSES.has(String(status ?? "").trim())
}

export function isSafeHttpUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false
  const s = raw.trim()
  if (!s) return true // empty string clears optional URL field
  try {
    const u = new URL(s)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}

export function sanitizeSafeFilename(raw: unknown, fallback = "download.pdf"): string {
  const cleaned = String(raw ?? "")
    .replace(/[\r\n"\\\/]/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120)
  return cleaned && cleaned !== "." && cleaned !== ".." ? cleaned : fallback
}

/**
 * Explicit allowlist projection for recruiter-facing student profile views.
 * Never spreads raw user documents and never exposes base64 resumeFile payloads
 * or sensitive auth fields. Contact fields are included ONLY when authorized.
 */
export function sanitizeRecruiterStudentView(
  student: Record<string, any>,
  opts: { canViewPrivateContact: boolean; platformSnapshots: Record<string, any>; latestSync: string | null },
) {
  return {
    _id: student._id?.toString?.() ?? student.id ?? "",
    name: student.name || "Unnamed Candidate",
    college: student.collegeName ?? "",
    collegeVerified: student.collegeMembershipStatus === "verified",
    branch: student.branch ?? "",
    degree: student.degree ?? "",
    graduationYear: student.graduationYear ?? null,
    location: student.location ?? "",
    bio: student.bio ?? "",
    skills: Array.isArray(student.skills) ? student.skills.filter((s: unknown) => typeof s === "string") : [],
    isOpenToWork: student.isOpenToWork !== false,
    ...(opts.canViewPrivateContact
      ? {
          email: student.email || null,
          phone: student.phone || null,
        }
      : {
          email: null,
          phone: null,
        }),
    resumeAvailable: Boolean(
      student.resumeUrl ||
      student.resumeFile?.fileName ||
      student.resume?.url ||
      student.resumeFilename,
    ),
    resumeUrl:
      opts.canViewPrivateContact &&
      typeof (student.resumeUrl || student.resume?.url) === "string" &&
      isSafeHttpUrl(student.resumeUrl || student.resume?.url)
        ? (student.resumeUrl || student.resume?.url)
        : null,
    resumeFilename:
      opts.canViewPrivateContact
        ? (student.resumeFilename || student.resumeFile?.fileName || student.resume?.filename || null)
        : null,
    projects: Array.isArray(student.projects) ? student.projects : [],
    experience: Array.isArray(student.experience)
      ? student.experience
      : Array.isArray(student.internships)
        ? student.internships
        : [],
    certifications: Array.isArray(student.certifications) ? student.certifications : [],
    portfolioUrl: isSafeHttpUrl(student.portfolioUrl || student.website) ? (student.portfolioUrl || student.website || null) : null,
    githubUrl: isSafeHttpUrl(student.githubUrl) ? (student.githubUrl || null) : null,
    linkedinUrl: isSafeHttpUrl(student.linkedinUrl) ? (student.linkedinUrl || null) : null,
    latestSync: opts.latestSync,
    platformSnapshots: opts.platformSnapshots,
    stats: student.stats ?? null,
    linkedPlatforms: student.linkedPlatforms ?? {},
  }
}
