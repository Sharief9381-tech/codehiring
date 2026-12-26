/**
 * Centralized authentication, role, ownership, and secret guards for API routes.
 */
import crypto from "crypto"
import { NextResponse } from "next/server"
import { getCurrentUser } from "@/backend/lib/auth"
import type { UserRole } from "@/shared/types"

export interface AuthGuardSuccess {
  user: Record<string, any>
  response: null
}

export interface AuthGuardFailure {
  user: null
  response: NextResponse
}

export type AuthGuardResult = AuthGuardSuccess | AuthGuardFailure

/**
 * Constant-time string comparison safe against different lengths.
 */
export function isSafeSecretEqual(provided: string | null | undefined, expected: string | null | undefined): boolean {
  if (!provided || !expected) return false
  const a = Buffer.from(provided, "utf8")
  const b = Buffer.from(expected, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function requireAuth(): Promise<AuthGuardResult> {
  const user = await getCurrentUser()
  if (!user) {
    return {
      user: null,
      response: NextResponse.json({ error: "Not authenticated" }, { status: 401 }),
    }
  }
  return { user: user as Record<string, any>, response: null }
}

export async function requireRole(allowedRoles: UserRole[]): Promise<AuthGuardResult> {
  const auth = await requireAuth()
  if (auth.response) return auth
  if (!allowedRoles.includes(auth.user.role as UserRole)) {
    return {
      user: null,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    }
  }
  return auth
}

/**
 * Strictly requires an authenticated session with role === "admin".
 * Never checks hardcoded emails or query-string secrets.
 */
export async function requireAdmin(): Promise<AuthGuardResult> {
  return requireRole(["admin"])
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
      { status: 500 }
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

/**
 * Checks whether a user owns a hiring drive or is an admin.
 */
export function isDriveOwnerOrAdmin(user: Record<string, any>, drive: Record<string, any>): boolean {
  if (user.role === "admin") return true
  const userId = user._id?.toString?.() ?? String(user._id ?? "")
  if (!userId) return false
  return drive.recruiterId === userId || drive.postedBy === userId
}
