/**
 * Phase 19 — Centralized Anti-Spam & Bot Protection Core.
 * Pure Node utility (zero Next.js / MongoDB imports) — directly unit-testable.
 */
import crypto from "crypto"

export type SpamActionCategory =
  | "registration"
  | "login"
  | "otp_request"
  | "password_recovery"
  | "contact_form"
  | "recruiter_connection"
  | "new_conversation"
  | "message_per_conversation"
  | "contact_request"
  | "resume_download"
  | "job_application"
  | "job_publishing"
  | "interview_invite"
  | "candidate_search"
  | "support_ticket"
  | "report_submit"

export interface SpamLimitRule {
  limit: number
  windowMs: number
  cooldownSeconds: number
  scope: "ip" | "user" | "org" | "recipient" | "conversation" | "ip+account"
}

export const SPAM_LIMIT_RULES: Readonly<Record<SpamActionCategory, SpamLimitRule>> = {
  registration:             { limit: 5,  windowMs: 60 * 60 * 1000,      cooldownSeconds: 60, scope: "ip" },
  login:                    { limit: 5,  windowMs: 15 * 60 * 1000,      cooldownSeconds: 30, scope: "ip+account" },
  otp_request:              { limit: 3,  windowMs: 15 * 60 * 1000,      cooldownSeconds: 60, scope: "recipient" },
  password_recovery:        { limit: 3,  windowMs: 60 * 60 * 1000,      cooldownSeconds: 60, scope: "recipient" },
  contact_form:             { limit: 5,  windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 60, scope: "ip" },
  recruiter_connection:     { limit: 20, windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 5,  scope: "user" },
  new_conversation:         { limit: 20, windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 5,  scope: "user" },
  message_per_conversation: { limit: 10, windowMs: 60 * 1000,           cooldownSeconds: 2,  scope: "conversation" },
  contact_request:          { limit: 5,  windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 10, scope: "user" },
  resume_download:          { limit: 20, windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 2,  scope: "user" },
  job_application:          { limit: 25, windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 5,  scope: "user" },
  job_publishing:           { limit: 10, windowMs: 60 * 60 * 1000,      cooldownSeconds: 30, scope: "org" },
  interview_invite:         { limit: 30, windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 5,  scope: "org" },
  candidate_search:         { limit: 30, windowMs: 60 * 1000,           cooldownSeconds: 2,  scope: "user" },
  support_ticket:           { limit: 5,  windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 60, scope: "user" },
  report_submit:            { limit: 10, windowMs: 24 * 60 * 60 * 1000, cooldownSeconds: 15, scope: "user" },
}

export function getSpamLimitRule(
  category: SpamActionCategory,
  env: NodeJS.ProcessEnv = process.env,
): SpamLimitRule {
  const base = SPAM_LIMIT_RULES[category]
  const raw = env[`SPAM_LIMIT_${category.toUpperCase()}_MAX`]
  const parsed = raw ? Number(raw) : NaN
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 5000) {
    return { ...base, limit: parsed }
  }
  return base
}

/**
 * Deterministic SHA-256 fingerprint for duplicate-message / repeated-invite detection.
 * Normalizes whitespace & case without storing raw message plaintext in spam counters.
 */
export function computeMessageFingerprint(senderId: string, text: string): string {
  const normalized = String(text ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
  return crypto
    .createHash("sha256")
    .update(`${senderId}:${normalized}`, "utf8")
    .digest("hex")
    .slice(0, 32)
}

/**
 * Progressive cooldown escalation: 15s -> 60s -> 5m -> 15m -> 1h (capped).
 */
export function computeProgressiveCooldownMs(violationCount: number): number {
  const steps = [15_000, 60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000]
  const idx = Math.max(0, Math.min(steps.length - 1, Math.floor(violationCount) - 1))
  return violationCount <= 0 ? 0 : steps[idx]
}

/**
 * Deduplication key for notification throttling (recipient + type + bucket).
 */
export function buildNotificationDedupeKey(
  recipientId: string,
  eventType: string,
  entityId: string,
  windowMinutes = 15,
  nowMs = Date.now(),
): string {
  const bucket = Math.floor(nowMs / (windowMinutes * 60_000))
  return crypto
    .createHash("sha256")
    .update(`${recipientId}|${eventType}|${entityId}|${bucket}`, "utf8")
    .digest("hex")
    .slice(0, 24)
}

const SUSPICIOUS_SHORTENER_RE = /\b(?:https?:\/\/)?(?:bit\.ly|tinyurl\.com|cutt\.ly|t\.co|goo\.gl|rb\.gy|is\.gd|t\.me\/joinchat|chat\.whatsapp\.com|wa\.me)\b/i
const URL_RE = /https?:\/\/[^\s<>")]+/gi

export function inspectMessageLinks(text: string): {
  urls: string[]
  hasShortenedOrExternalChatLink: boolean
  excessiveLinks: boolean
} {
  const raw = String(text ?? "")
  const urls = [...new Set(raw.match(URL_RE) ?? [])].slice(0, 10)
  return {
    urls,
    hasShortenedOrExternalChatLink: SUSPICIOUS_SHORTENER_RE.test(raw),
    excessiveLinks: urls.length > 3,
  }
}

/**
 * Detects contact details embedded inside messages (to warn or hold unconsented contact sharing).
 */
const PHONE_IN_TEXT_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}/
const EMAIL_IN_TEXT_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/

export function containsEmbeddedContactInfo(text: string): {
  hasEmail: boolean
  hasPhone: boolean
} {
  const raw = String(text ?? "")
  const hasEmail = EMAIL_IN_TEXT_RE.test(raw)
  // Avoid matching plain years/salaries like "2026" or "1200000" — require 10+ digits
  const digits = raw.replace(/[^\d+]/g, "")
  const hasPhone = PHONE_IN_TEXT_RE.test(raw) && /\d{10,}/.test(digits)
  return { hasEmail, hasPhone }
}

/**
 * Optional server-side Cloudflare Turnstile verification.
 * When TURNSTILE_SECRET_KEY is unset, returns { verified: true, skipped: true }.
 * When TURNSTILE_SECRET_KEY IS set, strictly requires a valid server-verified token.
 */
export async function verifyTurnstileToken(params: {
  token?: string | null
  remoteIp?: string | null
  env?: NodeJS.ProcessEnv
  fetchImpl?: typeof fetch
}): Promise<{ verified: boolean; skipped?: boolean; reason?: string }> {
  const env = params.env ?? process.env
  const secret = env.TURNSTILE_SECRET_KEY?.trim()
  if (!secret) return { verified: true, skipped: true }

  const token = String(params.token ?? "").trim()
  if (!token) return { verified: false, reason: "Bot verification challenge required." }

  const f = params.fetchImpl ?? fetch
  try {
    const form = new URLSearchParams({ secret, response: token })
    if (params.remoteIp) form.set("remoteip", params.remoteIp)
    const res = await f("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return { verified: false, reason: "Bot verification service unavailable." }
    const data = (await res.json()) as { success?: boolean }
    return data.success === true
      ? { verified: true }
      : { verified: false, reason: "Bot verification failed. Please retry or use support assistance." }
  } catch {
    return { verified: false, reason: "Bot verification timed out. Please retry." }
  }
}
