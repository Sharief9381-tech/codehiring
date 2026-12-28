/**
 * Atomic MongoDB Idempotency Key Manager (Phase 4 replay & duplicate prevention).
 * Scoped strictly to (actorId, operation, key). Rejects key reuse with different payload (409).
 */
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { hashPayload } from "@/backend/lib/api-security"

const COLLECTION = "idempotency_keys"
const DEFAULT_TTL_SECONDS = 24 * 60 * 60 // 24 hours
let indexReady = false

export interface IdempotencyCheckResult {
  proceed: boolean
  conflict?: boolean
  cachedStatus?: number
  cachedBody?: unknown
  recordId?: string
}

export function sanitizeIdempotencyKey(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null
  const trimmed = raw.trim()
  return /^[a-zA-Z0-9._:-]{8,128}$/.test(trimmed) ? trimmed : null
}

export async function beginIdempotentOperation(params: {
  actorId: string
  operation: string
  key: string
  payload: unknown
  ttlSeconds?: number
}): Promise<IdempotencyCheckResult> {
  if (!isDatabaseAvailable()) return { proceed: true }
  const db = await getDatabase()
  const col = db.collection(COLLECTION)
  if (!indexReady) {
    indexReady = true
    col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {
      indexReady = false
    })
  }

  const recordId = `${params.operation}:${params.actorId}:${params.key}`
  const payloadHash = hashPayload(params.payload)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + (params.ttlSeconds ?? DEFAULT_TTL_SECONDS) * 1000)

  try {
    await col.insertOne({
      _id: recordId as any,
      actorId: params.actorId,
      operation: params.operation,
      payloadHash,
      status: "in_progress",
      createdAt: now,
      expiresAt,
    })
    return { proceed: true, recordId }
  } catch (err: any) {
    if (err?.code !== 11000) throw err
    const existing = await col.findOne({ _id: recordId as any })
    if (!existing) return { proceed: true, recordId }
    if (existing.payloadHash !== payloadHash) {
      return { proceed: false, conflict: true }
    }
    if (existing.status === "completed") {
      return {
        proceed: false,
        cachedStatus: Number(existing.responseStatus ?? 200),
        cachedBody: existing.responseBody ?? { success: true },
      }
    }
    return { proceed: false, cachedStatus: 409, cachedBody: { error: "Duplicate request is currently being processed." } }
  }
}

export async function completeIdempotentOperation(
  recordId: string | undefined,
  responseStatus: number,
  responseBody: unknown,
): Promise<void> {
  if (!recordId || !isDatabaseAvailable()) return
  const db = await getDatabase()
  await db.collection(COLLECTION).updateOne(
    { _id: recordId as any },
    { $set: { status: "completed", responseStatus, responseBody, completedAt: new Date() } },
  ).catch(() => {})
}

export async function releaseIdempotentOperation(recordId: string | undefined): Promise<void> {
  if (!recordId || !isDatabaseAvailable()) return
  const db = await getDatabase()
  await db.collection(COLLECTION).deleteOne({ _id: recordId as any, status: "in_progress" }).catch(() => {})
}
