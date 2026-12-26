import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { z } from "zod"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { Analytics, getVisitorInfo } from "@/backend/lib/analytics"
import { findUserByEmail, verifyPassword, createSession } from "@/backend/lib/auth"
import { rateLimit, getIP } from "@/backend/lib/rate-limit"
import type { UserRole } from "@/shared/types"

const LoginSchema = z.object({
  email:    z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
})

export async function POST(request: Request) {
  // Rate limit: 10 attempts per 15 minutes per IP
  const ip  = getIP(request)
  const rl  = rateLimit(ip, "login", 10, 15 * 60 * 1000)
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
    // Validate body
    const parsed = LoginSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }
    const { email, password } = parsed.data

    // Fallback if DB not available — call logic directly (no HTTP self-fetch)
    if (!isDatabaseAvailable()) {
      const {
        findUserByEmail: fbFind,
        verifyPassword:  fbVerify,
        createSession:   fbSession,
      } = await import("@/backend/lib/auth-fallback")
      const cookieStore = await cookies()
      const fbUser = await fbFind(email)
      if (!fbUser) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
      const valid = await fbVerify(password, fbUser.password as string)
      if (!valid) return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
      const token     = await fbSession(fbUser._id as string, fbUser.role as UserRole)
      const redirectTo = `/${fbUser.role}/dashboard`
      cookieStore.set("session_token", token, {
        httpOnly: true,
        secure:   process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge:   7 * 24 * 60 * 60,
        path:     "/",
      })
      // Non-httpOnly role cookie — readable by Edge middleware for route protection
      cookieStore.set("session_role", fbUser.role as string, {
        httpOnly: false,
        secure:   process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge:   7 * 24 * 60 * 60,
        path:     "/",
      })
      const { password: _, ...safe } = fbUser
      return NextResponse.json({ success: true, user: safe, redirectTo })
    }

    const cookieStore = await cookies()
    const user = await findUserByEmail(email)

    if (!user) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    const isValidPassword = await verifyPassword(password, user.password as string)
    if (!isValidPassword) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 })
    }

    const token      = await createSession(user._id?.toString() as string, user.role as UserRole)
    const redirectTo = `/${user.role}/dashboard`

    cookieStore.set("session_token", token, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge:   7 * 24 * 60 * 60,
      path:     "/",
    })
    // Non-httpOnly role cookie — readable by Edge middleware for route protection
    cookieStore.set("session_role", user.role as string, {
      httpOnly: false,
      secure:   process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge:   7 * 24 * 60 * 60,
      path:     "/",
    })

    const { password: _, ...userWithoutPassword } = user

    // Track analytics (non-blocking)
    const visitorInfo = getVisitorInfo(request)
    Analytics.track({
      type:     "user_login",
      userId:   user._id?.toString(),
      userRole: user.role,
      metadata: { email: user.email, name: user.name },
    }, visitorInfo).catch(() => {})

    return NextResponse.json({ success: true, user: userWithoutPassword, redirectTo })
  } catch (error) {
    console.error("Login error:", error)
    const msg = error instanceof Error ? error.message : "Unknown error"
    if (msg.includes("ETIMEOUT") || msg.includes("connect") || msg.includes("MongoDB")) {
      return NextResponse.json(
        { error: "Database connection failed. Please try again in a moment." },
        { status: 503 },
      )
    }
    return NextResponse.json({ error: "Failed to login" }, { status: 500 })
  }
}
