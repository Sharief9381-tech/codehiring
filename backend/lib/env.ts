/**
 * Centralized environment & secret validation.
 * Never falls back to hardcoded default secrets.
 */

export class MissingSecretError extends Error {
  constructor(name: string) {
    super(`Required environment variable "${name}" is missing or empty.`)
    this.name = "MissingSecretError"
  }
}

const MIN_SECRET_LENGTH = 16

export function requireEnv(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new MissingSecretError(name)
  }
  return value
}

export function requireSecret(name: string, minLength = MIN_SECRET_LENGTH): string {
  const value = requireEnv(name)
  if (value.length < minLength) {
    throw new Error(
      `Environment variable "${name}" must be at least ${minLength} characters long.`
    )
  }
  return value
}

export function getAppUrl(): string {
  const configured = process.env.NEXTAUTH_URL?.trim()
  if (configured) return configured.replace(/\/+$/, "")
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim()}`
  }
  if (process.env.NODE_ENV === "production") {
    throw new MissingSecretError("NEXTAUTH_URL")
  }
  return "http://localhost:3000"
}

export const REQUIRED_PRODUCTION_VARS = [
  "MONGODB_URI",
  "NEXTAUTH_SECRET",
] as const

/**
 * Validates required secrets at server startup in production.
 * Call from instrumentation.ts or server bootstrap.
 * Note: CRON_SECRET is enforced fail-closed inside requireCronSecret()
 * so missing cron config only blocks /api/cron/* instead of taking down all routes.
 */
export function validateStartupSecrets(): void {
  if (process.env.NODE_ENV !== "production") return
  // Skip during `next build` static analysis phase when runtime secrets may not be mounted
  if (process.env.NEXT_PHASE === "phase-production-build") return

  const missing: string[] = []
  for (const name of REQUIRED_PRODUCTION_VARS) {
    if (!process.env[name]?.trim()) missing.push(name)
  }
  if (missing.length > 0) {
    throw new Error(
      `Server startup aborted: missing required environment variable(s): ${missing.join(", ")}`
    )
  }
  if (!process.env.CRON_SECRET?.trim()) {
    console.warn("CRON_SECRET is not set; /api/cron/* endpoints will reject requests until configured.")
  }
}
