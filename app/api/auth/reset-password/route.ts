import { NextResponse } from "next/server"
import { z } from "zod"
import { isDatabaseAvailable, getDatabase } from "@/backend/lib/database"
import { hashPassword } from "@/backend/lib/auth"
import { sendEmail } from "@/backend/lib/email"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"
import { validateStrongPassword } from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"

const ResetSchema = z.object({
  token:    z.string().min(1, "Token is required").max(256),
  password: z.string().min(1, "Password is required"),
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

    const pwError = validateStrongPassword(password)
    if (pwError) {
      return NextResponse.json({ error: pwError }, { status: 400 })
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json(
        { error: "Password reset service temporarily unavailable." },
        { status: 503 },
      )
    }

    const db = await getDatabase()
    const tokenHash = hashSecretToken(token)
    const hashedPassword = await hashPassword(password)

    // Atomic single-use consumption + sessionSeq bump revoking all active sessions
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
      { returnDocument: "after", projection: { _id: 1, email: 1, role: 1 } },
    )

    if (!updatedUser) {
      return NextResponse.json(
        { error: "Invalid or expired reset token" },
        { status: 400 },
      )
    }

    const userId = updatedUser._id.toString()
    await db.collection("sessions").deleteMany({ userId })
    await logAuthEvent({
      event: "password_reset_completed",
      outcome: "success",
      userId,
      role: (updatedUser as any).role,
      email: (updatedUser as any).email,
      ip,
    })

    // Notify user of successful password change (never include the password)
    if ((updatedUser as any).email) {
      sendEmail({
        to: String((updatedUser as any).email),
        subject: "Your CodeHiring password was changed",
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px"><h2 style="color:#6d28d9">Password Changed</h2><p>Your CodeHiring password was just reset and all existing sessions have been signed out.</p><p style="color:#6b7280;font-size:13px">If you did not make this change, contact support immediately.</p></div>`,
      }).catch(() => {})
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    safeLogError("reset-password", error)
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 })
  }
}
