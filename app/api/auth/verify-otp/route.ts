/**
 * POST /api/auth/verify-otp
 * Verifies a 6-digit OTP against its stored SHA-256 hash (bound to email),
 * enforces expiry and max attempts, and clears the OTP hash on success (single-use).
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { verifyHashedOtp, safeLogError } from "@/backend/lib/token-security"

const MAX_ATTEMPTS = 5

const VerifyOtpSchema = z.object({
  email: z.string().email("Valid email is required"),
  otp:   z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
})

export async function POST(request: Request) {
  const ip = getIP(request)
  const rl = await rateLimitDistributed(ip, "verify-otp", 10, 10 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } },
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
    const email = parsed.data.email.trim().toLowerCase()
    const { otp } = parsed.data

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const db = await getDatabase()
    const otps = db.collection("email_otps")
    const record = await otps.findOne(
      { email },
      { projection: { otpHash: 1, otpExpires: 1, attempts: 1, verified: 1 } },
    )

    if (!record || !record.otpHash || record.verified) {
      return NextResponse.json(
        { error: "No code found for this email. Please request a new one." },
        { status: 400 },
      )
    }

    if (new Date(record.otpExpires) <= new Date()) {
      await otps.deleteOne({ email })
      return NextResponse.json(
        { error: "Code has expired. Please request a new one." },
        { status: 400 },
      )
    }

    if ((record.attempts ?? 0) >= MAX_ATTEMPTS) {
      await otps.deleteOne({ email })
      return NextResponse.json(
        { error: "Too many incorrect attempts. Please request a new code." },
        { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } },
      )
    }

    // Constant-time hash comparison with expiry check
    if (!verifyHashedOtp(email, otp, record.otpHash, record.otpExpires)) {
      const newAttempts = (record.attempts || 0) + 1
      const remaining = Math.max(0, MAX_ATTEMPTS - newAttempts)
      if (remaining === 0) {
        await otps.deleteOne({ email })
      } else {
        await otps.updateOne({ email }, { $inc: { attempts: 1 } })
      }
      return NextResponse.json(
        {
          error: `Incorrect code. ${remaining} attempt${remaining !== 1 ? "s" : ""} remaining.`,
          attemptsLeft: remaining,
        },
        { status: 400 },
      )
    }

    // Mark verified with short consumption expiry and immediately delete otpHash (single-use)
    const consumeRes = await otps.updateOne(
      { email, otpHash: record.otpHash, verified: { $ne: true } },
      {
        $set: {
          verified: true,
          verifiedAt: new Date(),
          verifiedExpires: new Date(Date.now() + 30 * 60 * 1000), // must finish signup within 30 min
        },
        $unset: { otp: "", otpHash: "", otpExpires: "" },
      },
    )

    if (consumeRes.modifiedCount === 0) {
      return NextResponse.json(
        { error: "Code has already been used. Please request a new one." },
        { status: 400 },
      )
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    safeLogError("verify-otp", err)
    return NextResponse.json({ error: "Verification failed" }, { status: 500 })
  }
}
