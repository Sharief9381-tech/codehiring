import { NextResponse } from "next/server"
import { z } from "zod"
import { isDatabaseAvailable, getDatabase } from "@/backend/lib/database"
import { hashPassword } from "@/backend/lib/auth"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"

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
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } },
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

    const db = await getDatabase()
    const tokenHash = hashSecretToken(token)
    const hashedPassword = await hashPassword(password)

    // Atomic single-use consumption: matches valid unexpired hash, updates password,
    // removes resetTokenHash/resetTokenExpires, and bumps sessionSeq to revoke all sessions.
    const updatedUser = await db.collection("users").findOneAndUpdate(
      {
        resetTokenHash: tokenHash,
        resetTokenExpires: { $gt: new Date() },
      },
      {
        $set: { password: hashedPassword, updatedAt: new Date() },
        $unset: { resetToken: "", resetTokenHash: "", resetTokenExpires: "" },
        $inc: { sessionSeq: 1 },
      },
      { returnDocument: "after", projection: { _id: 1 } },
    )

    if (!updatedUser) {
      return NextResponse.json(
        { error: "Invalid or expired reset token" },
        { status: 400 },
      )
    }

    await db.collection("sessions").deleteMany({ userId: updatedUser._id.toString() })

    return NextResponse.json({ success: true })
  } catch (error) {
    safeLogError("reset-password", error)
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 })
  }
}
