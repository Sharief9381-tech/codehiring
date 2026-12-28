import { NextResponse } from "next/server"
import { z } from "zod"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { findUserByEmail, generateToken, updateUser } from "@/backend/lib/auth"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"
import { RESET_TOKEN_TTL_MS } from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { getAppUrl } from "@/backend/lib/env"
import nodemailer from "nodemailer"

const ForgotSchema = z.object({
  email: z.string().email("Valid email is required").max(254),
})

export async function POST(req: Request) {
  const ip = getIP(req)
  const ipRl = await rateLimitDistributed(ip, "forgot-password-ip", 3, 15 * 60 * 1000)
  if (!ipRl.allowed) {
    // Silent success prevents account enumeration
    return NextResponse.json({ success: true })
  }

  try {
    const parsed = ForgotSchema.safeParse(await req.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }
    const email = parsed.data.email.trim().toLowerCase()

    // Per-email limit prevents flooding a victim's inbox
    const emailRl = await rateLimitDistributed(email, "forgot-password-email", 3, 15 * 60 * 1000)
    if (!emailRl.allowed) {
      return NextResponse.json({ success: true })
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ success: true })
    }

    const user = await findUserByEmail(email).catch(() => null)
    if (!user) {
      await logAuthEvent({ event: "password_reset_requested", outcome: "failure", email, ip, reason: "account_not_found" })
      return NextResponse.json({ success: true })
    }

    const resetToken = await generateToken()
    const resetTokenHash = hashSecretToken(resetToken)
    const resetLink  = `${getAppUrl()}/reset-password/${resetToken}`
    const expiresAt  = new Date(Date.now() + RESET_TOKEN_TTL_MS) // 15 minutes

    const userId = user._id?.toString()
    if (userId) {
      await updateUser(userId, {
        resetToken: null,
        resetTokenHash,
        resetTokenExpires: expiresAt,
      })
    }

    await logAuthEvent({ event: "password_reset_requested", outcome: "success", userId, role: user.role, email, ip })

    const gmailUser = process.env.GMAIL_USER
    const gmailPass = process.env.GMAIL_APP_PASSWORD

    if (gmailUser && gmailPass) {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: gmailUser, pass: gmailPass },
      })

      await transporter.sendMail({
        from: `"CodeHiring" <${gmailUser}>`,
        to:   email,
        subject: "Reset your CodeHiring password",
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f9f9f9;border-radius:12px">
            <h2 style="color:#6d28d9;margin-bottom:8px">Reset Your Password</h2>
            <p style="color:#374151">Click the button below to set a new password. This link expires in <strong>15 minutes</strong>.</p>
            <a href="${resetLink}" style="display:inline-block;margin:20px 0;padding:12px 28px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
              Reset Password
            </a>
            <p style="color:#6b7280;font-size:13px">If you didn't request this, ignore this email. Your password won't change.</p>
            <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0">
            <p style="color:#9ca3af;font-size:12px">CodeHiring — Campus Placement &amp; Career Platform</p>
          </div>
        `,
      }).catch(() => safeLogError("forgot-password-email", "SendFailed"))
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    safeLogError("forgot-password", error)
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 })
  }
}
