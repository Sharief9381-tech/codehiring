/**
 * Pure HTTP, timeout, input-size validation, and safe idempotent retry helpers.
 * Zero Next.js or MongoDB imports so they can be unit-tested directly with node:test.
 */

export class ServiceTimeoutError extends Error {
  constructor(label: string, timeoutMs: number) {
    super(`${label} timed out after ${timeoutMs}ms`)
    this.name = "ServiceTimeoutError"
  }
}

export class PayloadTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`Request body exceeds maximum size of ${maxBytes} bytes`)
    this.name = "PayloadTooLargeError"
  }
}

export class InvalidJsonError extends Error {
  constructor() {
    super("Invalid JSON request body")
    this.name = "InvalidJsonError"
  }
}

/**
 * Compute HTTP Retry-After value in whole seconds (minimum 1).
 */
export function getRetryAfterSeconds(resetAtMs: number, nowMs = Date.now()): number {
  return Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000))
}

export function retryAfterHeaders(resetAtMs: number, nowMs = Date.now()): Record<string, string> {
  return { "Retry-After": String(getRetryAfterSeconds(resetAtMs, nowMs)) }
}

/**
 * Safely parse a JSON request body while enforcing a hard byte limit.
 */
export async function readJsonWithLimit<T = Record<string, unknown>>(
  request: Request,
  maxBytes = 64 * 1024,
): Promise<T> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0")
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new PayloadTooLargeError(maxBytes)
  }

  const text = await request.text()
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new PayloadTooLargeError(maxBytes)
  }

  if (!text.trim()) {
    return {} as T
  }

  try {
    const parsed = JSON.parse(text)
    if (parsed === null || typeof parsed !== "object") {
      throw new InvalidJsonError()
    }
    return parsed as T
  } catch (err) {
    if (err instanceof InvalidJsonError) throw err
    throw new InvalidJsonError()
  }
}

/**
 * fetch() wrapper with an explicit abort timeout and clear ServiceTimeoutError.
 */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 25_000,
  label = "External service",
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const callerSignal = init.signal
  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timer)
      throw new ServiceTimeoutError(label, timeoutMs)
    }
    callerSignal.addEventListener("abort", () => controller.abort(), { once: true })
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ServiceTimeoutError(label, timeoutMs)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504
}

export interface RetryOptions {
  retries?: number
  baseDelayMs?: number
  isRetryable?: (err: unknown) => boolean
}

/**
 * Retries ONLY safe/idempotent operations with exponential backoff.
 * Never use for non-idempotent writes (signup, sending emails, creating orders, etc.).
 */
export async function retryIdempotent<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const retries = Math.max(0, options.retries ?? 2)
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 150)
  const isRetryable = options.isRetryable ?? ((err: unknown) => {
    if (err instanceof ServiceTimeoutError) return true
    if (err instanceof Error && (err.name === "TypeError" || err.name === "AbortError")) return true
    const status = (err as { status?: number } | null)?.status
    return typeof status === "number" && isRetryableHttpStatus(status)
  })

  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await operation()
    } catch (err) {
      lastError = err
      if (attempt >= retries || !isRetryable(err)) {
        throw err
      }
      const delay = baseDelayMs * Math.pow(2, attempt)
      if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay))
      }
    }
  }
  throw lastError
}
