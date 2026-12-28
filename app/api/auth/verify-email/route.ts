/**
 * GET /api/auth/verify-email?token=xxx
 * Verifies the user's email using a hashed, expiring, single-use token.
 */
import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { hashSecretToken, safeLogError } from "@/backend/lib/token-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"

export async function GET(req: Request) {
  const ip = getIP(req)
  const rl = await rateLimitDistributed(ip, "verify-email", 10, 15 * 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) } })
  }

  try {
    const { searchParams } = new URL(req.url)
    const token = searchParams.get("token")?.trim()
    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 })

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const db = await getDatabase()
    const tokenHash = hashSecretToken(token)

    // Atomic single-use consumption: verifies expiry and removes token hash immediately
    const user = await db.collection("users").findOneAndUpdate(
      {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpires: { $gt: new Date() },
      },
      {
        $set: { emailVerified: true, updatedAt: new Date() },
        $unset: {
          emailVerificationToken: "",
          emailVerificationTokenHash: "",
          emailVerificationExpires: "",
        },
      },
      { returnDocument: "after", projection: { _id: 1 } },
    )

    if (!user) {
      await logAuthEvent({ event: "email_verified", outcome: "failure", ip, reason: "invalid_or_expired_token" })
      return NextResponse.json({ error: "Invalid or expired token" }, { status: 400 })
    }

    await logAuthEvent({ event: "email_verified", outcome: "success", userId: String(user._id), ip })
    return NextResponse.json({ success: true })
  } catch (error) {
    safeLogError("verify-email", error)
    return NextResponse.json({ error: "Verification failed" }, { status: 500 })
  }
}
