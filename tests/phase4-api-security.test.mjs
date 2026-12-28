/**
 * Isolated Phase 4 API Security, Distributed Rate Limiting & Abuse Prevention Tests.
 * Pure offline execution — zero production traffic, DB writes, or network calls.
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import {
  RATE_LIMIT_POLICIES,
  getRateLimitPolicy,
  buildRetryAfterSeconds,
} from "../backend/lib/rate-limit-policy.ts"
import {
  getOrCreateRequestId,
  isTrustedOrigin,
  validateContentType,
  readBoundedJson,
  clampPagination,
  isSafeOutboundUrl,
  verifyWebhookSignature,
  createCircuitBreaker,
  hashPayload,
} from "../backend/lib/api-security.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 4 configurable rate-limit policies & enforcement", () => {
  it("defines all 16 endpoint categories and honors valid env overrides", () => {
    const required = [
      "login", "otp_send", "otp_verify", "password_reset", "registration",
      "public_profile", "peer_compare", "recruiter_search", "job_apply",
      "job_or_drive_create", "report_generate", "data_export", "ai_request",
      "code_execution", "file_upload", "dashboard_read",
    ]
    for (const cat of required) {
      assert.ok(RATE_LIMIT_POLICIES[cat], `Missing rate limit policy: ${cat}`)
    }
    assert.equal(RATE_LIMIT_POLICIES.login.failClosed, true)
    assert.equal(RATE_LIMIT_POLICIES.code_execution.failClosed, true)
    assert.equal(RATE_LIMIT_POLICIES.data_export.failClosed, true)

    assert.equal(getRateLimitPolicy("ai_request", { RATE_LIMIT_AI_REQUEST_MAX: "25" }).limit, 25)
    assert.equal(getRateLimitPolicy("ai_request", { RATE_LIMIT_AI_REQUEST_MAX: "-5" }).limit, 10)
    assert.equal(buildRetryAfterSeconds(Date.now() + 1500), "2")
  })

  it("verifies distributed rate-limit, failClosed, and trusted IP resolution implementation", () => {
    const rlSrc = read("backend/lib/rate-limit.ts")
    assert.ok(rlSrc.includes("findOneAndUpdate"))
    assert.ok(rlSrc.includes("expireAfterSeconds: 0"))
    assert.ok(rlSrc.includes("options.failClosed"))
    assert.ok(rlSrc.includes("unavailable: true"))
    assert.ok(rlSrc.includes("x-vercel-forwarded-for"))
    assert.ok(rlSrc.includes("checkCompositeRateLimits"))
    assert.ok(rlSrc.includes("/^[a-fA-F0-9:.]{3,64}$/"))
    // Does not silently swallow DB failures
    assert.ok(rlSrc.includes("safeLogError"))
  })
})

describe("Phase 4 CSRF, Content-Type, payload bounds & correlation IDs", () => {
  it("blocks cross-origin and null-origin mutations while allowing same-origin & explicit env", () => {
    const sameOrigin = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "PATCH",
      headers: { origin: "https://codehiring.vercel.app", host: "codehiring.vercel.app" },
    })
    assert.equal(isTrustedOrigin(sameOrigin, {}), true)

    const evilOrigin = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "PATCH",
      headers: { origin: "https://evil.example", host: "codehiring.vercel.app" },
    })
    assert.equal(isTrustedOrigin(evilOrigin, {}), false)

    const nullOrigin = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "PATCH",
      headers: { origin: "null", host: "codehiring.vercel.app" },
    })
    assert.equal(isTrustedOrigin(nullOrigin, {}), false)

    // Wildcard ALLOWED_ORIGINS must never be honored
    assert.equal(isTrustedOrigin(evilOrigin, { ALLOWED_ORIGINS: "*" }), false)
    assert.equal(isTrustedOrigin(evilOrigin, { ALLOWED_ORIGINS: "https://evil.example" }), true)
  })

  it("enforces Content-Type, bounded JSON body sizes, malformed JSON, pagination & request IDs", async () => {
    const badCt = new Request("https://example.com", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "hi",
    })
    assert.ok(validateContentType(badCt))

    const oversized = new Request("https://example.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: "x".repeat(500) }),
    })
    const ovRes = await readBoundedJson(oversized, 100)
    assert.equal(ovRes.ok, false)
    assert.equal(ovRes.status, 413)

    const malformed = new Request("https://example.com", {
      method: "POST",
      body: "{bad json",
    })
    const mfRes = await readBoundedJson(malformed, 1000)
    assert.equal(mfRes.ok, false)
    assert.equal(mfRes.status, 400)

    assert.deepEqual(clampPagination("2", "500", 100), { page: 2, limit: 100, skip: 100 })
    assert.deepEqual(clampPagination("-3", "0", 50), { page: 1, limit: 20, skip: 0 })

    const idReq = new Request("https://example.com", { headers: { "x-request-id": "req-12345678" } })
    assert.equal(getOrCreateRequestId(idReq), "req-12345678")
    const badIdReq = new Request("https://example.com", { headers: { "x-request-id": "bad id!@#$" } })
    assert.notEqual(getOrCreateRequestId(badIdReq), "bad id!@#$")
  })
})

describe("Phase 4 SSRF, webhook HMAC, circuit breaker & idempotency", () => {
  it("blocks internal, loopback, metadata, credentialed, and non-HTTPS outbound URLs", () => {
    assert.equal(isSafeOutboundUrl("https://api.github.com/users/octocat", { allowedHosts: ["api.github.com"] }), true)
    assert.equal(isSafeOutboundUrl("http://api.github.com/users/octocat"), false)
    assert.equal(isSafeOutboundUrl("https://127.0.0.1/admin"), false)
    assert.equal(isSafeOutboundUrl("https://169.254.169.254/latest/meta-data"), false)
    assert.equal(isSafeOutboundUrl("https://10.0.0.5/internal"), false)
    assert.equal(isSafeOutboundUrl("https://192.168.1.1/router"), false)
    assert.equal(isSafeOutboundUrl("https://localhost:3000/api"), false)
    assert.equal(isSafeOutboundUrl("https://user:pass@api.github.com/"), false)
    assert.equal(isSafeOutboundUrl("https://evil.com/x", { allowedHosts: ["api.github.com"] }), false)
  })

  it("verifies HMAC-SHA256 webhook signatures and rejects stale/tampered requests", () => {
    const secret = "whsec_test_secret_1234567890"
    const payload = '{"event":"ok"}'
    const ts = 1_700_000_000
    const sig = crypto.createHmac("sha256", secret).update(`${ts}.${payload}`).digest("hex")

    assert.equal(
      verifyWebhookSignature({ payload, signatureHeader: `sha256=${sig}`, timestampHeader: String(ts), secret, nowSeconds: ts + 10 }).valid,
      true,
    )
    assert.equal(
      verifyWebhookSignature({ payload: payload + "x", signatureHeader: sig, timestampHeader: String(ts), secret, nowSeconds: ts + 10 }).valid,
      false,
    )
    assert.equal(
      verifyWebhookSignature({ payload, signatureHeader: sig, timestampHeader: String(ts), secret, nowSeconds: ts + 999 }).valid,
      false,
    )
  })

  it("opens and resets circuit breaker cleanly and hashes payloads deterministically", () => {
    const cb = createCircuitBreaker({ failureThreshold: 2, resetMs: 1000 })
    assert.equal(cb.canRequest(0), true)
    cb.recordFailure(0)
    assert.equal(cb.canRequest(100), true)
    cb.recordFailure(100)
    assert.equal(cb.isOpen(), true)
    assert.equal(cb.canRequest(500), false)
    assert.equal(cb.canRequest(1200), true)

    assert.equal(hashPayload({ a: 1 }), hashPayload({ a: 1 }))
    assert.notEqual(hashPayload({ a: 1 }), hashPayload({ a: 2 }))
  })
})

describe("Phase 4 static route & middleware integration checks", () => {
  it("confirms CSRF, correlation IDs, distributed fail-closed limits, and idempotency wiring", () => {
    const mw = read("middleware.ts")
    assert.ok(mw.includes("isSameOriginOrTrusted"))
    assert.ok(mw.includes("x-request-id"))
    assert.ok(mw.includes('"/api/stats"'))

    assert.ok(read("backend/lib/rate-limit.ts").includes("x-vercel-forwarded-for"))
    assert.ok(read("backend/lib/rate-limit.ts").includes("failClosed"))
    assert.ok(read("backend/lib/idempotency.ts").includes("payloadHash"))

    assert.ok(read("app/api/student/ai-chat/route.ts").includes('getRateLimitPolicy("ai_request")'))
    assert.ok(read("app/api/student/run-code/route.ts").includes('getRateLimitPolicy("code_execution")'))
    assert.ok(read("app/api/student/jobs/apply/route.ts").includes("beginIdempotentOperation"))
    assert.ok(read("app/api/drives/[id]/apply/route.ts").includes('getRateLimitPolicy("job_apply")'))
    assert.ok(read("app/api/student/resume-upload/route.ts").includes('getRateLimitPolicy("file_upload")'))
  })
})
