/**
 * POST /api/auth/send-otp
 * Generates a 6-digit OTP using CSPRNG, stores ONLY its email-bound SHA-256 hash
 * in MongoDB with a 5-minute expiry, 60-second resend cooldown, per-IP and per-email
 * rate limits, and a unique challengeId invalidating any prior OTP.
 */
import crypto from "crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { sendEmail, otpEmailHtml } from "@/backend/lib/email"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { hashOtp, safeLogError } from "@/backend/lib/token-security"
import { OTP_RESEND_COOLDOWN_MS, OTP_TTL_MS } from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"

const SendOtpSchema = z.object({
  email:   z.string().email("Valid email is required").max(254),
  name:    z.string().max(120).optional(),
  purpose: z.enum(["signup", "login", "reset"]).default("signup"),
})

function generateOTP(): string {
  // Unbiased cryptographically secure 6-digit code
  return String(crypto.randomInt(100000, 1000000))
}

export async function POST(request: Request) {
  const ip = getIP(request)
  const ipRl = await rateLimitDistributed(ip, "send-otp-ip", 5, 10 * 60 * 1000)
  if (!ipRl.allowed) {
    await logAuthEvent({ event: "otp_throttled", outcome: "blocked", ip, reason: "ip_rate_limit" })
    return NextResponse.json(
      { error: "Too many code requests. Please wait before trying again." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.max(1, Math.ceil((ipRl.resetAt - Date.now()) / 1000))) },
      },
    )
  }

  try {
    const parsed = SendOtpSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }
    const email = parsed.data.email.trim().toLowerCase()
    const { name, purpose } = parsed.data

    // Per-email rate limit (max 3 codes per 10 minutes per email)
    const emailRl = await rateLimitDistributed(email, "send-otp-email", 3, 10 * 60 * 1000)
    if (!emailRl.allowed) {
      await logAuthEvent({ event: "otp_throttled", outcome: "blocked", email, ip, reason: "email_rate_limit" })
      return NextResponse.json(
        { error: "Too many code requests for this email. Please wait before trying again." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((emailRl.resetAt - Date.now()) / 1000))) },
        },
      )
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const db = await getDatabase()
    const otps = db.collection("email_otps")

    // Per-email resend cooldown (60 seconds)
    const existing = await otps.findOne({ email }, { projection: { lastSent: 1 } })
    if (existing?.lastSent) {
      const elapsed = Date.now() - new Date(existing.lastSent).getTime()
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const remaining = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000)
        return NextResponse.json(
          { error: `Please wait ${remaining} seconds before requesting a new code.` },
          { status: 429, headers: { "Retry-After": String(remaining) } },
        )
      }
    }

    const otp = generateOTP()
    const otpHash = hashOtp(email, otp)
    const challengeId = crypto.randomBytes(16).toString("hex")
    const otpExpires = new Date(Date.now() + OTP_TTL_MS) // 5 minutes
    const now = new Date()

    // Overwrite any previous OTP challenge (invalidates prior code immediately)
    await otps.updateOne(
      { email },
      {
        $set: {
          email,
          challengeId,
          otpHash,
          otpExpires,
          verified: false,
          attempts: 0,
          lastSent: now,
          purpose,
          updatedAt: now,
        },
        $unset: { otp: "", verifiedAt: "", verifiedExpires: "" },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    )

    const { success } = await sendEmail({
      to: email,
      subject: "Your CodeHiring verification code",
      html: otpEmailHtml(otp, name),
    })

    if (!success) {
      // Remove un-delivered challenge so user isn't stuck on a dead code
      await otps.deleteOne({ email, challengeId }).catch(() => {})
      return NextResponse.json(
        { error: "Failed to send verification email. Please try again." },
        { status: 502 },
      )
    }

    await logAuthEvent({ event: "otp_sent", outcome: "success", email, ip, reason: purpose })
    return NextResponse.json({
      success: true,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    })
  } catch (err) {
    safeLogError("send-otp", err)
    return NextResponse.json({ error: "Failed to send OTP" }, { status: 500 })
  }
}
