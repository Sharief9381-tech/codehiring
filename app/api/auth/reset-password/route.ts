import { NextResponse } from "next/server"
import { z } from "zod"
import { isDatabaseAvailable, getDatabase } from "@/backend/lib/database"
import { hashPassword, findUserByResetToken, updateUser } from "@/backend/lib/auth"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { ObjectId } from "mongodb"

const ResetSchema = z.object({
  token:    z.string().min(1, "Token is required"),
  password: z.string()
    .min(8,  "Password must be at least 8 characters")
    .regex(/[A-Z]/,        "Password must contain at least one uppercase letter")
    .regex(/[a-z]/,        "Password must contain at least one lowercase letter")
    .regex(/[0-9]/,        "Password must contain at least one number")
    .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character"),
})

export async function POST(request: Request) {
  const ip = getIP(request)
  const rl = await rateLimitDistributed(ip, "reset-password", 5, 15 * 60 * 1000)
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

    if (!isDatabaseAvailable()) {
      return NextResponse.json(
        { error: "Password reset service temporarily unavailable." },
        { status: 503 },
      )
    }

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

    const hashedPassword = await hashPassword(password)
    await updateUser(userId, {
      password: hashedPassword,
      resetToken: null,
      resetTokenExpires: null,
    })

    // Invalidate all existing sessions after password reset
    const db = await getDatabase()
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $inc: { sessionSeq: 1 } },
    )
    await db.collection("sessions").deleteMany({ userId })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Reset password error:", error)
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 })
  }
}
