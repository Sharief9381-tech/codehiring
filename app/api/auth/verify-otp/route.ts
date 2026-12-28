/**
 * POST /api/auth/verify-otp
 * Verifies a 6-digit OTP against its stored email-bound SHA-256 hash.
 * Uses atomic attempt reservation BEFORE comparison to prevent concurrent
 * brute-force races, enforces 5-minute expiry and 5 max attempts, and
 * clears the OTP hash immediately on success (single-use).
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { verifyHashedOtp, safeLogError } from "@/backend/lib/token-security"
import { OTP_MAX_ATTEMPTS } from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"

const VerifyOtpSchema = z.object({
  email: z.string().email("Valid email is required").max(254),
  otp:   z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
})

export async function POST(request: Request) {
  const ip = getIP(request)
  const ipRl = await rateLimitDistributed(ip, "verify-otp-ip", 10, 10 * 60 * 1000)
  if (!ipRl.allowed) {
    await logAuthEvent({ event: "otp_throttled", outcome: "blocked", ip, reason: "ip_rate_limit" })
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait before trying again." },
      { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((ipRl.resetAt - Date.now()) / 1000))) } },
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

    const emailRl = await rateLimitDistributed(email, "verify-otp-email", 10, 10 * 60 * 1000)
    if (!emailRl.allowed) {
      await logAuthEvent({ event: "otp_throttled", outcome: "blocked", email, ip, reason: "email_rate_limit" })
      return NextResponse.json(
        { error: "Too many verification attempts for this email. Please wait." },
        { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((emailRl.resetAt - Date.now()) / 1000))) } },
      )
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const db = await getDatabase()
    const otps = db.collection("email_otps")
    const now = new Date()

    // Atomically reserve one attempt before comparing (prevents parallel brute-force race)
    const reserved = await otps.findOneAndUpdate(
      {
        email,
        verified: { $ne: true },
        otpHash: { $exists: true, $type: "string" },
        otpExpires: { $gt: now },
        attempts: { $lt: OTP_MAX_ATTEMPTS },
      },
      { $inc: { attempts: 1 } },
      { returnDocument: "after", projection: { otpHash: 1, otpExpires: 1, attempts: 1, challengeId: 1 } },
    )

    if (!reserved) {
      await logAuthEvent({ event: "otp_failed", outcome: "failure", email, ip, reason: "missing_expired_or_exhausted" })
      return NextResponse.json(
        { error: "Code is invalid, expired, or maximum attempts reached. Please request a new one." },
        { status: 400 },
      )
    }

    const attemptsUsed = Number((reserved as any).attempts ?? 1)
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - attemptsUsed)

    if (!verifyHashedOtp(email, otp, (reserved as any).otpHash, (reserved as any).otpExpires)) {
      if (remaining === 0) {
        await otps.deleteOne({ email, challengeId: (reserved as any).challengeId }).catch(() => {})
      }
      await logAuthEvent({ event: "otp_failed", outcome: "failure", email, ip, reason: "wrong_code" })
      return NextResponse.json(
        {
          error:
            remaining === 0
              ? "Too many incorrect attempts. Please request a new code."
              : `Incorrect code. ${remaining} attempt${remaining !== 1 ? "s" : ""} remaining.`,
          attemptsLeft: remaining,
        },
        { status: remaining === 0 ? 429 : 400 },
      )
    }

    // Consume challenge atomically and clear otpHash immediately (single-use)
    const consumeRes = await otps.updateOne(
      { email, otpHash: (reserved as any).otpHash, verified: { $ne: true } },
      {
        $set: {
          verified: true,
          verifiedAt: now,
          verifiedExpires: new Date(now.getTime() + 30 * 60 * 1000),
        },
        $unset: { otp: "", otpHash: "", otpExpires: "" },
      },
    )

    if (consumeRes.modifiedCount === 0) {
      await logAuthEvent({ event: "otp_failed", outcome: "blocked", email, ip, reason: "replay_attempt" })
      return NextResponse.json(
        { error: "Code has already been used. Please request a new one." },
        { status: 400 },
      )
    }

    await logAuthEvent({ event: "otp_verified", outcome: "success", email, ip })
    return NextResponse.json({ success: true })
  } catch (err) {
    safeLogError("verify-otp", err)
    return NextResponse.json({ error: "Verification failed" }, { status: 500 })
  }
}
