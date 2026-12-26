/**
 * Lightweight, zero-cost structured error monitoring.
 * Redacts PII, tokens, OTPs, secrets, and stdin before emitting structured JSON logs.
 * Optional ERROR_WEBHOOK_URL can be set later by the operator — no paid SDK included.
 */
import { redactPII } from "./token-security"

export interface ErrorEvent {
  timestamp: string
  level: "error" | "warn"
  context: string
  errorName: string
  metadata: Record<string, unknown>
}

export function captureError(
  context: string,
  err: unknown,
  metadata?: Record<string, unknown>,
): ErrorEvent {
  const event: ErrorEvent = {
    timestamp: new Date().toISOString(),
    level: "error",
    context,
    errorName: err instanceof Error ? err.name : "UnknownError",
    metadata: redactPII(metadata),
  }

  console.error(JSON.stringify(event))

  // Optional self-hosted webhook (never sends PII or stack traces)
  const webhook = process.env.ERROR_WEBHOOK_URL?.trim()
  if (webhook) {
    fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {})
  }

  return event
}
