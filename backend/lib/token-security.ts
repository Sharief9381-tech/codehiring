/**
 * Pure cryptographic helpers for storing and verifying one-time tokens & OTPs as hashes.
 * Zero Next.js or MongoDB imports so they can be unit-tested directly with node:test.
 *
 * All reset tokens, email verification tokens, and OTPs MUST be stored only as hashes
 * with an explicit expiry timestamp and consumed atomically on first successful use.
 */
import crypto from "crypto"

export function hashSecretToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex")
}

/**
 * Bind OTP hash to the normalized email address so identical 6-digit codes across
 * different accounts do not produce the same stored digest.
 */
export function hashOtp(email: string, otp: string): string {
  const normalizedEmail = email.trim().toLowerCase()
  return crypto
    .createHash("sha256")
    .update(`${normalizedEmail}:${otp.trim()}`, "utf8")
    .digest("hex")
}

export function isExpired(expiresAt: Date | string | number | null | undefined, nowMs = Date.now()): boolean {
  if (expiresAt == null) return true
  const ts = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime()
  if (!Number.isFinite(ts)) return true
  return ts <= nowMs
}

function safeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"))
}

export function verifyHashedToken(
  rawToken: string | null | undefined,
  storedHash: string | null | undefined,
  expiresAt: Date | string | number | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!rawToken || !storedHash) return false
  if (isExpired(expiresAt, nowMs)) return false
  return safeHexEqual(hashSecretToken(rawToken), storedHash)
}

export function verifyHashedOtp(
  email: string | null | undefined,
  otp: string | null | undefined,
  storedHash: string | null | undefined,
  expiresAt: Date | string | number | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!email || !otp || !storedHash) return false
  if (isExpired(expiresAt, nowMs)) return false
  return safeHexEqual(hashOtp(email, otp), storedHash)
}

/**
 * Strip sensitive internal details before logging errors or returning HTTP responses.
 */
export function safeLogError(context: string, err: unknown): void {
  const message = err instanceof Error ? err.name : "UnknownError"
  console.error(`[${context}] ${message}`)
}

export function redactPII(value: Record<string, any> | null | undefined): Record<string, any> {
  if (!value || typeof value !== "object") return {}
  const blocked = new Set([
    "email",
    "password",
    "resetToken",
    "resetTokenHash",
    "resetTokenExpires",
    "emailVerificationToken",
    "emailVerificationTokenHash",
    "emailVerificationExpires",
    "otp",
    "otpHash",
    "sessionToken",
    "session_token",
    "token",
    "secret",
    "stdin",
  ])
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(value)) {
    if (blocked.has(k)) continue
    out[k] = v
  }
  return out
}
