import { describe, it } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import http from "node:http"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const executor = require("../code-executor/server.js")

describe("code-executor security & isolation", () => {
  it("fails at startup when EXECUTOR_SECRET is missing or too short", () => {
    assert.throws(() => executor.getRequiredSecret({}), /EXECUTOR_SECRET/)
    assert.throws(
      () => executor.getRequiredSecret({ EXECUTOR_SECRET: "short" }),
      /at least 16 characters/,
    )
    assert.equal(
      executor.getRequiredSecret({ EXECUTOR_SECRET: "a-very-strong-secret-token-1234" }),
      "a-very-strong-secret-token-1234",
    )
  })

  it("compares bearer tokens safely including mismatched lengths", () => {
    assert.equal(executor.isSafeTokenEqual("abc123", "abc123"), true)
    assert.equal(executor.isSafeTokenEqual("abc123", "abc124"), false)
    assert.equal(executor.isSafeTokenEqual("short", "much-longer-token"), false)
    assert.equal(executor.isSafeTokenEqual("", "abc123"), false)
    assert.equal(executor.isSafeTokenEqual(null, "abc123"), false)
  })

  it("validates language allowlist, code size, stdin size, and timeout bounds", () => {
    assert.ok(executor.validateExecuteRequest({ language: "bash", code: "ls" }).error)
    assert.ok(executor.validateExecuteRequest({ language: "python", code: "   " }).error)
    assert.ok(
      executor.validateExecuteRequest({ language: "python", code: "x".repeat(40_000) }).error,
    )
    const ok = executor.validateExecuteRequest({
      language: "Python",
      code: "print(1)",
      timeoutMs: 999_999,
    })
    assert.equal(ok.error, undefined)
    assert.equal(ok.language, "python")
    assert.equal(ok.timeoutMs, 10_000)
  })

  it("builds Docker command with strict isolation flags", () => {
    const args = executor.buildDockerArgs({
      containerName: "ch-exec-test",
      workDir: "/tmp/ch-exec-test",
      spec: executor.LANGUAGE_SPECS.python,
    })
    assert.ok(args.includes("--rm"))
    assert.ok(args.includes("--network=none"))
    assert.ok(args.includes("--user=65534:65534"))
    assert.ok(args.includes("--read-only"))
    assert.ok(args.includes("--cap-drop=ALL"))
    assert.ok(args.includes("--security-opt=no-new-privileges"))
    assert.ok(args.includes("--cpus=0.5"))
    assert.ok(args.includes("--memory=128m"))
    assert.ok(args.includes("--memory-swap=128m"))
    assert.ok(args.includes("--pids-limit=64"))
    assert.ok(args.some((a) => a.includes("noexec,nosuid")))
    assert.ok(args.some((a) => a.includes("readonly")))
  })

  it("rejects unauthorized HTTP requests and allows /health", async () => {
    const secret = crypto.randomBytes(24).toString("hex")
    const server = executor.createServer(secret)
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    const { port } = server.address()

    const request = (path, method, headers = {}, body = "") =>
      new Promise((resolve, reject) => {
        const req = http.request(
          { hostname: "127.0.0.1", port, path, method, headers },
          (res) => {
            let data = ""
            res.on("data", (c) => (data += c))
            res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }))
          },
        )
        req.on("error", reject)
        if (body) req.write(body)
        req.end()
      })

    try {
      const health = await request("/health", "GET")
      assert.equal(health.status, 200)
      assert.equal(health.body.status, "ok")

      const noAuth = await request("/execute", "POST", { "Content-Type": "application/json" }, JSON.stringify({ language: "python", code: "print(1)" }))
      assert.equal(noAuth.status, 401)

      const badAuth = await request("/execute", "POST", {
        "Content-Type": "application/json",
        Authorization: "Bearer wrong-token",
      }, JSON.stringify({ language: "python", code: "print(1)" }))
      assert.equal(badAuth.status, 401)

      const badLang = await request("/execute", "POST", {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      }, JSON.stringify({ language: "ruby", code: "puts 1" }))
      assert.equal(badLang.status, 400)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
