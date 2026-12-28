import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { z } from "zod"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { Analytics, getVisitorInfo } from "@/backend/lib/analytics"
import {
  findUserByEmail,
  verifyPasswordAndUpgrade,
  createSession,
  sanitizeUser,
} from "@/backend/lib/auth"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { buildCookieOptions, getRoleSessionPolicy } from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"
import type { UserRole } from "@/shared/types"

const LoginSchema = z.object({
  email:    z.string().email("Invalid email address").max(254),
  password: z.string().min(1, "Password is required").max(128),
})

const GENERIC_AUTH_ERROR = "Invalid email or password."

export async function POST(request: Request) {
  const ip = getIP(request)
  const ipLimit = process.env.NODE_ENV === "production" ? 10 : 100
  const ipRl = await rateLimitDistributed(ip, "login-ip", ipLimit, 15 * 60 * 1000)
  if (!ipRl.allowed) {
    await logAuthEvent({ event: "login_throttled", outcome: "blocked", ip, reason: "ip_rate_limit" })
    return NextResponse.json(
      { error: "Too many login attempts. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.max(1, Math.ceil((ipRl.resetAt - Date.now()) / 1000))) },
      },
    )
  }

  try {
    const parsed = LoginSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }
    const email = parsed.data.email.trim().toLowerCase()
    const { password } = parsed.data

    // Account-based progressive throttling (mitigates distributed credential stuffing without permanent lockout)
    const acctLimit = process.env.NODE_ENV === "production" ? 5 : 50
    const acctRl = await rateLimitDistributed(email, "login-acct", acctLimit, 15 * 60 * 1000)
    if (!acctRl.allowed) {
      await logAuthEvent({ event: "login_throttled", outcome: "blocked", email, ip, reason: "account_rate_limit" })
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a few minutes and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((acctRl.resetAt - Date.now()) / 1000))) },
        },
      )
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json(
        { error: "Authentication service temporarily unavailable." },
        { status: 503 },
      )
    }

    const user = await findUserByEmail(email)
    if (!user) {
      await logAuthEvent({ event: "login_failed", outcome: "failure", email, ip, reason: "account_not_found" })
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 })
    }

    const userId = user._id?.toString()
    if (!userId) {
      await logAuthEvent({ event: "login_failed", outcome: "failure", email, ip, reason: "missing_user_id" })
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 })
    }

    // Block suspended / disabled accounts before issuing any session
    if ((user as any).accountStatus === "suspended" || (user as any).verificationStatus === "suspended") {
      await logAuthEvent({
        event: "login_suspended",
        outcome: "blocked",
        userId,
        role: user.role,
        email,
        ip,
        reason: "account_suspended",
      })
      return NextResponse.json(
        { error: "This account has been suspended. Please contact support." },
        { status: 403 },
      )
    }

    const { valid } = await verifyPasswordAndUpgrade(userId, password, user.password as string)
    if (!valid) {
      await logAuthEvent({ event: "login_failed", outcome: "failure", userId, role: user.role, email, ip, reason: "invalid_password" })
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 })
    }

    const role = user.role as UserRole
    const token = await createSession(userId, role)
    const { maxAgeMs } = getRoleSessionPolicy(role)
    const maxAgeSec = Math.floor(maxAgeMs / 1000)
    const redirectTo = role === "admin" ? "/admin" : `/${role}/dashboard`

    const cookieStore = await cookies()
    cookieStore.set("session_token", token, buildCookieOptions(request, maxAgeSec, true))
    cookieStore.set("session_role", role, buildCookieOptions(request, maxAgeSec, false))

    const safeUser = sanitizeUser(user)
    await logAuthEvent({ event: "login_success", outcome: "success", userId, role, email, ip })

    const visitorInfo = getVisitorInfo(request)
    Analytics.track({
      type:     "user_login",
      userId,
      userRole: role,
      metadata: {},
    }, visitorInfo).catch(() => {})

    return NextResponse.json({ success: true, user: safeUser, redirectTo })
  } catch (error) {
    const msg = error instanceof Error ? error.message : ""
    console.error("[login]", error instanceof Error ? error.name : "UnknownError")
    if (msg.includes("ETIMEOUT") || msg.includes("connect") || msg.includes("MongoDB")) {
      return NextResponse.json(
        { error: "Database connection failed. Please try again in a moment." },
        { status: 503 },
      )
    }
    return NextResponse.json({ error: "Failed to login" }, { status: 500 })
  }
}
