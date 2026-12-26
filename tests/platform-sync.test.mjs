import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  FIVE_MINUTES_MS,
  createSyncLock,
  removePlatformLocally,
  runSyncAndReload,
  selectUpdatedStudent,
  shouldAutoSyncPlatforms,
} from "../frontend/hooks/platform-sync-helpers.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("usePlatformSync pure helpers", () => {
  it("runs auto-sync only when platforms exist and at least one is missing lastSync or older than 5 minutes", () => {
    const now = 10_000_000
    assert.equal(shouldAutoSyncPlatforms({}, now), false)
    assert.equal(shouldAutoSyncPlatforms(null, now), false)

    // Fresh (< 5 min) -> skip auto-sync
    assert.equal(
      shouldAutoSyncPlatforms(
        { leetcode: { username: "a", lastSync: new Date(now - FIVE_MINUTES_MS + 10_000).toISOString() } },
        now,
      ),
      false,
    )

    // Stale (> 5 min) -> sync
    assert.equal(
      shouldAutoSyncPlatforms(
        { leetcode: { username: "a", lastSync: new Date(now - FIVE_MINUTES_MS - 1_000).toISOString() } },
        now,
      ),
      true,
    )

    // Missing lastSync -> sync
    assert.equal(shouldAutoSyncPlatforms({ github: { username: "b" } }, now), true)
    assert.equal(shouldAutoSyncPlatforms({ github: { username: "b", lastSync: null } }, now), true)
  })

  it("never wipes existing platforms when reload returns empty unless allowEmpty is true (unlink)", () => {
    const current = { _id: "u1", linkedPlatforms: { leetcode: { username: "alice" } } }
    const emptyFresh = { _id: "u1", linkedPlatforms: {} }
    const validFresh = { _id: "u1", linkedPlatforms: { leetcode: { username: "alice", stats: { totalSolved: 100 } } } }

    assert.equal(selectUpdatedStudent(current, emptyFresh, { allowEmpty: false }), null)
    assert.deepEqual(selectUpdatedStudent(current, validFresh, { allowEmpty: false }), validFresh)
    assert.deepEqual(selectUpdatedStudent(current, emptyFresh, { allowEmpty: true }), emptyFresh)
  })

  it("removes only the unlinked platform locally", () => {
    const current = {
      _id: "u1",
      linkedPlatforms: { leetcode: { username: "a" }, github: { username: "b" } },
    }
    const next = removePlatformLocally(current, "leetcode")
    assert.deepEqual(Object.keys(next.linkedPlatforms), ["github"])
    // Original object not mutated
    assert.deepEqual(Object.keys(current.linkedPlatforms), ["leetcode", "github"])
  })

  it("prevents two syncs from running at the same time", async () => {
    const lock = createSyncLock()
    let releaseFirst
    const gate = new Promise((resolve) => (releaseFirst = resolve))
    let calls = 0

    const mockFetch = async (url) => {
      calls++
      if (url === "/api/platforms/sync") {
        await gate
        return new Response(JSON.stringify({ summary: { successful: 1, total: 1 } }), { status: 200 })
      }
      return new Response(
        JSON.stringify({ user: { _id: "u1", linkedPlatforms: { leetcode: { username: "a" } } } }),
        { status: 200 },
      )
    }

    const current = { _id: "u1", linkedPlatforms: { leetcode: { username: "a" } } }
    const p1 = runSyncAndReload({ fetchImpl: mockFetch, lock, currentStudent: current })
    const p2 = runSyncAndReload({ fetchImpl: mockFetch, lock, currentStudent: current })

    const r2 = await p2
    assert.equal(r2.skipped, true)
    assert.equal(lock.isActive(), true)

    releaseFirst()
    const r1 = await p1
    assert.equal(r1.skipped, false)
    assert.equal(r1.syncOk, true)
    assert.deepEqual(r1.summary, { successful: 1, total: 1 })
    assert.ok(r1.updatedStudent)
    assert.equal(lock.isActive(), false)
    assert.equal(calls, 2)
  })

  it("preserves existing student data and returns errorMessage when sync fails", async () => {
    const lock = createSyncLock()
    const failingFetch = async () =>
      new Response(JSON.stringify({ error: "Upstream unavailable" }), { status: 503 })

    const current = { _id: "u1", linkedPlatforms: { leetcode: { username: "a" } } }
    const res = await runSyncAndReload({ fetchImpl: failingFetch, lock, currentStudent: current })

    assert.equal(res.skipped, false)
    assert.equal(res.syncOk, false)
    assert.equal(res.errorMessage, "Upstream unavailable")
    assert.equal(res.updatedStudent, null)
    assert.equal(lock.isActive(), false)
  })

  it("wires usePlatformSync into dashboard-client.tsx without duplicate inline sync fetches", () => {
    const src = read("frontend/components/student/dashboard-client.tsx")
    assert.ok(src.includes("usePlatformSync"))
    assert.equal(src.includes("/api/platforms/sync"), false)
    assert.equal(src.includes("/api/platforms/link"), false)
    assert.equal(src.includes("/api/auth/user"), false)
  })
})
