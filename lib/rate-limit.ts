/**
 * In-memory rate limiter for Next.js API routes.
 * Uses a sliding-window counter per (key, action) pair.
 * Works on Vercel serverless because each invocation is stateless —
 * this is intentionally simple: good enough to blunt brute-force,
 * not a replacement for a Redis-backed limiter at scale.
 */

interface Window {
  count:     number
  resetAt:   number
}

const store = new Map<string, Window>()

/** Clean up expired entries every 5 minutes to avoid memory growth. */
setInterval(() => {
  const now = Date.now()
  for (const [k, w] of store) {
    if (w.resetAt < now) store.delete(k)
  }
}, 5 * 60 * 1000)

export interface RateLimitResult {
  allowed:    boolean
  remaining:  number
  resetAt:    number   // epoch ms
}

/**
 * @param key      Unique identifier — e.g. IP address or email
 * @param action   Bucket name — e.g. "login", "send-otp"
 * @param limit    Max requests allowed in the window
 * @param windowMs Window duration in milliseconds
 */
export function rateLimit(
  key:      string,
  action:   string,
  limit:    number,
  windowMs: number,
): RateLimitResult {
  const bucket  = `${action}:${key}`
  const now     = Date.now()
  const window  = store.get(bucket)

  if (!window || window.resetAt < now) {
    // Fresh window
    store.set(bucket, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: limit - 1, resetAt: now + windowMs }
  }

  if (window.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: window.resetAt }
  }

  window.count++
  return { allowed: true, remaining: limit - window.count, resetAt: window.resetAt }
}

/**
 * Extract the caller's IP from a Next.js Request.
 * Falls back to "unknown" if none of the headers are present.
 */
export function getIP(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  )
}
