/**
 * POST /api/auth/send-otp
 * Generates a 6-digit OTP, stores ONLY its SHA-256 hash (bound to email) in MongoDB
 * with a 10-minute expiry, and sends the code via Gmail SMTP.
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { sendEmail, otpEmailHtml } from "@/backend/lib/email"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { hashOtp, safeLogError } from "@/backend/lib/token-security"

const SendOtpSchema = z.object({
  email:   z.string().email("Valid email is required"),
  name:    z.string().optional(),
  purpose: z.enum(["signup", "login", "reset"]).default("signup"),
})

function generateOTP(): string {
  const arr = new Uint32Array(1)
  crypto.getRandomValues(arr)
  return String(100000 + (arr[0] % 900000))
}

export async function POST(request: Request) {
  const ip = getIP(request)
  const rl = await rateLimitDistributed(ip, "send-otp", 5, 10 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many code requests. Please wait before trying again." },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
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

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const db = await getDatabase()
    const otps = db.collection("email_otps")

    // Per-email resend cooldown (30 seconds)
    const existing = await otps.findOne({ email }, { projection: { lastSent: 1 } })
    if (existing?.lastSent) {
      const elapsed = Date.now() - new Date(existing.lastSent).getTime()
      if (elapsed < 30_000) {
        const remaining = Math.ceil((30_000 - elapsed) / 1000)
        return NextResponse.json(
          { error: `Please wait ${remaining} seconds before requesting a new code` },
          { status: 429 },
        )
      }
    }

    const otp = generateOTP()
    const otpHash = hashOtp(email, otp)
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes
    const now = new Date()

    await otps.updateOne(
      { email },
      {
        $set: {
          email,
          otpHash,
          otpExpires,
          verified: false,
          attempts: 0,
          lastSent: now,
          purpose,
          updatedAt: now,
        },
        $unset: { otp: "" }, // ensure no legacy plaintext OTP remains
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
      return NextResponse.json(
        { error: "Failed to send verification email. Please try again." },
        { status: 500 },
      )
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    safeLogError("send-otp", err)
    return NextResponse.json({ error: "Failed to send OTP" }, { status: 500 })
  }
}
