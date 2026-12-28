/**
 * Pure, framework-agnostic access-control helpers.
 * Supports centralized role families and immediately blocks suspended accounts.
 * Zero Next.js or MongoDB imports so they can be unit-tested directly with node.
 */

export type Role =
  | "student"
  | "college"
  | "college_admin"
  | "placement_officer"
  | "recruiter"
  | "company_admin"
  | "admin"
  | "super_admin"

export interface SessionUser {
  _id?: { toString(): string } | string
  role?: string
  collegeCode?: string
  collegeId?: string
  companyId?: string
  accountStatus?: string
  verificationStatus?: string
  [key: string]: any
}

export interface AccessDecision {
  allowed: boolean
  status: 200 | 401 | 403
  error: string | null
  userId: string | null
}

export function getCanonicalRoleFamily(role: string | undefined): "student" | "college" | "recruiter" | "admin" | null {
  switch (role) {
    case "student":
      return "student"
    case "college":
    case "college_admin":
    case "placement_officer":
      return "college"
    case "recruiter":
    case "company_admin":
      return "recruiter"
    case "admin":
    case "super_admin":
      return "admin"
    default:
      return null
  }
}

export function getSessionUserId(user: SessionUser | null | undefined): string | null {
  if (!user || user._id == null) return null
  const id = typeof user._id === "string" ? user._id : user._id.toString()
  return id.trim() ? id : null
}

/**
 * Checks that a session user exists, is not suspended, and matches allowedRoles
 * (directly or via canonical role family such as super_admin -> admin,
 * college_admin/placement_officer -> college, company_admin -> recruiter).
 */
export function evaluateSessionAndRole(
  user: SessionUser | null | undefined,
  allowedRoles?: Role[],
): AccessDecision {
  const userId = getSessionUserId(user)
  if (!user || !userId) {
    return { allowed: false, status: 401, error: "Not authenticated", userId: null }
  }
  if (user.accountStatus === "suspended" || user.verificationStatus === "suspended") {
    return { allowed: false, status: 403, error: "Account suspended", userId: null }
  }
  if (allowedRoles && allowedRoles.length > 0) {
    const userRole = String(user.role ?? "")
    const userFamily = getCanonicalRoleFamily(userRole)
    const allowed = allowedRoles.some((r) => {
      if (r === userRole) return true
      // Grant access when an elevated/specialized role belongs to the required family
      return userFamily !== null && r === userFamily
    })
    if (!allowed) {
      return { allowed: false, status: 403, error: "Forbidden", userId: null }
    }
  }
  return { allowed: true, status: 200, error: null, userId }
}

export function isAdminRole(role: string | undefined): boolean {
  return role === "admin" || role === "super_admin"
}

export function isOwnerOrAdmin(
  user: SessionUser | null | undefined,
  ownerId: string | { toString(): string } | null | undefined,
): boolean {
  const userId = getSessionUserId(user)
  if (!user || !userId) return false
  if (isAdminRole(user.role)) return true
  if (ownerId == null) return false
  const normalizedOwner = typeof ownerId === "string" ? ownerId : ownerId.toString()
  return normalizedOwner === userId
}

export function isSameOrgOrAdmin(
  user: SessionUser | null | undefined,
  orgField: "collegeId" | "companyId",
  targetOrgId: string | null | undefined,
): boolean {
  if (!user) return false
  if (isAdminRole(user.role)) return true
  if (!targetOrgId) return false
  return Boolean(user[orgField] && String(user[orgField]) === String(targetOrgId))
}

export function isDriveOwnerOrAdmin(
  user: SessionUser | null | undefined,
  drive: Record<string, any> | null | undefined,
): boolean {
  if (!user || !drive) return false
  if (isAdminRole(user.role)) return true
  if (isOwnerOrAdmin(user, drive.recruiterId) || isOwnerOrAdmin(user, drive.postedBy)) return true
  const family = getCanonicalRoleFamily(user.role)
  if (family === "recruiter" && drive.companyId && isSameOrgOrAdmin(user, "companyId", drive.companyId)) {
    return true
  }
  if (family === "college" && drive.collegeId && isSameOrgOrAdmin(user, "collegeId", drive.collegeId)) {
    return true
  }
  return false
}

export function isJobOwnerOrAdmin(
  user: SessionUser | null | undefined,
  job: Record<string, any> | null | undefined,
): boolean {
  if (!user || !job) return false
  if (isAdminRole(user.role)) return true
  if (isOwnerOrAdmin(user, job.recruiterId)) return true
  const family = getCanonicalRoleFamily(user.role)
  if (family === "recruiter" && job.companyId && isSameOrgOrAdmin(user, "companyId", job.companyId)) {
    return true
  }
  if (family === "college" && job.collegeId && isSameOrgOrAdmin(user, "collegeId", job.collegeId)) {
    return true
  }
  return false
}

export function isShortlistOwnerOrAdmin(
  user: SessionUser | null | undefined,
  shortlist: Record<string, any> | null | undefined,
): boolean {
  if (!user || !shortlist) return false
  if (isAdminRole(user.role)) return true
  if (isOwnerOrAdmin(user, shortlist.recruiterId)) return true
  if (
    getCanonicalRoleFamily(user.role) === "recruiter" &&
    shortlist.companyId &&
    isSameOrgOrAdmin(user, "companyId", shortlist.companyId)
  ) {
    return true
  }
  return false
}

export function isLegacySha256Hash(hash: string): boolean {
  return typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash)
}
