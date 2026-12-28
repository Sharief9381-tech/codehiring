/**
 * Isolated Phase 4.1 Final API Security Hardening Tests.
 * Covers:
 * - Automated 100% API security registry coverage (all app/api routes & HTTP methods)
 * - Fail-closed rate-limit policies for sensitive/expensive operations
 * - Streamed payload bounds (blocks spoofed/missing Content-Length)
 * - Strict full-origin CSRF + Fetch Metadata + missing-Origin cookie checks
 * - SSRF redirect validation & credential stripping across hosts
 * - Distributed expiring concurrency leases, daily quotas & idempotency wiring
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { RATE_LIMIT_POLICIES } from "../backend/lib/rate-limit-policy.ts"
import {
  isTrustedOrigin,
  readBoundedJson,
  safeFetchExternal,
} from "../backend/lib/api-security.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 4.1 Machine-Readable API Security Registry Coverage", () => {
  it("classifies every exported HTTP method in app/api/**/route.ts with valid guards", () => {
    const registry = JSON.parse(read("backend/lib/api-security-registry.json"))
    const registeredKeys = new Set(registry.endpoints.map((e) => `${e.file}:${e.method}`))
    assert.ok(registry.endpoints.length >= 200)

    const apiRoot = path.join(root, "app/api")
    const walk = (dir) =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
        const full = path.join(dir, ent.name)
        return ent.isDirectory() ? walk(full) : ent.name === "route.ts" ? [full] : []
      })

    const methodRe = /export\s+(?:async\s+)?function\s+(GET|POST|PATCH|PUT|DELETE)\b/g
    const missing = []
    for (const file of walk(apiRoot)) {
      const rel = path.relative(root, file).replace(/\\/g, "/")
      const src = fs.readFileSync(file, "utf8")
      let m
      while ((m = methodRe.exec(src)) !== null) {
        const key = `${rel}:${m[1]}`
        if (!registeredKeys.has(key)) missing.push(key)
      }
    }
    assert.deepEqual(missing, [], `Unclassified endpoints missing from registry: ${missing.join(", ")}`)

    // Every non-public, non-internal endpoint in the registry must carry authRequired: true
    for (const e of registry.endpoints) {
      if (e.classification !== "public" && e.classification !== "internal_service") {
        assert.equal(e.authRequired, true, `${e.path} ${e.method} missing authRequired`)
      }
      assert.ok(RATE_LIMIT_POLICIES[e.rateLimitCategory], `Invalid RL category on ${e.path}`)
    }
  })
})

describe("Phase 4.1 Fail-Closed Rate Limits & Streamed Payload Bounds", () => {
  it("marks all sensitive and expensive categories failClosed: true", () => {
    for (const cat of [
      "login", "otp_send", "otp_verify", "password_reset", "registration",
      "recruiter_search", "job_apply", "job_or_drive_create", "report_generate",
      "data_export", "ai_request", "code_execution", "file_upload",
    ]) {
      assert.equal(RATE_LIMIT_POLICIES[cat].failClosed, true, `${cat} must fail closed`)
    }
  })

  it("rejects oversized streamed payloads even when Content-Length is spoofed/omitted", async () => {
    const chunk = new TextEncoder().encode('{"data":"' + "a".repeat(300) + '"}')
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(chunk)
        controller.close()
      },
    })
    const req = new Request("https://codehiring.vercel.app/api/test", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "5" }, // spoofed!
      body: stream,
      duplex: "half",
    })
    const res = await readBoundedJson(req, 100)
    assert.equal(res.ok, false)
    assert.equal(res.status, 413)
  })
})

describe("Phase 4.1 Strict CSRF & Fetch Metadata Validation", () => {
  it("rejects missing Origin with session cookie unless Sec-Fetch-Site is same-origin, and blocks cross-site", () => {
    const cookieNoOrigin = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "PATCH",
      headers: { cookie: "session_token=abc123" },
    })
    assert.equal(isTrustedOrigin(cookieNoOrigin, {}), false)

    const cookieSameOriginFetchMeta = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "PATCH",
      headers: { cookie: "session_token=abc123", "sec-fetch-site": "same-origin" },
    })
    assert.equal(isTrustedOrigin(cookieSameOriginFetchMeta, {}), true)

    const crossSiteMeta = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "PATCH",
      headers: {
        cookie: "session_token=abc123",
        origin: "https://codehiring.vercel.app",
        "sec-fetch-site": "cross-site",
      },
    })
    assert.equal(isTrustedOrigin(crossSiteMeta, {}), false)

    // Scheme/port mismatch rejected
    const httpDowngrade = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "POST",
      headers: { origin: "http://codehiring.vercel.app" },
    })
    assert.equal(isTrustedOrigin(httpDowngrade, {}), false)

    // Exact match allowed
    const exact = new Request("https://codehiring.vercel.app/api/student/profile", {
      method: "POST",
      headers: { origin: "https://codehiring.vercel.app" },
    })
    assert.equal(isTrustedOrigin(exact, {}), true)
  })
})

describe("Phase 4.1 SSRF Redirect Validation & Credential Stripping", () => {
  it("blocks redirects to internal/metadata IPs and enforces redirect hop limits", async () => {
    const mockRedirectToMeta = async () =>
      new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } })
    await assert.rejects(
      () => safeFetchExternal("https://api.github.com/test", {}, { allowedHosts: ["api.github.com"], fetchImpl: mockRedirectToMeta }),
      /SSRF_BLOCKED:redirect/,
    )

    let seenAuthOnHop2 = null
    const mockCrossHostRedirect = async (url, init) => {
      if (url === "https://api.github.com/start") {
        return new Response(null, { status: 302, headers: { location: "https://raw.githubusercontent.com/file" } })
      }
      seenAuthOnHop2 = new Headers(init.headers).get("authorization")
      return new Response("ok", { status: 200 })
    }
    const res = await safeFetchExternal(
      "https://api.github.com/start",
      { headers: { authorization: "Bearer secret" } },
      { allowedHosts: ["api.github.com", "githubusercontent.com"], fetchImpl: mockCrossHostRedirect },
    )
    assert.equal(res.status, 200)
    assert.equal(seenAuthOnHop2, null) // Authorization header MUST be stripped across hosts!
  })
})

describe("Phase 4.1 Route Integration Verification", () => {
  it("verifies distributed leases, daily quotas, fail-closed limits, CSRF, and idempotency wiring", () => {
    assert.ok(read("backend/lib/distributed-lease.ts").includes("acquireConcurrencyLeases"))
    assert.ok(read("backend/lib/distributed-lease.ts").includes("consumeDailyQuota"))
    assert.ok(read("middleware.ts").includes("sec-fetch-site"))
    assert.ok(read("middleware.ts").includes("request.nextUrl.origin"))
    assert.ok(read("app/api/student/run-code/route.ts").includes("acquireConcurrencyLeases"))
    assert.ok(read("app/api/student/run-code/route.ts").includes("consumeDailyQuota"))
    assert.ok(read("app/api/student/ai-chat/route.ts").includes("acquireConcurrencyLeases"))
    assert.ok(read("app/api/student/ai-chat/route.ts").includes("consumeDailyQuota"))
    assert.ok(read("app/api/recruiter/search/route.ts").includes('getRateLimitPolicy("recruiter_search")'))
    assert.ok(read("app/api/ecosystem/memberships/route.ts").includes("beginIdempotentOperation"))
    assert.ok(read("app/api/ecosystem/connections/route.ts").includes("beginIdempotentOperation"))
  })
})
