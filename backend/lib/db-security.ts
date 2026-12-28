/**
 * Phase 3 MongoDB Security, NoSQL Injection Prevention, Export Safety & Retention Utilities.
 * Pure module (zero Next.js or MongoDB imports) — directly unit-testable with node:test.
 */

export const FORBIDDEN_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"])

export class UnsafeQueryError extends Error {
  constructor(message = "Unsafe query or operator rejected.") {
    super(message)
    this.name = "UnsafeQueryError"
  }
}

/**
 * Recursively detects MongoDB query/update operators (`$...`), prototype pollution keys,
 * and null-byte keys anywhere inside untrusted JSON payloads.
 */
export function hasMongoOperators(value: unknown, depth = 0): boolean {
  if (depth > 12) return true // guard against pathological deeply nested payloads
  if (value === null || value === undefined || typeof value !== "object") return false
  if (Array.isArray(value)) {
    return value.some((item) => hasMongoOperators(item, depth + 1))
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k.startsWith("$") || k.includes(".") || k.includes("\0") || FORBIDDEN_PROTO_KEYS.has(k)) {
      return true
    }
    if (hasMongoOperators(v, depth + 1)) return true
  }
  return false
}

export function isValidObjectIdString(raw: unknown): raw is string {
  return typeof raw === "string" && /^[a-f0-9]{24}$/i.test(raw.trim())
}

/**
 * Throws UnsafeQueryError when untrusted input contains forbidden MongoDB operators
 * or prototype-pollution keys.
 */
export function assertNoMongoOperators(value: unknown): void {
  if (hasMongoOperators(value)) {
    throw new UnsafeQueryError("Input contains disallowed query operators or reserved keys.")
  }
}

/**
 * Returns a clean copy stripping any `$`-prefixed, null-byte, or prototype-pollution keys.
 */
export function stripMongoOperators<T>(value: T, depth = 0): T {
  if (depth > 12) return {} as T
  if (value === null || value === undefined || typeof value !== "object") return value
  if (Array.isArray(value)) {
    return value.map((item) => stripMongoOperators(item, depth + 1)) as unknown as T
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k.startsWith("$") || k.includes(".") || k.includes("\0") || FORBIDDEN_PROTO_KEYS.has(k)) continue
    out[k] = stripMongoOperators(v, depth + 1)
  }
  return out as T
}

/**
 * Escapes all regex metacharacters to safely handle search strings (prevents ReDoS & regex injection).
 */
export function sanitizeSearchRegex(raw: string, maxLen = 80): string {
  const trimmed = String(raw ?? "").slice(0, maxLen).replace(/\0/g, "")
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Checks that MongoDB URIs enforce TLS encryption in production.
 * `mongodb+srv://` enforces TLS by default; `mongodb://` must explicitly set tls=true or ssl=true.
 */
export function isEncryptedMongoUri(uri: string | null | undefined, nodeEnv = process.env.NODE_ENV): boolean {
  if (!uri || typeof uri !== "string") return false
  const trimmed = uri.trim()
  if (trimmed.startsWith("mongodb+srv://")) return true
  if (!trimmed.startsWith("mongodb://")) return false
  // Allow plaintext localhost strictly outside production (isolated local dev/test DB)
  if (nodeEnv !== "production" && /^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$|\?)/i.test(trimmed)) {
    return true
  }
  try {
    const queryIdx = trimmed.indexOf("?")
    if (queryIdx === -1) return false
    const params = new URLSearchParams(trimmed.slice(queryIdx + 1))
    const tls = (params.get("tls") ?? params.get("ssl") ?? "").toLowerCase()
    return tls === "true" || tls === "1"
  } catch {
    return false
  }
}

/**
 * Returns a generic client-safe database error message (never exposes hostnames, shards, or credentials).
 */
export function sanitizeDatabaseErrorMessage(context = "database"): string {
  return `Service temporarily unavailable (${context}). Please try again later.`
}

/**
 * Neutralizes spreadsheet/CSV formula injection (=, +, -, @, tab, CR) and quotes safely.
 */
export function neutralizeCsvCell(value: unknown): string {
  let str = String(value ?? "").replace(/\r?\n/g, " ")
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

export const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  "Pragma": "no-cache",
} as const

/**
 * Declarative CodeHiring Data Retention & Lifecycle Policy (Phase 3).
 * Used by account deletion, TTL index setup, and compliance documentation.
 */
export const DATA_RETENTION_POLICY = {
  otpTtlSeconds: 5 * 60,                      // 5 minutes
  verifiedOtpGraceSeconds: 30 * 60,           // 30 minutes to complete signup
  passwordResetTokenTtlSeconds: 15 * 60,      // 15 minutes
  studentSessionMaxSeconds: 7 * 24 * 60 * 60, // 7 days
  orgSessionMaxSeconds: 24 * 60 * 60,         // 24 hours
  adminSessionMaxSeconds: 12 * 60 * 60,       // 12 hours
  auditLogRetentionDays: 365,                 // security audit trail (PII-minimized)
  deletedAccountGraceDays: 0,                 // immediate PII purge on self-deletion
} as const
