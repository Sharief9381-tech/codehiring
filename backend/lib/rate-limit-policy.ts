/**
 * Centralized, configurable Phase 4 rate-limit policy matrix.
 * Pure module (zero Next.js or MongoDB imports) — directly unit-testable.
 *
 * Override any category's max limit in Vercel via env var:
 *   RATE_LIMIT_<CATEGORY_UPPER>_MAX=20
 */

export type RateLimitCategory =
  | "login"
  | "otp_send"
  | "otp_verify"
  | "password_reset"
  | "registration"
  | "public_profile"
  | "peer_compare"
  | "recruiter_search"
  | "job_apply"
  | "job_or_drive_create"
  | "report_generate"
  | "data_export"
  | "ai_request"
  | "code_execution"
  | "file_upload"
  | "dashboard_read"

export interface RateLimitPolicy {
  limit: number
  windowMs: number
  failClosed: boolean
  scope: "ip" | "user" | "org" | "ip+account"
}

export const RATE_LIMIT_POLICIES: Readonly<Record<RateLimitCategory, RateLimitPolicy>> = {
  login:               { limit: 5,   windowMs: 15 * 60 * 1000, failClosed: true,  scope: "ip+account" },
  otp_send:            { limit: 3,   windowMs: 15 * 60 * 1000, failClosed: true,  scope: "ip+account" },
  otp_verify:          { limit: 5,   windowMs: 10 * 60 * 1000, failClosed: true,  scope: "ip+account" },
  password_reset:      { limit: 3,   windowMs: 60 * 60 * 1000, failClosed: true,  scope: "ip+account" },
  registration:        { limit: 5,   windowMs: 60 * 60 * 1000, failClosed: true,  scope: "ip" },
  public_profile:      { limit: 30,  windowMs: 60 * 1000,      failClosed: false, scope: "ip" },
  peer_compare:        { limit: 25,  windowMs: 60 * 1000,      failClosed: false, scope: "user" },
  recruiter_search:    { limit: 30,  windowMs: 60 * 1000,      failClosed: true,  scope: "user" },
  job_apply:           { limit: 10,  windowMs: 60 * 1000,      failClosed: true,  scope: "user" },
  job_or_drive_create: { limit: 10,  windowMs: 60 * 60 * 1000, failClosed: true,  scope: "org" },
  report_generate:     { limit: 5,   windowMs: 10 * 60 * 1000, failClosed: true,  scope: "user" },
  data_export:         { limit: 3,   windowMs: 60 * 60 * 1000, failClosed: true,  scope: "user" },
  ai_request:          { limit: 10,  windowMs: 60 * 1000,      failClosed: true,  scope: "user" },
  code_execution:      { limit: 10,  windowMs: 60 * 1000,      failClosed: true,  scope: "user" },
  file_upload:         { limit: 5,   windowMs: 60 * 1000,      failClosed: true,  scope: "user" },
  dashboard_read:      { limit: 120, windowMs: 60 * 1000,      failClosed: false, scope: "user" },
}

export function getRateLimitPolicy(
  category: RateLimitCategory,
  env: NodeJS.ProcessEnv = process.env,
): RateLimitPolicy {
  const base = RATE_LIMIT_POLICIES[category]
  const overrideKey = `RATE_LIMIT_${category.toUpperCase()}_MAX`
  const raw = env[overrideKey]
  const parsed = raw ? Number(raw) : NaN
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 10_000) {
    return { ...base, limit: parsed }
  }
  return base
}

export function buildRetryAfterSeconds(resetAtMs: number, nowMs = Date.now()): string {
  return String(Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000)))
}
