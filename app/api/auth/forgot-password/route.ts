import { NextResponse } from "next/server"
import { z } from "zod"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { findUserByEmail, generateToken, updateUser } from "@/backend/lib/auth"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { getAppUrl } from "@/backend/lib/env"
import nodemailer from "nodemailer"

const ForgotSchema = z.object({
  email: z.string().email("Valid email is required"),
})

export async function POST(req: Request) {
  // Rate limit: 3 reset requests per 15 minutes per IP
  const ip = getIP(req)
  const rl = await rateLimitDistributed(ip, "forgot-password", 3, 15 * 60 * 1000)
  if (!rl.allowed) {
    // Return success to avoid revealing whether the email exists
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
    const { email } = parsed.data

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ success: true }) // silent success
    }

    const user = await findUserByEmail(email).catch(() => null)
    if (!user) {
      // Don't reveal whether email exists
      return NextResponse.json({ success: true })
    }

    const resetToken = await generateToken()
    const resetTokenHash = hashSecretToken(resetToken)
    const resetLink  = `${getAppUrl()}/reset-password/${resetToken}`
    const expiresAt  = new Date(Date.now() + 1000 * 60 * 60) // 1 hour

    const userId = user._id?.toString()
    if (userId) {
      // Store ONLY the SHA-256 hash — never the raw reset token
      await updateUser(userId, {
        resetToken: null,
        resetTokenHash,
        resetTokenExpires: expiresAt,
      })
    }

    // Send via Gmail SMTP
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
            <h2 style="color:#4f46e5;margin-bottom:8px">Reset Your Password</h2>
            <p style="color:#374151">Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
            <a href="${resetLink}" style="display:inline-block;margin:20px 0;padding:12px 28px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">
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
