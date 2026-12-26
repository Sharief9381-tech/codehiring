/**
 * POST /api/auth/verify-otp
 * Verifies a 6-digit OTP.
 *
 * Body: { email: string, otp: string }
 * Returns: { success: true } or { error: string }
 *
 * Security:
 *  - Max 5 attempts (record deleted after that — must resend)
 *  - OTP expires after 10 minutes
 *  - Marks as verified in DB on success
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { isSafeSecretEqual } from "@/backend/lib/auth-guards"

const MAX_ATTEMPTS = 5

const VerifyOtpSchema = z.object({
  email: z.string().email("Valid email is required"),
  otp:   z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
})

export async function POST(request: Request) {
  // Rate limit: 10 verify attempts per 10 minutes per IP
  const ip = getIP(request)
  const rl = await rateLimitDistributed(ip, "verify-otp", 10, 10 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait before trying again." },
      { status: 429 },
    )
  }

  try {
    const parsed = VerifyOtpSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid request" },
        { status: 400 },
      )
    }
    const { email, otp } = parsed.data

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const db     = await getDatabase()
    const otps   = db.collection("email_otps")
    const record = await otps.findOne({ email })

    if (!record) {
      return NextResponse.json(
        { error: "No code found for this email. Please request a new one." },
        { status: 400 },
      )
    }

    // Check expiry
    if (new Date(record.otpExpires) < new Date()) {
      await otps.deleteOne({ email })
      return NextResponse.json(
        { error: "Code has expired. Please request a new one." },
        { status: 400 },
      )
    }

    // Check attempts
    if (record.attempts >= MAX_ATTEMPTS) {
      await otps.deleteOne({ email })
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new code." },
        { status: 429 },
      )
    }

    // Constant-time comparison to avoid timing attacks
    const expected = String(record.otp ?? "")
    if (!isSafeSecretEqual(otp, expected)) {
      const newAttempts = (record.attempts || 0) + 1
      const remaining   = MAX_ATTEMPTS - newAttempts
      await otps.updateOne({ email }, { $inc: { attempts: 1 } })
      return NextResponse.json({
        error:        `Incorrect code. ${remaining} attempt${remaining !== 1 ? "s" : ""} remaining.`,
        attemptsLeft: remaining,
      }, { status: 400 })
    }

    // Success — mark as verified
    await otps.updateOne({ email }, { $set: { verified: true, verifiedAt: new Date() } })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("verify-otp error:", err)
    return NextResponse.json({ error: "Verification failed" }, { status: 500 })
  }
}
