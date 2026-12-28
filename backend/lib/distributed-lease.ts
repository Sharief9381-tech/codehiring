/**
 * Distributed Concurrency Leases & Daily Resource Quotas (MongoDB-backed).
 *
 * - Expiring leases (`concurrency_leases`) ensure crashed or abandoned serverless
 *   invocations CANNOT permanently hold concurrency slots.
 * - Supports user, organization, and global concurrency limits.
 * - Daily usage budgets (`resource_quotas`) prevent runaway AI / code execution costs.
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
      db.collection(LEASE_COLLECTION).createIndex({ bucket: 1, expiresAt: 1 }),
      db.collection(QUOTA_COLLECTION).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ])
  } catch {
    indexesEnsured = false
  }
}

export interface LeaseResult {
  acquired: boolean
  leaseIds: string[]
  unavailable?: boolean
  blockedBucket?: string
}

/**
 * Acquires one expiring lease slot per bucket atomically.
 * Releases any previously acquired leases immediately if a later bucket is full.
 */
export async function acquireConcurrencyLeases(
  buckets: Array<{ name: string; maxConcurrent: number }>,
  ttlMs = 60_000,
): Promise<LeaseResult> {
  if (!isDatabaseAvailable()) {
    if (process.env.NODE_ENV === "production") {
      return { acquired: false, leaseIds: [], unavailable: true }
    }
    return { acquired: true, leaseIds: [] }
  }

  await ensureLeaseIndexes()
  const acquiredIds: string[] = []
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ttlMs)

  try {
    const db = await getDatabase()
    const col = db.collection(LEASE_COLLECTION)

    for (const b of buckets) {
      // Remove expired leases for this bucket first (defense in depth alongside TTL monitor)
      const active = await col.countDocuments({ bucket: b.name, expiresAt: { $gt: now } })
      if (active >= b.maxConcurrent) {
        await releaseConcurrencyLeases(acquiredIds)
        return { acquired: false, leaseIds: [], blockedBucket: b.name }
      }
      const id = `${b.name}:${crypto.randomUUID()}`
      await col.insertOne({ _id: id as any, bucket: b.name, createdAt: now, expiresAt })
      acquiredIds.push(id)

      // Re-check after insert to eliminate race under heavy concurrency
      const after = await col.countDocuments({ bucket: b.name, expiresAt: { $gt: now } })
      if (after > b.maxConcurrent) {
        await releaseConcurrencyLeases(acquiredIds)
        return { acquired: false, leaseIds: [], blockedBucket: b.name }
      }
    }
    return { acquired: true, leaseIds: acquiredIds }
  } catch (err) {
    safeLogError("concurrency-lease:acquire", err)
    await releaseConcurrencyLeases(acquiredIds)
    if (process.env.NODE_ENV === "production") {
      return { acquired: false, leaseIds: [], unavailable: true }
    }
    return { acquired: true, leaseIds: [] }
  }
}

export async function releaseConcurrencyLeases(leaseIds: string[]): Promise<void> {
  if (!leaseIds || leaseIds.length === 0 || !isDatabaseAvailable()) return
  try {
    const db = await getDatabase()
    await db.collection(LEASE_COLLECTION).deleteMany({ _id: { $in: leaseIds as any[] } })
  } catch (err) {
    safeLogError("concurrency-lease:release", err)
  }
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
 * Atomic UTC-day resource budget counter (e.g., daily AI messages or code runs per user/org).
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
