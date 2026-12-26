import { NextResponse } from "next/server"
import { z } from "zod"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { hashPassword, findUserByResetToken, updateUser } from "@/backend/lib/auth"
import { rateLimit, getIP } from "@/backend/lib/rate-limit"

const ResetSchema = z.object({
  token:    z.string().min(1, "Token is required"),
  password: z.string()
    .min(8,  "Password must be at least 8 characters")
    .regex(/[A-Z]/,       "Password must contain at least one uppercase letter")
    .regex(/[a-z]/,       "Password must contain at least one lowercase letter")
    .regex(/[0-9]/,       "Password must contain at least one number")
    .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character"),
})

export async function POST(request: Request) {
  // Rate limit: 5 attempts per 15 minutes per IP
  const ip = getIP(request)
  const rl = rateLimit(ip, "reset-password", 5, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    )
  }

  try {
    const parsed = ResetSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }
    const { token, password } = parsed.data

    const hashedPassword = await hashPassword(password)

    // Try main DB first; only fall through to fallback if DB is unavailable
    if (isDatabaseAvailable()) {
      const user = await findUserByResetToken(token).catch(() => null)
      if (!user) {
        return NextResponse.json(
          { error: "Invalid or expired reset token" },
          { status: 400 },
        )
      }
      const userId = user._id?.toString()
      if (!userId) {
        return NextResponse.json({ error: "Invalid user record" }, { status: 400 })
      }
      await updateUser(userId, {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpires: null,
      })
      return NextResponse.json({ success: true })
    }

    // Fallback path — DB unavailable
    const { findUserByResetToken: fbFind, updateUser: fbUpdate } = await import("@/backend/lib/auth-fallback")
    const fbUser = await fbFind(token)
    if (!fbUser) {
      return NextResponse.json(
        { error: "Invalid or expired reset token" },
        { status: 400 },
      )
    }
    const userId = fbUser._id?.toString()
    if (!userId) {
      return NextResponse.json({ error: "Invalid user record" }, { status: 400 })
    }
    await fbUpdate(userId, {
      password: hashedPassword,
      resetToken: null,
      resetTokenExpires: null,
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Reset password error:", error)
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 })
  }
}
