import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import {
  InvalidJsonError,
  PayloadTooLargeError,
  ServiceTimeoutError,
  fetchWithTimeout,
  getRetryAfterSeconds,
  isRetryableHttpStatus,
  readJsonWithLimit,
  retryAfterHeaders,
  retryIdempotent,
} from "../backend/lib/http-utils.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("rate-limit Retry-After & single lockfile checks", () => {
  it("computes positive Retry-After seconds and header", () => {
    const now = 1_000_000
    assert.equal(getRetryAfterSeconds(now + 15_200, now), 16)
    assert.equal(getRetryAfterSeconds(now - 5_000, now), 1)
    assert.deepEqual(retryAfterHeaders(now + 3_000, now), { "Retry-After": "3" })
  })

  it("includes Retry-After on every 429 rate-limit route (excluding silent anti-enumeration forgot-password)", () => {
    const apiDir = path.join(root, "app/api")
    const walk = (d) =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(d, e.name)
        return e.isDirectory() ? walk(full) : e.name === "route.ts" ? [full] : []
      })
    for (const file of walk(apiDir)) {
      const rel = path.relative(root, file).replace(/\\/g, "/")
      if (rel === "app/api/auth/forgot-password/route.ts") continue
      const src = fs.readFileSync(file, "utf8")
      if (src.includes("rateLimit")) {
        assert.ok(src.includes("Retry-After"), `${rel} must return Retry-After on 429`)
      }
    }
  })

  it("keeps a single package manager lockfile and pins all dependencies", () => {
    assert.equal(fs.existsSync(path.join(root, "package-lock.json")), true)
    assert.equal(fs.existsSync(path.join(root, "pnpm-lock.yaml")), false)
    const pkg = JSON.parse(read("package.json"))
    for (const sec of ["dependencies", "devDependencies"]) {
      for (const [name, ver] of Object.entries(pkg[sec] || {})) {
        assert.notEqual(ver, "latest", `${sec}.${name} must be pinned`)
        assert.notEqual(ver, "*", `${sec}.${name} must be pinned`)
      }
    }
  })
})

describe("input validation & request body size limits", () => {
  it("parses valid JSON within the byte limit", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@b.com" }),
    })
    const body = await readJsonWithLimit(req, 1024)
    assert.deepEqual(body, { email: "a@b.com" })
  })

  it("rejects oversized bodies via Content-Length or actual byte size", async () => {
    const r1 = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Length": "5000" },
      body: JSON.stringify({ x: 1 }),
    })
    await assert.rejects(() => readJsonWithLimit(r1, 100), PayloadTooLargeError)

    const r2 = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ big: "a".repeat(500) }),
    })
    await assert.rejects(() => readJsonWithLimit(r2, 100), PayloadTooLargeError)
  })

  it("rejects malformed JSON and non-object JSON payloads", async () => {
    const bad = new Request("http://localhost/api/test", { method: "POST", body: "{not-json" })
    await assert.rejects(() => readJsonWithLimit(bad, 1024), InvalidJsonError)

    const prim = new Request("http://localhost/api/test", { method: "POST", body: '"hello"' })
    await assert.rejects(() => readJsonWithLimit(prim, 1024), InvalidJsonError)
  })
})

describe("timeouts, safe idempotent retries, and service failure handling", () => {
  it("aborts slow upstream calls with ServiceTimeoutError", async () => {
    const server = http.createServer((_req, res) => {
      setTimeout(() => {
        res.writeHead(200)
        res.end("late")
      }, 300)
    })
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    const { port } = server.address()
    try {
      await assert.rejects(
        () => fetchWithTimeout(`http://127.0.0.1:${port}/`, {}, 50, "SlowService"),
        ServiceTimeoutError,
      )
    } finally {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it("retries retryable failures and stops immediately on non-retryable 4xx errors", async () => {
    assert.equal(isRetryableHttpStatus(429), true)
    assert.equal(isRetryableHttpStatus(503), true)
    assert.equal(isRetryableHttpStatus(400), false)
    assert.equal(isRetryableHttpStatus(401), false)

    let attempts = 0
    const res = await retryIdempotent(
      async () => {
        attempts++
        if (attempts < 2) {
          const e = new Error("temp")
          e.status = 503
          throw e
        }
        return "recovered"
      },
      { retries: 2, baseDelayMs: 1 },
    )
    assert.equal(res, "recovered")
    assert.equal(attempts, 2)

    let badAttempts = 0
    await assert.rejects(
      () =>
        retryIdempotent(
          async () => {
            badAttempts++
            const e = new Error("bad request")
            e.status = 400
            throw e
          },
          { retries: 3, baseDelayMs: 1 },
        ),
      /bad request/,
    )
    assert.equal(badAttempts, 1)
  })

  it("configures explicit timeouts in OpenAI, Gemini, Groq, email, and database clients", () => {
    assert.ok(read("backend/lib/database.ts").includes("serverSelectionTimeoutMS"))
    assert.ok(read("backend/lib/openai.ts").includes("fetchWithTimeout"))
    assert.ok(read("backend/lib/gemini.ts").includes("AbortSignal.timeout"))
    assert.ok(read("backend/lib/groq.ts").includes("AbortSignal.timeout"))
    assert.ok(read("backend/lib/email.ts").includes("connectionTimeout"))
    assert.ok(read("backend/lib/email.ts").includes("socketTimeout"))
    // Email send must NOT auto-retry to avoid duplicate OTP/reset emails
    assert.equal(read("backend/lib/email.ts").includes("retryIdempotent"), false)
  })
})
