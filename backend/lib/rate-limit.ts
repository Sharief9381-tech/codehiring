/**
 * Distributed rate limiter for Next.js API routes.
 *
 * Uses MongoDB atomic findOneAndUpdate on the `rate_limits` collection (with a TTL index
 * on `expiresAt`) so limits are enforced consistently across server instances and serverless
 * cold starts. Falls back to an in-memory map ONLY when MONGODB_URI is not configured
 * (e.g. unit tests or offline local dev).
 */
import { isDatabaseAvailable, getDatabase } from "@/backend/lib/database"

interface Window {
  count:   number
  resetAt: number
}

const memoryStore = new Map<string, Window>()
let ttlIndexEnsured = false

// Clean up expired entries every 5 minutes (unref so it never blocks Node exit / tests)
const cleanupTimer = setInterval(() => {
  const now = Date.now()
  for (const [k, w] of memoryStore) {
    if (w.resetAt < now) memoryStore.delete(k)
  }
}, 5 * 60 * 1000)
if (typeof cleanupTimer === "object" && "unref" in cleanupTimer) {
  cleanupTimer.unref()
}

export interface RateLimitResult {
  allowed:   boolean
  remaining: number
  resetAt:   number // epoch ms
}

/**
 * Synchronous in-memory sliding-window limiter (kept for backwards compatibility / tests).
 */
export function rateLimit(
  key:      string,
  action:   string,
  limit:    number,
  windowMs: number,
): RateLimitResult {
  const bucket = `${action}:${key}`
  const now = Date.now()
  const win = memoryStore.get(bucket)

  if (!win || win.resetAt < now) {
    const resetAt = now + windowMs
    memoryStore.set(bucket, { count: 1, resetAt })
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt }
  }

  if (win.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: win.resetAt }
  }

  win.count++
  return { allowed: true, remaining: Math.max(0, limit - win.count), resetAt: win.resetAt }
}

/**
 * Distributed MongoDB-backed rate limiter (fixed window aligned to `windowMs`).
 * Atomic across concurrent requests and multiple server instances.
 */
export async function rateLimitDistributed(
  key:      string,
  action:   string,
  limit:    number,
  windowMs: number,
): Promise<RateLimitResult> {
  if (!isDatabaseAvailable()) {
    return rateLimit(key, action, limit, windowMs)
  }

  const now = Date.now()
  const windowStart = Math.floor(now / windowMs) * windowMs
  const resetAt = windowStart + windowMs
  const bucketId = `${action}:${key}:${windowStart}`

  try {
    const db = await getDatabase()
    const col = db.collection("rate_limits")

    if (!ttlIndexEnsured) {
      ttlIndexEnsured = true
      col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {
        ttlIndexEnsured = false
      })
    }

    const doc = await col.findOneAndUpdate(
      { _id: bucketId as any },
      {
        $inc: { count: 1 },
        $setOnInsert: {
          action,
          key,
          expiresAt: new Date(resetAt + 60_000), // auto-expire shortly after window ends
        },
      },
      { upsert: true, returnDocument: "after" },
    )

    const count: number = (doc as any)?.count ?? 1
    if (count > limit) {
      return { allowed: false, remaining: 0, resetAt }
    }
    return { allowed: true, remaining: Math.max(0, limit - count), resetAt }
  } catch (err) {
    console.warn("Distributed rate limit unavailable, falling back to memory:", err instanceof Error ? err.message : err)
    return rateLimit(key, action, limit, windowMs)
  }
}

/**
 * Reset in-memory buckets (useful for unit tests).
 */
export function _resetMemoryRateLimits(): void {
  memoryStore.clear()
}

/**
 * Extract the caller's IP from a Request.
 */
export function getIP(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  )
}
