/**
 * Pure, framework-agnostic access-control helpers.
 * Zero Next.js or MongoDB imports so they can be unit-tested directly with node:test.
 */

export type Role = "student" | "college" | "recruiter" | "admin"

export interface SessionUser {
  _id?: { toString(): string } | string
  role?: string
  collegeCode?: string
  [key: string]: any
}

export interface AccessDecision {
  allowed: boolean
  status: 200 | 401 | 403
  error: string | null
  userId: string | null
}

export function getSessionUserId(user: SessionUser | null | undefined): string | null {
  if (!user || user._id == null) return null
  const id = typeof user._id === "string" ? user._id : user._id.toString()
  return id.trim() ? id : null
}

/**
 * Checks that a session user exists and (when allowedRoles is given) matches one of the roles.
 * Returns 401 for unauthenticated requests and 403 for wrong role.
 */
export function evaluateSessionAndRole(
  user: SessionUser | null | undefined,
  allowedRoles?: Role[],
): AccessDecision {
  const userId = getSessionUserId(user)
  if (!user || !userId) {
    return { allowed: false, status: 401, error: "Not authenticated", userId: null }
  }
  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role as Role)) {
    return { allowed: false, status: 403, error: "Forbidden", userId: null }
  }
  return { allowed: true, status: 200, error: null, userId }
}

/**
 * Checks whether the session user owns a resource by ownerId (or is admin).
 */
export function isOwnerOrAdmin(
  user: SessionUser | null | undefined,
  ownerId: string | { toString(): string } | null | undefined,
): boolean {
  const userId = getSessionUserId(user)
  if (!user || !userId) return false
  if (user.role === "admin") return true
  if (ownerId == null) return false
  const normalizedOwner = typeof ownerId === "string" ? ownerId : ownerId.toString()
  return normalizedOwner === userId
}

/**
 * Checks whether the session user owns a hiring drive (recruiterId/postedBy) or is admin.
 */
export function isDriveOwnerOrAdmin(
  user: SessionUser | null | undefined,
  drive: Record<string, any> | null | undefined,
): boolean {
  if (!drive) return false
  return isOwnerOrAdmin(user, drive.recruiterId) || isOwnerOrAdmin(user, drive.postedBy)
}

/**
 * Checks whether the session user owns a job posting (recruiterId) or is admin.
 */
export function isJobOwnerOrAdmin(
  user: SessionUser | null | undefined,
  job: Record<string, any> | null | undefined,
): boolean {
  if (!job) return false
  return isOwnerOrAdmin(user, job.recruiterId)
}

/**
 * Checks whether the session user owns a shortlist (recruiterId) or is admin.
 */
export function isShortlistOwnerOrAdmin(
  user: SessionUser | null | undefined,
  shortlist: Record<string, any> | null | undefined,
): boolean {
  if (!shortlist) return false
  return isOwnerOrAdmin(user, shortlist.recruiterId)
}

/**
 * Checks whether a password hash is in the legacy SHA-256 hex format.
 */
export function isLegacySha256Hash(hash: string): boolean {
  return typeof hash === "string" && /^[a-f0-9]{64}$/i.test(hash)
}
