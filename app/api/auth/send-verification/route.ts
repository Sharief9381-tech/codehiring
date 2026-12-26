/**
 * POST /api/auth/send-verification
 * Sends a single-use email verification link to the logged-in user.
 * Stores ONLY the SHA-256 hash of the token in MongoDB with a 24h expiry.
 */
import { NextResponse } from "next/server"
import { generateToken } from "@/backend/lib/auth"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getAppUrl } from "@/backend/lib/env"
import { UserModel } from "@/backend/lib/models/user"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"

export async function POST(req: Request) {
  try {
    const { user, userId, response } = await requireAuth()
    if (response) return response

    const rl = await rateLimitDistributed(userId || getIP(req), "send-verification", 3, 15 * 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many verification email requests." }, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } })
    }

    if ((user as any).emailVerified) {
      return NextResponse.json({ error: "Email already verified" }, { status: 400 })
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const token = await generateToken()
    const tokenHash = hashSecretToken(token)
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24h

    await UserModel.update(userId, {
      emailVerificationToken: null,
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpires: expires,
    })

    const verifyUrl = `${getAppUrl()}/verify-email?token=${token}`

    const RESEND_KEY = process.env.RESEND_API_KEY
    if (RESEND_KEY) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "CodeHiring <onboarding@resend.dev>",
          to: [user.email],
          subject: "Verify your CodeHiring email",
          html: `
            <h2>Verify your email</h2>
            <p>Hi ${user.name},</p>
            <p>Click the link below to verify your email address. This link expires in 24 hours.</p>
            <p><a href="${verifyUrl}" style="background:#7c3aed;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Verify Email</a></p>
            <p>If you didn't request this, you can safely ignore it.</p>
          `,
        }),
      }).catch(() => {})
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    safeLogError("send-verification", error)
    return NextResponse.json({ error: "Failed to send verification email" }, { status: 500 })
  }
}
