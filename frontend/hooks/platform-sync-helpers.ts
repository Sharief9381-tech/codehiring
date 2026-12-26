/**
 * Pure, testable helpers for student platform syncing.
 * Zero React or Next.js imports so they can be unit-tested directly with node:test.
 */

export const FIVE_MINUTES_MS = 5 * 60 * 1000

export type LinkedPlatformsMap = Record<string, unknown>

export interface UserWithPlatforms {
  linkedPlatforms?: LinkedPlatformsMap
}

export interface SyncSummary {
  successful: number
  total: number
}

export function countLinkedPlatforms(linkedPlatforms?: LinkedPlatformsMap | null): number {
  if (!linkedPlatforms || typeof linkedPlatforms !== "object") return 0
  return Object.keys(linkedPlatforms).length
}

/**
 * Returns true iff there is at least one linked platform and at least one of them
 * is missing a valid `lastSync` timestamp or was synced more than 5 minutes ago.
 */
export function shouldAutoSyncPlatforms(
  linkedPlatforms?: LinkedPlatformsMap | null,
  nowMs = Date.now(),
): boolean {
  if (!linkedPlatforms || typeof linkedPlatforms !== "object") return false
  const entries = Object.entries(linkedPlatforms)
  if (entries.length === 0) return false

  const cutoffMs = nowMs - FIVE_MINUTES_MS
  return entries.some(([, data]) => {
    if (!data || typeof data !== "object" || !("lastSync" in data)) {
      return true
    }
    const raw = (data as { lastSync?: unknown }).lastSync
    if (!raw) return true
    const parsed = new Date(raw as string | number | Date).getTime()
    if (!Number.isFinite(parsed)) return true
    return parsed < cutoffMs
  })
}

/**
 * Returns the next student object to store in state.
 * Protects against wiping existing linked platforms when a sync/reload returns an empty map,
 * unless `allowEmpty` is explicitly true (used when unlinking a platform).
 */
export function selectUpdatedStudent<T extends UserWithPlatforms>(
  currentStudent: T,
  freshUser: T | null | undefined,
  options: { allowEmpty?: boolean } = {},
): T | null {
  if (!freshUser || typeof freshUser !== "object") return null

  const currentCount = countLinkedPlatforms(currentStudent?.linkedPlatforms)
  const freshCount = countLinkedPlatforms(freshUser.linkedPlatforms)

  if (!options.allowEmpty && currentCount > 0 && freshCount === 0) {
    return null
  }
  return freshUser
}

/**
 * Removes a single platform key from a student's linkedPlatforms map cleanly.
 */
export function removePlatformLocally<T extends UserWithPlatforms>(
  currentStudent: T,
  platformId: string,
): T {
  const existing = currentStudent.linkedPlatforms ?? {}
  if (!(platformId in existing)) return currentStudent
  const nextPlatforms: LinkedPlatformsMap = { ...existing }
  delete nextPlatforms[platformId]
  return {
    ...currentStudent,
    linkedPlatforms: nextPlatforms,
  }
}

/**
 * Lightweight mutex preventing overlapping platform syncs / updates.
 */
export function createSyncLock() {
  let active = false
  return {
    tryAcquire(): boolean {
      if (active) return false
      active = true
      return true
    },
    release(): void {
      active = false
    },
    isActive(): boolean {
      return active
    },
  }
}

export interface SyncAndReloadResult<T extends UserWithPlatforms> {
  skipped: boolean
  syncOk: boolean
  summary?: SyncSummary
  errorMessage?: string
  updatedStudent: T | null
  userFetchOk: boolean
}

export async function fetchFreshUser<T extends UserWithPlatforms>(
  fetchImpl: typeof fetch,
): Promise<{ ok: boolean; user: T | null }> {
  const res = await fetchImpl("/api/auth/user", {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    cache: "no-store",
  })
  if (!res.ok) return { ok: false, user: null }
  const data = (await res.json()) as { user?: T }
  return { ok: true, user: data.user ?? null }
}

export async function runSyncAndReload<T extends UserWithPlatforms>(params: {
  fetchImpl: typeof fetch
  lock: ReturnType<typeof createSyncLock>
  currentStudent: T
  allowEmpty?: boolean
  onSyncOk?: (summary?: SyncSummary) => void
}): Promise<SyncAndReloadResult<T>> {
  const { fetchImpl, lock, currentStudent, allowEmpty = false } = params
  if (!lock.tryAcquire()) {
    return {
      skipped: true,
      syncOk: false,
      updatedStudent: null,
      userFetchOk: false,
    }
  }

  try {
    const syncResponse = await fetchImpl("/api/platforms/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    })

    if (!syncResponse.ok) {
      let errorMessage: string | undefined
      try {
        const errorData = (await syncResponse.json()) as { error?: string }
        errorMessage = errorData.error
      } catch {}
      return {
        skipped: false,
        syncOk: false,
        errorMessage,
        updatedStudent: null,
        userFetchOk: false,
      }
    }

    let summary: SyncSummary | undefined
    try {
      const syncData = (await syncResponse.json()) as { summary?: SyncSummary }
      summary = syncData.summary
    } catch {}

    params.onSyncOk?.(summary)

    const fresh = await fetchFreshUser<T>(fetchImpl)
    const updatedStudent = fresh.ok
      ? selectUpdatedStudent(currentStudent, fresh.user, { allowEmpty })
      : null

    return {
      skipped: false,
      syncOk: true,
      summary,
      updatedStudent,
      userFetchOk: fresh.ok,
    }
  } finally {
    lock.release()
  }
}
