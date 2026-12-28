/**
 * Centralized authentication, role, ownership, and secret guards for API routes.
 * Re-exports pure ownership/role helpers from ./access-control.
 */
import crypto from "crypto"
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/backend/lib/auth"
import type { UserRole } from "@/shared/types"
import {
  evaluateSessionAndRole,
  getSessionUserId,
  isDriveOwnerOrAdmin,
  isJobOwnerOrAdmin,
  isOwnerOrAdmin,
  isShortlistOwnerOrAdmin,
} from "./access-control"
import { hasPermission, isOrganizationStatusAllowed, isVerifiedCollegeStaffMembership, isVerifiedRecruiterMembership, normalizeCanonicalRole, type CanonicalRole, type Permission } from "./rbac"
import { logAccessEvent } from "./access-audit"
import { ECOSYSTEM_COLLECTIONS, isOrganizationVerified } from "./models/ecosystem"
import { getDatabase, isDatabaseAvailable } from "./database"

export {
  evaluateSessionAndRole,
  getSessionUserId,
  isDriveOwnerOrAdmin,
  isJobOwnerOrAdmin,
  isOwnerOrAdmin,
  isShortlistOwnerOrAdmin,
  hasPermission,
  normalizeCanonicalRole,
}

export interface AuthGuardSuccess {
  user: Record<string, any>
  userId: string
  response: null
}

export interface AuthGuardFailure {
  user: null
  userId: null
  response: NextResponse
}

export type AuthGuardResult = AuthGuardSuccess | AuthGuardFailure

/**
 * Constant-time string comparison safe against different lengths.
 */
export function isSafeSecretEqual(
  provided: string | null | undefined,
  expected: string | null | undefined,
): boolean {
  if (!provided || !expected) return false
  const a = Buffer.from(provided, "utf8")
  const b = Buffer.from(expected, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

/**
 * Shared session + optional role check for protected API routes.
 * Returns HTTP 401 when unauthenticated and HTTP 403 when the role does not match.
 */
export async function requireSessionAndRole(allowedRoles?: UserRole[]): Promise<AuthGuardResult> {
  const user = (await getCurrentUser()) as Record<string, any> | null
  const decision = evaluateSessionAndRole(user, allowedRoles as any)
  if (!decision.allowed || !user || !decision.userId) {
    return {
      user: null,
      userId: null,
      response: NextResponse.json({ error: decision.error }, { status: decision.status }),
    }
  }
  return { user, userId: decision.userId, response: null }
}

export async function requireAuth(): Promise<AuthGuardResult> {
  return requireSessionAndRole()
}

export async function requireRole(allowedRoles: UserRole[]): Promise<AuthGuardResult> {
  return requireSessionAndRole(allowedRoles)
}

export interface AuthenticatedGuardResult {
  user: Record<string, any> | null
  userId: string | null
  canonicalRole: CanonicalRole | null
  response: NextResponse | null
}

/**
 * Centralized Phase 2 authentication check returning the canonical RBAC role.
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedGuardResult> {
  const res = await requireSessionAndRole()
  if (res.response || !res.user) {
    return { user: null, userId: null, canonicalRole: null, response: res.response }
  }
  return {
    user: res.user,
    userId: res.userId,
    canonicalRole: normalizeCanonicalRole(res.user.role),
    response: null,
  }
}

/**
 * Centralized Phase 2 permission guard (deny by default).
 * Logs denied attempts to `audit_logs` without exposing internal details.
 */
export async function requirePermission(permission: Permission): Promise<AuthGuardResult> {
  const res = await requireSessionAndRole()
  if (res.response || !res.user || !res.userId) return res
  if (!hasPermission(res.user.role, permission)) {
    void logAccessEvent({
      actorId: res.userId,
      actorRole: String(res.user.role ?? "unknown"),
      organizationId: res.user.collegeId ?? res.user.companyId ?? null,
      action: `permission_denied:${permission}`,
      entityType: "route",
      entityId: permission,
      outcome: "denied",
      reason: "insufficient_permission",
    })
    return {
      user: null,
      userId: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    }
  }
  return res
}

/**
 * STRICT organization verification & authoritative membership guard.
 * - Denies missing, pending, pending_verification, under_review, additional_info_required,
 *   rejected, suspended, and revoked statuses by default (no legacy bypass).
 * - Requires an authoritative collegeId / companyId bound to a VERIFIED org record.
 * - Requires an active verified/approved membership document in MongoDB.
 */
export async function requireVerifiedOrganization(
  user: Record<string, any>,
  kind: "college" | "company",
  options: { allowLegacyUnset?: boolean } = {},
): Promise<NextResponse | null> {
  const role = normalizeCanonicalRole(user?.role)
  if (role === "SUPER_ADMIN") return null

  const actorId = getSessionUserId(user) ?? "unknown"
  const statusCheck = isOrganizationStatusAllowed(user?.verificationStatus, {
    allowLegacyUnset: options.allowLegacyUnset === true,
  })
  if (!statusCheck.allowed) {
    void logAccessEvent({
      actorId,
      actorRole: String(user?.role ?? "unknown"),
      organizationId: kind === "college" ? user?.collegeId : user?.companyId,
      action: `org_verification_blocked:${kind}`,
      entityType: kind,
      entityId: String((kind === "college" ? user?.collegeId : user?.companyId) ?? ""),
      outcome: "denied",
      reason: statusCheck.reason ?? "unverified",
    })
    return NextResponse.json({ error: statusCheck.reason ?? "Organization not verified." }, { status: 403 })
  }

  const orgId = String((kind === "college" ? user?.collegeId : user?.companyId) ?? "").trim()
  if (!orgId) {
    void logAccessEvent({
      actorId,
      actorRole: String(user?.role ?? "unknown"),
      organizationId: null,
      action: `org_id_missing:${kind}`,
      entityType: kind,
      entityId: "missing",
      outcome: "denied",
      reason: "authoritative_org_id_required",
    })
    return NextResponse.json(
      { error: `A verified ${kind} organization link is required before performing this action.` },
      { status: 403 },
    )
  }

  if (!isDatabaseAvailable()) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
  }

  const ok = await isOrganizationVerified(kind, orgId)
  if (!ok) {
    void logAccessEvent({
      actorId,
      actorRole: String(user?.role ?? "unknown"),
      organizationId: orgId,
      action: `org_not_verified:${kind}`,
      entityType: kind,
      entityId: orgId,
      outcome: "denied",
      reason: "organization_record_not_verified",
    })
    return NextResponse.json(
      { error: `Your ${kind} must be verified before performing this action.` },
      { status: 403 },
    )
  }

  // Enforce authoritative organization membership document in MongoDB
  const db = await getDatabase()
  if (kind === "company") {
    const membership = await db
      .collection(ECOSYSTEM_COLLECTIONS.recruiterMemberships)
      .findOne({ userId: actorId, companyId: orgId })
    if (!isVerifiedRecruiterMembership(membership as any, orgId)) {
      void logAccessEvent({
        actorId,
        actorRole: String(user?.role ?? "unknown"),
        organizationId: orgId,
        action: "recruiter_membership_required",
        entityType: "recruiter_membership",
        entityId: orgId,
        outcome: "denied",
        reason: "missing_or_unverified_company_membership",
      })
      return NextResponse.json(
        { error: "A verified company membership is required for this operation." },
        { status: 403 },
      )
    }
  } else {
    const membership = await db
      .collection(ECOSYSTEM_COLLECTIONS.collegeStaffMemberships)
      .findOne({ userId: actorId, collegeId: orgId })
    if (!isVerifiedCollegeStaffMembership(membership as any, orgId)) {
      void logAccessEvent({
        actorId,
        actorRole: String(user?.role ?? "unknown"),
        organizationId: orgId,
        action: "college_staff_membership_required",
        entityType: "college",
        entityId: orgId,
        outcome: "denied",
        reason: "missing_or_unverified_college_membership",
      })
      return NextResponse.json(
        { error: "A verified college staff membership is required for this operation." },
        { status: 403 },
      )
    }
  }

  return null
}

/**
 * Returns authoritative student IDs holding a verified membership for the given collegeId.
 */
export async function getVerifiedCollegeStudentIds(collegeId: string): Promise<string[]> {
  if (!collegeId || !isDatabaseAvailable()) return []
  const db = await getDatabase()
  const rows = await db
    .collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships)
    .find({ collegeId: String(collegeId).trim(), status: "verified" }, { projection: { studentId: 1 } })
    .toArray()
  return rows.map((r: any) => String(r.studentId)).filter(Boolean)
}

export function requireCollegeMembership(
  user: Record<string, any>,
  targetCollegeId: string | null | undefined,
): NextResponse | null {
  const role = normalizeCanonicalRole(user?.role)
  if (role === "SUPER_ADMIN") return null
  const callerCollegeId = String(user?.collegeId ?? "").trim()
  const target = String(targetCollegeId ?? "").trim()
  if (!callerCollegeId || !target || callerCollegeId !== target) {
    void logAccessEvent({
      actorId: getSessionUserId(user) ?? "unknown",
      actorRole: String(user?.role ?? "unknown"),
      organizationId: callerCollegeId || null,
      action: "college_membership_denied",
      entityType: "college",
      entityId: target || "missing",
      outcome: "denied",
      reason: "cross_college_access",
    })
    return NextResponse.json({ error: "Forbidden — organization mismatch." }, { status: 403 })
  }
  return null
}

export function requireCompanyMembership(
  user: Record<string, any>,
  targetCompanyId: string | null | undefined,
): NextResponse | null {
  const role = normalizeCanonicalRole(user?.role)
  if (role === "SUPER_ADMIN") return null
  const callerCompanyId = String(user?.companyId ?? "").trim()
  const target = String(targetCompanyId ?? "").trim()
  if (!callerCompanyId || !target || callerCompanyId !== target) {
    void logAccessEvent({
      actorId: getSessionUserId(user) ?? "unknown",
      actorRole: String(user?.role ?? "unknown"),
      organizationId: callerCompanyId || null,
      action: "company_membership_denied",
      entityType: "company",
      entityId: target || "missing",
      outcome: "denied",
      reason: "cross_company_access",
    })
    return NextResponse.json({ error: "Forbidden — organization mismatch." }, { status: 403 })
  }
  return null
}

export function requireResourceAccess(
  allowed: boolean,
  context: {
    actorId: string
    actorRole: string
    organizationId?: string | null
    entityType: "student" | "college" | "company" | "job" | "drive" | "resume" | "report" | "peer_comparison" | "placement_outcome" | "institutional_connection"
    entityId: string
    action: string
    status?: 403 | 404
    message?: string
  },
): NextResponse | null {
  if (allowed) return null
  void logAccessEvent({
    actorId: context.actorId,
    actorRole: context.actorRole,
    organizationId: context.organizationId ?? null,
    action: context.action,
    entityType: context.entityType,
    entityId: context.entityId,
    outcome: "denied",
    reason: context.message ?? "resource_access_denied",
  })
  const status = context.status ?? 403
  return NextResponse.json(
    { error: context.message ?? (status === 404 ? "Not found" : "Forbidden") },
    { status },
  )
}

/**
 * Strictly requires an authenticated session with role === "admin".
 */
export async function requireAdmin(): Promise<AuthGuardResult> {
  return requireSessionAndRole(["admin"])
}

/**
 * Validates cron endpoints using CRON_SECRET via Authorization Bearer header
 * or x-cron-secret header. Fails closed when CRON_SECRET is unset.
 */
export function requireCronSecret(req: Request): NextResponse | null {
  const expected = process.env.CRON_SECRET?.trim()
  if (!expected) {
    return NextResponse.json(
      { error: "CRON_SECRET is not configured on the server" },
      { status: 500 },
    )
  }

  const authHeader = req.headers.get("authorization") ?? ""
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : ""
  const headerToken = req.headers.get("x-cron-secret")?.trim() ?? ""
  const provided = bearerToken || headerToken

  if (!isSafeSecretEqual(provided, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  return null
}
