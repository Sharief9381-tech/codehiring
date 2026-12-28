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
import type { UserRole } from "@/shared/types"

const LoginSchema = z.object({
  email:    z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
})

export async function POST(request: Request) {
  // Rate limit: strict 10 attempts / 15 min in production; relaxed in local dev to avoid loopback lockouts
  const ip = getIP(request)
  const loginLimit = process.env.NODE_ENV === "production" ? 10 : 100
  const rl = await rateLimitDistributed(ip, "login", loginLimit, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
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

    if (!isDatabaseAvailable()) {
      return NextResponse.json(
        { error: "Authentication service temporarily unavailable." },
        { status: 503 },
      )
    }

    const user = await findUserByEmail(email)
    if (!user) {
      return NextResponse.json({ error: "No account exists with this email." }, { status: 404 })
    }

    const userId = user._id?.toString()
    if (!userId) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    // Verifies bcrypt or legacy SHA-256 hash; upgrades legacy hashes to bcrypt on success
    const { valid } = await verifyPasswordAndUpgrade(userId, password, user.password as string)
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    const role = user.role as UserRole
    const token = await createSession(userId, role)
    const redirectTo = role === "admin" ? "/admin" : `/${role}/dashboard`

    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
    const isSecureCookie = forwardedProto
      ? forwardedProto === "https"
      : request.url.startsWith("https://")

    const cookieStore = await cookies()
    cookieStore.set("session_token", token, {
      httpOnly: true,
      secure:   isSecureCookie,
      sameSite: "lax",
      maxAge:   7 * 24 * 60 * 60,
      path:     "/",
    })
    // Non-httpOnly role cookie — used only for Edge redirect hints; all APIs verify DB session
    cookieStore.set("session_role", role, {
      httpOnly: false,
      secure:   isSecureCookie,
      sameSite: "lax",
      maxAge:   7 * 24 * 60 * 60,
      path:     "/",
    })

    const safeUser = sanitizeUser(user)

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
