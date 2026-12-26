import { describe, it } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const executor = require("../code-executor/server.js")
const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("code-executor security, limits, and isolation", () => {
  it("fails at startup when EXECUTOR_SECRET is missing or shorter than 32 chars", () => {
    assert.throws(() => executor.getRequiredSecret({}), /EXECUTOR_SECRET/)
    assert.throws(
      () => executor.getRequiredSecret({ EXECUTOR_SECRET: "x".repeat(31) }),
      /at least 32 characters/,
    )
    const strong = "a".repeat(32)
    assert.equal(executor.getRequiredSecret({ EXECUTOR_SECRET: strong }), strong)
  })

  it("compares bearer tokens safely including mismatched lengths", () => {
    assert.equal(executor.isSafeTokenEqual("abc123", "abc123"), true)
    assert.equal(executor.isSafeTokenEqual("abc123", "abc124"), false)
    assert.equal(executor.isSafeTokenEqual("short", "much-longer-token"), false)
    assert.equal(executor.isSafeTokenEqual("", "abc123"), false)
    assert.equal(executor.isSafeTokenEqual(null, "abc123"), false)
  })

  it("supports all 10 languages matching run-code and rejects unknown languages/oversized inputs", () => {
    for (const lang of ["python", "javascript", "typescript", "c", "c++", "java", "go", "csharp", "kotlin", "swift"]) {
      const ok = executor.validateExecuteRequest({ language: lang, code: "ok" })
      assert.equal(ok.error, undefined, `expected ${lang} to be supported`)
    }
    assert.ok(executor.validateExecuteRequest({ language: "bash", code: "ls" }).error)
    assert.ok(executor.validateExecuteRequest({ language: "python", code: "   " }).error)
    assert.ok(executor.validateExecuteRequest({ language: "python", code: "x".repeat(40_000) }).error)
    assert.ok(executor.validateExecuteRequest({ language: "python", code: "print(1)", stdin: "y".repeat(40_000) }).error)
    const clamped = executor.validateExecuteRequest({ language: "Python", code: "print(1)", timeoutMs: 999_999 })
    assert.equal(clamped.timeoutMs, 10_000)
  })

  it("builds Docker command with full isolation, CPU time, memory, PID, fsize, and clean env", () => {
    const args = executor.buildDockerArgs({
      containerName: "ch-exec-test",
      workDir: "/tmp/ch-exec-test",
      spec: executor.LANGUAGE_SPECS.python,
      timeoutMs: 3000,
    })
    assert.ok(args.includes("--rm"))
    assert.ok(args.includes("--network=none"))
    assert.ok(args.includes("--ipc=none"))
    assert.ok(args.includes("--user=65534:65534"))
    assert.ok(args.includes("--read-only"))
    assert.ok(args.includes("--cap-drop=ALL"))
    assert.ok(args.includes("--security-opt=no-new-privileges"))
    assert.ok(args.includes("--cpus=0.5"))
    assert.ok(args.includes("--memory=128m"))
    assert.ok(args.includes("--memory-swap=128m"))
    assert.ok(args.includes("--pids-limit=64"))
    assert.ok(args.includes("cpu=3:3"))
    assert.ok(args.includes("nofile=64:64"))
    assert.ok(args.includes("fsize=1048576:1048576"))
    assert.ok(args.some((a) => a.includes("noexec,nosuid,nodev")))
    assert.ok(args.some((a) => a.includes("readonly")))
    assert.equal(args.some((a) => a.includes("EXECUTOR_SECRET")), false)
  })

  it("caps output size and flags overflow", () => {
    const r1 = executor.appendWithCap("hello ", "world", 20)
    assert.equal(r1.overflowed, false)
    assert.equal(r1.text, "hello world")

    const r2 = executor.appendWithCap("a".repeat(10), "b".repeat(10), 12)
    assert.equal(r2.overflowed, true)
    assert.equal(Buffer.byteLength(r2.text, "utf8"), 12)
  })

  it("enforces simultaneous-run cap and returns 429 when saturated", async () => {
    const secret = crypto.randomBytes(24).toString("hex")
    let releaseFirst
    const firstGate = new Promise((resolve) => (releaseFirst = resolve))
    let calls = 0

    const server = executor.createServer(secret, {
      maxConcurrentRuns: 1,
      runner: async () => {
        calls++
        if (calls === 1) await firstGate
        return { output: "ok", error: "", runtimeMs: 5, tle: false, outputTruncated: false }
      },
    })

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
    const { port } = server.address()

    const send = (pathName, method, headers = {}, body = "") =>
      new Promise((resolve, reject) => {
        const req = http.request({ hostname: "127.0.0.1", port, path: pathName, method, headers }, (res) => {
          let data = ""
          res.on("data", (c) => (data += c))
          res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }))
        })
        req.on("error", reject)
        if (body) req.write(body)
        req.end()
      })

    try {
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${secret}` }
      const payload = JSON.stringify({ language: "python", code: "print(1)" })

      const health = await send("/health", "GET")
      assert.equal(health.status, 200)
      assert.equal(health.body.maxConcurrentRuns, 1)

      const noAuth = await send("/execute", "POST", { "Content-Type": "application/json" }, payload)
      assert.equal(noAuth.status, 401)

      const p1 = send("/execute", "POST", headers, payload)
      // Give p1 a tick to acquire the single slot
      await new Promise((r) => setTimeout(r, 20))
      const p2 = await send("/execute", "POST", headers, payload)
      assert.equal(p2.status, 429)

      releaseFirst()
      const r1 = await p1
      assert.equal(r1.status, 200)
      assert.equal(r1.body.output, "ok")

      // Slot released — subsequent run succeeds
      const r3 = await send("/execute", "POST", headers, payload)
      assert.equal(r3.status, 200)
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it("hardens /api/student/run-code with role check, 32-char secret, validation, rate limit, and concurrency cap", () => {
    const src = read("app/api/student/run-code/route.ts")
    assert.ok(src.includes('requireRole(["student"])'))
    assert.ok(src.includes('requireSecret("EXECUTOR_SECRET", 32)'))
    assert.ok(src.includes("rateLimitDistributed"))
    assert.ok(src.includes("MAX_CONCURRENT_PER_USER"))
    assert.ok(src.includes("MAX_CODE_BYTES"))
    assert.ok(src.includes("if (!LANG_KEY[language])"))
    assert.equal(src.includes("codehiring-executor-secret"), false)
    assert.equal(src.includes("console.log("), false)
  })
})
