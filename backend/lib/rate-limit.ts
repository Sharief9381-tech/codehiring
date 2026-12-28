/**
 * Distributed MongoDB-backed rate limiter for Next.js API routes.
 *
 * - Atomic `findOneAndUpdate` on `rate_limits` (TTL auto-expiry) across Vercel instances.
 * - Supports `failClosed: true` for sensitive operations (returns `unavailable: true` / 503
 *   when MongoDB is unreachable in production instead of silently bypassing limits).
 * - Uses trusted Vercel/proxy headers for IP resolution (normalized & bounded).
 */
import { isDatabaseAvailable, getDatabase } from "@/backend/lib/database"
import { safeLogError } from "@/backend/lib/token-security"

interface Window {
  count:   number
  resetAt: number
}

const memoryStore = new Map<string, Window>()
let ttlIndexEnsured = false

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
  allowed:      boolean
  remaining:    number
  resetAt:      number // epoch ms
  unavailable?: boolean
}

export interface RateLimitOptions {
  failClosed?: boolean
}

/**
 * Synchronous in-memory fixed-window limiter (offline unit tests & local fallback).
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
 * Distributed MongoDB-backed rate limiter (atomic across concurrent serverless requests).
 */
export async function rateLimitDistributed(
  key:      string,
  action:   string,
  limit:    number,
  windowMs: number,
  options:  RateLimitOptions = {},
): Promise<RateLimitResult> {
  const safeKey = String(key || "unknown").slice(0, 160)
  const safeAction = String(action || "default").slice(0, 80)

  if (!isDatabaseAvailable()) {
    if (options.failClosed && process.env.NODE_ENV === "production") {
      return { allowed: false, remaining: 0, resetAt: Date.now() + 30_000, unavailable: true }
    }
    return rateLimit(safeKey, safeAction, limit, windowMs)
  }

  const now = Date.now()
  const windowStart = Math.floor(now / windowMs) * windowMs
  const resetAt = windowStart + windowMs
  const bucketId = `${safeAction}:${safeKey}:${windowStart}`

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
          action: safeAction,
          key: safeKey,
          expiresAt: new Date(resetAt + 60_000),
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
    safeLogError(`rate-limit:${safeAction}`, err)
    if (options.failClosed && process.env.NODE_ENV === "production") {
      return { allowed: false, remaining: 0, resetAt: now + 30_000, unavailable: true }
    }
    return rateLimit(safeKey, safeAction, limit, windowMs)
  }
}

/**
 * Checks multiple independent rate-limit buckets (e.g., per-user + per-org) so shared
 * campus Wi-Fi IPs aren't unfairly blocked while abusive accounts stay throttled.
 */
export async function checkCompositeRateLimits(
  checks: Array<{ key: string; action: string; limit: number; windowMs: number; failClosed?: boolean }>,
): Promise<RateLimitResult> {
  let minRemaining = Number.POSITIVE_INFINITY
  let maxResetAt = Date.now()
  for (const c of checks) {
    const res = await rateLimitDistributed(c.key, c.action, c.limit, c.windowMs, { failClosed: c.failClosed })
    if (!res.allowed) return res
    minRemaining = Math.min(minRemaining, res.remaining)
    maxResetAt = Math.max(maxResetAt, res.resetAt)
  }
  return {
    allowed: true,
    remaining: Number.isFinite(minRemaining) ? minRemaining : 0,
    resetAt: maxResetAt,
  }
}

export function _resetMemoryRateLimits(): void {
  memoryStore.clear()
}

/**
 * Resolves caller IP using trusted deployment headers (Vercel overwrites
 * `x-vercel-forwarded-for` at the edge; fall back cleanly to `x-real-ip` / first XFF).
 */
export function getIP(request: Request): string {
  const candidates = [
    request.headers.get("x-vercel-forwarded-for"),
    request.headers.get("cf-connecting-ip"),
    request.headers.get("x-real-ip"),
    request.headers.get("x-forwarded-for"),
  ]
  for (const raw of candidates) {
    if (!raw) continue
    const first = raw.split(",")[0]?.trim() ?? ""
    if (/^[a-fA-F0-9:.]{3,64}$/.test(first)) {
      return first
    }
  }
  return "unknown"
}
