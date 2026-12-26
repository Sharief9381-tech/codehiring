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

export {
  evaluateSessionAndRole,
  getSessionUserId,
  isDriveOwnerOrAdmin,
  isJobOwnerOrAdmin,
  isOwnerOrAdmin,
  isShortlistOwnerOrAdmin,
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
