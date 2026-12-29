/**
 * Phase 24 — Multi-Factor Authentication (TOTP via `otpauth` + hashed recovery codes).
 * Uses the established `otpauth` RFC 6238 library — zero custom TOTP/crypto algorithms.
 */
import crypto from "crypto"
import { TOTP, Secret } from "otpauth"

const MFA_REQUIRED_ROLES = new Set([
  "admin",
  "super_admin",
  "college",
  "college_admin",
  "placement_officer",
  "recruiter",
  "company_admin",
])

export function isMfaRequiredForRole(role: string): boolean {
  return MFA_REQUIRED_ROLES.has(String(role ?? "").trim().toLowerCase())
}

export function generateTotpEnrollment(email: string, issuer = "CodeHiring"): {
  secretBase32: string
  otpauthUrl: string
} {
  const secret = new Secret({ size: 20 })
  const totp = new TOTP({
    issuer,
    label: String(email ?? "account").trim().toLowerCase(),
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  })
  return {
    secretBase32: secret.base32,
    otpauthUrl: totp.toString(),
  }
}

export function verifyTotpCode(secretBase32: string, code: string, window = 1): boolean {
  const clean = String(code ?? "").replace(/\s+/g, "")
  if (!/^\d{6}$/.test(clean) || !secretBase32) return false
  try {
    const totp = new TOTP({
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: Secret.fromBase32(secretBase32),
    })
    const delta = totp.validate({ token: clean, window })
    return delta !== null
  } catch {
    return false
  }
}

/**
 * Generates single-use CSPRNG recovery codes and stores ONLY SHA-256 hashes.
 */
export function generateRecoveryCodes(count = 8): {
  plainCodes: string[]
  hashedCodes: string[]
} {
  const plainCodes: string[] = []
  const hashedCodes: string[] = []
  for (let i = 0; i < count; i++) {
    const partA = crypto.randomBytes(2).toString("hex").toUpperCase()
    const partB = crypto.randomBytes(2).toString("hex").toUpperCase()
    const code = `${partA}-${partB}`
    plainCodes.push(code)
    hashedCodes.push(hashRecoveryCode(code))
  }
  return { plainCodes, hashedCodes }
}

export function hashRecoveryCode(code: string): string {
  const normalized = String(code ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "")
  return crypto.createHash("sha256").update(`mfa-recovery:${normalized}`, "utf8").digest("hex")
}

export function matchAndConsumeRecoveryCode(
  inputCode: string,
  storedHashes: string[],
): { matched: boolean; remainingHashes: string[] } {
  const target = hashRecoveryCode(inputCode)
  const idx = storedHashes.findIndex((h) => {
    try {
      const a = Buffer.from(h, "hex")
      const b = Buffer.from(target, "hex")
      return a.length === b.length && crypto.timingSafeEqual(a, b)
    } catch {
      return false
    }
  })
  if (idx === -1) return { matched: false, remainingHashes: storedHashes }
  return {
    matched: true,
    remainingHashes: storedHashes.filter((_, i) => i !== idx),
  }
}
