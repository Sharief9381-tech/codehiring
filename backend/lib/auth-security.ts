/**
 * Pure authentication & session security utilities (OWASP ASVS / NIST SP 800-63B).
 * Zero Next.js or MongoDB imports so they can be unit-tested directly with node:test.
 */

export const PASSWORD_MIN_LENGTH = 15
export const PASSWORD_MAX_LENGTH = 128

export const OTP_TTL_MS = 5 * 60 * 1000         // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000 // 60 seconds
export const OTP_MAX_ATTEMPTS = 5
export const RESET_TOKEN_TTL_MS = 15 * 60 * 1000 // 15 minutes

// Subset of widely abused/common/breached passwords & predictable patterns (lowercased)
const COMMON_PASSWORDS = new Set([
  "password",
  "password1234567",
  "password12345678",
  "123456789012345",
  "1234567890123456",
  "qwertyuiopasdfg",
  "qwertyuiop12345",
  "abcdefghijklmnop",
  "letmeinplease123",
  "welcome12345678",
  "administrator12",
  "changeme1234567",
  "iloveyouforever",
  "codehiring12345",
  "codehiringadmin",
  "supersecret1234",
])

/**
 * Validates passwords using length + denylist rules (no unnecessary forced composition).
 * Accepts long passphrases (up to 128 chars) and password-manager-generated strings.
 * Returns an error message string if invalid, or null if valid.
 */
export function validateStrongPassword(password: string | null | undefined): string | null {
  if (typeof password !== "string") return "Password is required."
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`
  }
  const lower = password.toLowerCase().trim()
  if (COMMON_PASSWORDS.has(lower)) {
    return "This password is too common. Please choose a more unique passphrase."
  }
  // Reject trivial single-character repetition (e.g., "aaaaaaaaaaaaaaaa")
  if (/^(.)\1+$/.test(password)) {
    return "Password cannot consist of a single repeated character."
  }
  // Reject pure ascending/descending numeric runs (e.g., "012345678901234")
  if (/^(?:0123456789|1234567890|9876543210)+/.test(lower) && /^[0-9]+$/.test(lower)) {
    return "Password cannot be a simple numeric sequence."
  }
  return null
}

export interface RoleSessionPolicy {
  maxAgeMs: number
  idleTimeoutMs: number
}

/**
 * Role-appropriate absolute & idle session lifetimes (OWASP session management).
 */
export function getRoleSessionPolicy(role: string | null | undefined): RoleSessionPolicy {
  const r = String(role || "").toLowerCase()
  if (r === "admin" || r === "super_admin") {
    return {
      maxAgeMs: 12 * 60 * 60 * 1000,    // 12 hours absolute
      idleTimeoutMs: 30 * 60 * 1000,    // 30 minutes idle
    }
  }
  if (
    r === "college" ||
    r === "college_admin" ||
    r === "placement_officer" ||
    r === "recruiter" ||
    r === "company_admin"
  ) {
    return {
      maxAgeMs: 24 * 60 * 60 * 1000,     // 24 hours absolute
      idleTimeoutMs: 2 * 60 * 60 * 1000, // 2 hours idle
    }
  }
  return {
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,   // 7 days absolute
    idleTimeoutMs: 24 * 60 * 60 * 1000,  // 24 hours idle
  }
}

export function isSessionIdleExpired(
  lastActivityAt: Date | string | number | null | undefined,
  role: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (lastActivityAt == null) return false // gracefully tolerate legacy pre-Phase-1 sessions
  const ts = lastActivityAt instanceof Date ? lastActivityAt.getTime() : new Date(lastActivityAt).getTime()
  if (!Number.isFinite(ts)) return false
  const { idleTimeoutMs } = getRoleSessionPolicy(role)
  return nowMs - ts > idleTimeoutMs
}

/**
 * Strict same-origin relative redirect sanitizer (prevents open redirect attacks).
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith("/")) return fallback
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback
  if (/[\r\n]/.test(trimmed)) return fallback
  return trimmed
}

/**
 * Compute whether cookies should set the `Secure` attribute.
 * Always true in production HTTPS; false only on plain HTTP localhost during development.
 */
export function shouldUseSecureCookie(request: Request, nodeEnv = process.env.NODE_ENV): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase()
  if (forwardedProto) return forwardedProto === "https"
  try {
    const u = new URL(request.url)
    if (u.protocol === "https:") return true
    if (nodeEnv !== "production" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) {
      return false
    }
  } catch {
    // Default safely to true in production
  }
  return nodeEnv === "production"
}

export function buildCookieOptions(
  request: Request,
  maxAgeSeconds: number,
  httpOnly: boolean,
) {
  return {
    httpOnly,
    secure: shouldUseSecureCookie(request),
    sameSite: "lax" as const,
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
    path: "/",
  }
}
