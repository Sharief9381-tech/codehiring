/**
 * Atomic Distributed Concurrency Leases & Daily Resource Quotas (MongoDB-backed).
 *
 * Uses per-bucket lease arrays with atomic `$pull` (expired recovery) + conditional
 * `$expr: { $lt: [{ $size: "$leases" }, maxConcurrent] }` inside `findOneAndUpdate`,
 * ensuring zero concurrency races across multiple Vercel serverless instances.
 *
 * Crashed/abandoned requests automatically free their slots once `expiresAt` passes.
 */
import crypto from "crypto"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { safeLogError } from "@/backend/lib/token-security"

const LEASE_COLLECTION = "concurrency_leases"
const QUOTA_COLLECTION = "resource_quotas"

let indexesEnsured = false

async function ensureLeaseIndexes() {
  if (indexesEnsured || !isDatabaseAvailable()) return
  indexesEnsured = true
  try {
    const db = await getDatabase()
    await Promise.all([
      db.collection(LEASE_COLLECTION).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection(QUOTA_COLLECTION).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ])
  } catch {
    indexesEnsured = false
  }
}

export interface LeaseHandle {
  bucket: string
  leaseId: string
}

export interface LeaseResult {
  acquired: boolean
  leaseIds: string[]
  handles: LeaseHandle[]
  unavailable?: boolean
  blockedBucket?: string
}

/**
 * Atomically acquires one expiring lease slot per bucket using conditional MongoDB updates.
 * Automatically cleans up previously acquired slots if any later bucket is full or fails.
 */
export async function acquireConcurrencyLeases(
  buckets: Array<{ name: string; maxConcurrent: number }>,
  ttlMs = 60_000,
): Promise<LeaseResult> {
  if (!isDatabaseAvailable()) {
    if (process.env.NODE_ENV === "production") {
      return { acquired: false, leaseIds: [], handles: [], unavailable: true }
    }
    return { acquired: true, leaseIds: [], handles: [] }
  }

  await ensureLeaseIndexes()
  const acquired: LeaseHandle[] = []
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ttlMs)

  try {
    const db = await getDatabase()
    const col = db.collection(LEASE_COLLECTION)

    for (const b of buckets) {
      const maxSlots = Math.max(1, Math.floor(b.maxConcurrent))
      const leaseId = crypto.randomUUID()

      // Ensure bucket document exists (idempotent upsert)
      await col.updateOne(
        { _id: b.name as any },
        { $setOnInsert: { leases: [], expiresAt } },
        { upsert: true },
      )

      // 1. Prune expired leases from crashed/abandoned invocations
      await col.updateOne(
        { _id: b.name as any },
        { $pull: { leases: { expiresAt: { $lte: now } } } as any },
      )

      // 2. Atomically claim slot ONLY when active count < maxSlots
      const claimed = await col.findOneAndUpdate(
        {
          _id: b.name as any,
          $expr: { $lt: [{ $size: { $ifNull: ["$leases", []] } }, maxSlots] },
        },
        {
          $push: { leases: { id: leaseId, expiresAt } } as any,
          $set: { expiresAt: new Date(now.getTime() + Math.max(ttlMs, 10 * 60_000)), updatedAt: now },
        },
        { returnDocument: "after" },
      )

      if (!claimed) {
        await releaseConcurrencyHandles(acquired)
        return { acquired: false, leaseIds: [], handles: [], blockedBucket: b.name }
      }

      acquired.push({ bucket: b.name, leaseId })
    }

    return {
      acquired: true,
      leaseIds: acquired.map((h) => `${h.bucket}::${h.leaseId}`),
      handles: acquired,
    }
  } catch (err) {
    safeLogError("concurrency-lease:acquire", err)
    await releaseConcurrencyHandles(acquired)
    if (process.env.NODE_ENV === "production") {
      return { acquired: false, leaseIds: [], handles: [], unavailable: true }
    }
    return { acquired: true, leaseIds: [], handles: [] }
  }
}

/**
 * Extends lease expiration for long-running legitimate operations.
 */
export async function renewConcurrencyLease(
  bucket: string,
  leaseId: string,
  ttlMs = 60_000,
): Promise<boolean> {
  if (!bucket || !leaseId || !isDatabaseAvailable()) return false
  try {
    const db = await getDatabase()
    const newExpiry = new Date(Date.now() + ttlMs)
    const res = await db.collection(LEASE_COLLECTION).updateOne(
      { _id: bucket as any, "leases.id": leaseId },
      { $set: { "leases.$.expiresAt": newExpiry, expiresAt: new Date(Date.now() + Math.max(ttlMs, 10 * 60_000)) } },
    )
    return res.matchedCount > 0
  } catch (err) {
    safeLogError("concurrency-lease:renew", err)
    return false
  }
}

export async function releaseConcurrencyHandles(handles: LeaseHandle[]): Promise<void> {
  if (!handles || handles.length === 0 || !isDatabaseAvailable()) return
  try {
    const db = await getDatabase()
    const col = db.collection(LEASE_COLLECTION)
    await Promise.all(
      handles.map((h) =>
        col.updateOne(
          { _id: h.bucket as any },
          { $pull: { leases: { id: h.leaseId } } as any },
        ),
      ),
    )
  } catch (err) {
    safeLogError("concurrency-lease:release", err)
  }
}

/**
 * Backwards-compatible release helper accepting encoded `bucket::leaseId` strings.
 */
export async function releaseConcurrencyLeases(leaseIds: string[]): Promise<void> {
  if (!leaseIds || leaseIds.length === 0) return
  const handles: LeaseHandle[] = []
  for (const raw of leaseIds) {
    const idx = raw.lastIndexOf("::")
    if (idx > 0) {
      handles.push({ bucket: raw.slice(0, idx), leaseId: raw.slice(idx + 2) })
    }
  }
  await releaseConcurrencyHandles(handles)
}

export interface DailyQuotaResult {
  allowed: boolean
  used: number
  limit: number
  unavailable?: boolean
}

export function getDailyQuotaLimit(category: string, fallback: number, env: NodeJS.ProcessEnv = process.env): number {
  const raw = env[`DAILY_QUOTA_${category.toUpperCase()}`]
  const parsed = raw ? Number(raw) : NaN
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 1_000_000) return parsed
  return fallback
}

/**
 * Atomic UTC-day resource budget counter (user / org / global scopes).
 */
export async function consumeDailyQuota(
  scopeKey: string,
  category: string,
  limit: number,
  options: { failClosed?: boolean } = { failClosed: true },
): Promise<DailyQuotaResult> {
  if (!isDatabaseAvailable()) {
    if (options.failClosed && process.env.NODE_ENV === "production") {
      return { allowed: false, used: 0, limit, unavailable: true }
    }
    return { allowed: true, used: 0, limit }
  }

  await ensureLeaseIndexes()
  const now = new Date()
  const dayKey = now.toISOString().slice(0, 10)
  const docId = `${category}:${scopeKey}:${dayKey}`
  const expiresAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 2))

  try {
    const db = await getDatabase()
    const doc = await db.collection(QUOTA_COLLECTION).findOneAndUpdate(
      { _id: docId as any },
      {
        $inc: { used: 1 },
        $setOnInsert: { category, scopeKey, dayKey, expiresAt },
      },
      { upsert: true, returnDocument: "after" },
    )
    const used = Number((doc as any)?.used ?? 1)
    return { allowed: used <= limit, used, limit }
  } catch (err) {
    safeLogError(`daily-quota:${category}`, err)
    if (options.failClosed && process.env.NODE_ENV === "production") {
      return { allowed: false, used: 0, limit, unavailable: true }
    }
    return { allowed: true, used: 0, limit }
  }
}
