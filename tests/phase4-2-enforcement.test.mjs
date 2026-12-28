/**
 * Isolated Phase 4.2 Security Enforcement, Atomic Leases, DNS/Stream SSRF & Provider Tests.
 * Zero production DB or network calls.
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { isBlockedResolvedIp, readBoundedResponseText } from "../backend/lib/outbound-fetch.ts"
import { createCircuitBreaker } from "../backend/lib/api-security.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 4.2 DNS/IP Validation & Streamed Response Limits", () => {
  it("blocks private, loopback, CGNAT, link-local, metadata, multicast, and IPv6-mapped internal IPs", () => {
    for (const bad of [
      "127.0.0.1", "10.0.0.1", "192.168.1.5", "172.16.0.1", "172.31.255.254",
      "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1",
      "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254",
    ]) {
      assert.equal(isBlockedResolvedIp(bad), true, `Expected blocked IP: ${bad}`)
    }
    for (const ok of ["8.8.8.8", "1.1.1.1", "140.82.121.4"]) {
      assert.equal(isBlockedResolvedIp(ok), false, `Expected public IP allowed: ${ok}`)
    }
  })

  it("cancels oversized streamed responses immediately regardless of spoofed Content-Length", async () => {
    let cancelled = false
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(250)))
        // Leave stream open like a real large chunked response so cancel() aborts it
      },
      cancel() {
        cancelled = true
      },
    })
    const res = new Response(stream, {
      status: 200,
      headers: { "content-length": "10" }, // spoofed small Content-Length
    })
    await assert.rejects(() => readBoundedResponseText(res, 100), /RESPONSE_TOO_LARGE/)
    assert.equal(cancelled, true)

    const okRes = new Response("hello world", { status: 200 })
    assert.equal(await readBoundedResponseText(okRes, 100), "hello world")
  })
})

describe("Phase 4.2 Atomic Concurrency Leases, Active Policy & Route Wiring", () => {
  it("uses atomic conditional $expr/$size/$push and $pull expiry recovery in distributed-lease.ts", () => {
    const src = read("backend/lib/distributed-lease.ts")
    assert.ok(src.includes("$pull"))
    assert.ok(src.includes("$expr"))
    assert.ok(src.includes("$size"))
    assert.ok(src.includes("$push"))
    assert.ok(src.includes("renewConcurrencyLease"))
    assert.ok(src.includes("releaseConcurrencyHandles"))
    assert.ok(src.includes("unavailable: true"))
  })

  it("actively consumes api-security-registry.json and enforces resource budgets in live routes", () => {
    const policyEngine = read("backend/lib/api-security-policy.ts")
    assert.ok(policyEngine.includes('import registryData from "./api-security-registry.json"'))
    assert.ok(policyEngine.includes("getEndpointPolicy"))
    assert.ok(policyEngine.includes("enforceResourceBudget"))
    assert.ok(policyEngine.includes("callWithRetryAndBreaker"))

    for (const rel of [
      "app/api/student/sync-stats/route.ts",
      "app/api/recruiter/copilot/route.ts",
      "app/api/student/resume-ai/route.ts",
      "app/api/recruiter/jobs/route.ts",
      "app/api/drives/route.ts",
    ]) {
      assert.ok(read(rel).includes("enforceResourceBudget"), `${rel} missing enforceResourceBudget`)
    }
    assert.ok(read("app/api/recruiter/copilot/route.ts").includes('requireVerifiedOrganization(_rlUser, "company")'))
    assert.ok(read("app/api/recruiter/jobs/route.ts").includes("beginIdempotentOperation"))
    assert.ok(read("app/api/drives/route.ts").includes("beginIdempotentOperation"))
    assert.ok(read(".env.example").includes("DAILY_QUOTA_AI_CHAT"))
    assert.ok(read(".env.example").includes("RATE_LIMIT_AI_REQUEST_MAX"))
    assert.ok(read(".env.example").includes("DATA_ENCRYPTION_KEYS"))
    assert.ok(fs.existsSync(path.join(root, "docs/PHASE4.2-SECURITY-ENFORCEMENT.md")))
  })

  it("circuit breaker recovers cleanly after reset window", () => {
    const cb = createCircuitBreaker({ failureThreshold: 2, resetMs: 500 })
    cb.recordFailure(0)
    cb.recordFailure(100)
    assert.equal(cb.isOpen(), true)
    assert.equal(cb.canRequest(300), false)
    assert.equal(cb.canRequest(700), true)
    assert.equal(cb.isOpen(), false)
  })
})
