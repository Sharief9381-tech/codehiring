/**
 * Phase 11 Structured Privacy-Safe Logger.
 * Emits JSON logs with timestamp, severity, category, service, and correlation ID.
 * Automatically strips passwords, tokens, OTPs, cookies, API keys, and raw resumes.
 */
export type LogLevel = "info" | "warn" | "error"

const REDACTED_KEYS = new Set([
  "password", "pass", "pwd", "token", "sessionToken", "session_token",
  "resetToken", "resetTokenHash", "otp", "otpHash", "cookie", "cookies",
  "authorization", "apiKey", "api_key", "secret", "clientSecret",
  "resumeFile", "dataUri", "email", "phone", "rollNumber", "stdin",
])

export function redactLogObject(input: unknown, depth = 0): unknown {
  if (depth > 6 || input === null || input === undefined) return input
  if (typeof input !== "object") return input
  if (Array.isArray(input)) return input.slice(0, 20).map((x) => redactLogObject(x, depth + 1))
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k) || /secret|token|password|apikey|cookie/i.test(k)) {
      out[k] = "[REDACTED]"
    } else {
      out[k] = redactLogObject(v, depth + 1)
    }
  }
  return out
}

export function logStructured(params: {
  level: LogLevel
  category: string
  message: string
  requestId?: string | null
  meta?: Record<string, unknown>
}): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level: params.level,
    service: "codehiring-web",
    category: params.category,
    requestId: params.requestId ?? null,
    message: String(params.message).slice(0, 300),
    ...(params.meta ? { meta: redactLogObject(params.meta) } : {}),
  }
  const line = JSON.stringify(entry)
  if (params.level === "error") console.error(line)
  else if (params.level === "warn") console.warn(line)
  else console.log(line)
}
