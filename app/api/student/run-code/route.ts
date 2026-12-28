/**
 * POST /api/student/run-code
 * Executes student code via the isolated CodeHiring code-executor service.
 *
 * Environment variables:
 *   EXECUTOR_URL     — Base URL of the isolated code-executor service (required)
 *   EXECUTOR_SECRET  — Shared Bearer token, minimum 32 chars (required, no default)
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { requireSecret } from "@/backend/lib/env"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds } from "@/backend/lib/rate-limit-policy"
import {
  acquireConcurrencyLeases,
  releaseConcurrencyLeases,
  consumeDailyQuota,
  getDailyQuotaLimit,
} from "@/backend/lib/distributed-lease"

const MAX_CODE_BYTES = 32 * 1024
const MAX_STDIN_BYTES = 32 * 1024
const MAX_CONCURRENT_PER_USER = 2
const MAX_CONCURRENT_GLOBAL = 40

// ── Language allowlist & time limits (ms) ─────────────────────────────────────
const LANG_TIMEOUT: Record<string, number> = {
  Python:     5000,
  JavaScript: 3000,
  TypeScript: 4000,
  Java:       6000,
  "C++":      3000,
  C:          3000,
  "C#":       5000,
  Go:         3000,
  Kotlin:     6000,
  Swift:      6000,
}

const LANG_KEY: Record<string, string> = {
  Python: "python",
  JavaScript: "javascript",
  TypeScript: "typescript",
  Java: "java",
  "C++": "c++",
  C: "c",
  "C#": "csharp",
  Go: "go",
  Kotlin: "kotlin",
  Swift: "swift",
}

// ── Call the isolated code executor ───────────────────────────────────────────
async function executeCode(
  code: string,
  language: string,
  stdin: string,
  timeoutMs: number,
) {
  const executorUrl = process.env.EXECUTOR_URL?.trim().replace(/\/+$/, "")
  if (!executorUrl) {
    throw new Error("EXECUTOR_UNCONFIGURED")
  }

  // Strictly requires >= 32-char EXECUTOR_SECRET with zero default fallback
  const secret = requireSecret("EXECUTOR_SECRET", 32)
  const langKey = LANG_KEY[language]
  if (!langKey) {
    throw new Error("UNSUPPORTED_LANGUAGE")
  }

  const res = await fetch(`${executorUrl}/execute`, {
    method: "POST",
    headers: {
      "Content-Type":  "application/json",
      "Authorization": `Bearer ${secret}`,
    },
    body: JSON.stringify({ code, language: langKey, stdin, timeoutMs }),
    signal: AbortSignal.timeout(timeoutMs + 10_000),
  })

  if (res.status === 429) {
    throw new Error("EXECUTOR_BUSY")
  }
  if (!res.ok) {
    throw new Error(`EXECUTOR_HTTP_${res.status}`)
  }

  const data = await res.json()
  return {
    output:    String(data.output ?? ""),
    error:     String(data.error ?? ""),
    runtimeMs: Number(data.runtimeMs ?? 0),
    tle:       Boolean(data.tle),
  }
}

// ── Extract Python method name from student's Solution class ──────────────────
function extractPythonMethodName(code: string): string | null {
  const match = code.match(/class\s+Solution[\s\S]*?def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(self/)
  return match?.[1] ?? null
}

function patchTestScript(script: string, method: string): string {
  return script.replace(/\bsol\s*\.\s*[a-zA-Z_][a-zA-Z0-9_]*\s*\(/g, `sol.${method}(`)
}

// ── Build test cases from problem data ────────────────────────────────────────
function buildTestCases(
  problem: any,
  count: number,
  language: string,
  studentCode?: string,
): Array<{ input: string; expected: string; isPublic: boolean; isScript?: boolean }> {
  if (problem.stdin1 !== undefined) {
    const cases = [
      { input: String(problem.stdin1 ?? ""), expected: String(problem.expected1 ?? ""), isPublic: problem.public1 !== false },
      { input: String(problem.stdin2 ?? ""), expected: String(problem.expected2 ?? ""), isPublic: problem.public2 !== false },
      { input: String(problem.stdin3 ?? ""), expected: String(problem.expected3 ?? ""), isPublic: problem.public3 === true },
      { input: String(problem.stdin4 ?? ""), expected: String(problem.expected4 ?? ""), isPublic: problem.public4 === true },
      { input: String(problem.stdin5 ?? ""), expected: String(problem.expected5 ?? ""), isPublic: problem.public5 === true },
    ].filter((c) => c.input.trim() !== "")

    return cases.slice(0, count).map((c) => ({
      input: c.input.slice(0, MAX_STDIN_BYTES),
      expected: c.expected,
      isPublic: c.isPublic,
      isScript: false,
    }))
  }

  if (problem.pythonTest1 && language === "Python") {
    const actualMethod = studentCode ? extractPythonMethodName(studentCode) : null
    const tests = [
      { script: String(problem.pythonTest1), expected: String(problem.expectedTest1 ?? ""), isPublic: true },
      { script: String(problem.pythonTest2 ?? ""), expected: String(problem.expectedTest2 ?? ""), isPublic: true },
      { script: String(problem.pythonTest3 ?? ""), expected: String(problem.expectedTest3 ?? ""), isPublic: true },
      { script: String(problem.pythonTest4 ?? ""), expected: String(problem.expectedTest4 ?? ""), isPublic: true },
    ].filter((t) => t.script.trim())
    return tests.slice(0, count).map((t) => {
      const raw = t.script.replace(/\\n/g, "\n").replace(/\\t/g, "\t")
      const script = actualMethod ? patchTestScript(raw, actualMethod) : raw
      return { input: script, expected: t.expected, isPublic: true, isScript: true }
    })
  }

  const pub = { input: String(problem.input ?? "").slice(0, MAX_STDIN_BYTES), expected: String(problem.output ?? ""), isPublic: true }
  return Array.from({ length: count }, () => ({ ...pub }))
}

function mapSafeExecutorError(err: unknown): string {
  const code = err instanceof Error ? err.message : ""
  if (code === "EXECUTOR_BUSY") return "Execution engine is busy. Please try again in a moment."
  if (code === "EXECUTOR_UNCONFIGURED") return "Code execution service is unavailable."
  if (code === "UNSUPPORTED_LANGUAGE") return "Unsupported programming language."
  if (code.startsWith("EXECUTOR_HTTP_")) return "Code execution service returned an error."
  return "Execution error"
}

// ── POST handler ──────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const flagRes = requireFeatureEnabled("code_execution")
  if (flagRes) return flagRes
  const { userId, response: authRes } = await requireRole(["student"])
  if (authRes) return authRes

  const execPolicy = getRateLimitPolicy("code_execution")
  const rl = await rateLimitDistributed(
    userId || getIP(req),
    "run-code",
    execPolicy.limit,
    execPolicy.windowMs,
    { failClosed: execPolicy.failClosed },
  )
  if (!rl.allowed) {
    return NextResponse.json(
      { error: rl.unavailable ? "Rate limit service temporarily unavailable." : "Too many code executions. Please slow down." },
      {
        status: rl.unavailable ? 503 : 429,
        headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
      },
    )
  }

  // Enforce daily code execution budget per user
  const dailyQuota = await consumeDailyQuota(userId, "code_exec", getDailyQuotaLimit("code_exec", 200))
  if (!dailyQuota.allowed) {
    return NextResponse.json(
      { error: dailyQuota.unavailable ? "Service temporarily unavailable." : "Daily code execution limit reached. Please try again tomorrow." },
      { status: dailyQuota.unavailable ? 503 : 429 },
    )
  }

  // Distributed expiring concurrency leases (user + global)
  const lease = await acquireConcurrencyLeases(
    [
      { name: `run-code:user:${userId}`, maxConcurrent: MAX_CONCURRENT_PER_USER },
      { name: "run-code:global", maxConcurrent: MAX_CONCURRENT_GLOBAL },
    ],
    60_000,
  )
  if (!lease.acquired) {
    return NextResponse.json(
      { error: lease.unavailable ? "Execution service temporarily unavailable." : "Too many simultaneous code runs. Wait for your current run to finish." },
      {
        status: lease.unavailable ? 503 : 429,
        headers: lease.unavailable ? undefined : { "Retry-After": "2" },
      },
    )
  }

  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
    }

    const code = typeof body.code === "string" ? body.code : ""
    const language = typeof body.language === "string" ? body.language.trim() : "Python"
    const mode = body.mode === "submit" ? "submit" : "run"
    const problem = body.problem

    if (!code.trim()) return NextResponse.json({ error: "No code provided" }, { status: 400 })
    if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) {
      return NextResponse.json({ error: `Code exceeds maximum size of ${MAX_CODE_BYTES} bytes` }, { status: 413 })
    }
    if (!LANG_KEY[language]) {
      return NextResponse.json({ error: "Unsupported programming language" }, { status: 400 })
    }
    if (!problem || typeof problem !== "object") {
      return NextResponse.json({ error: "No problem provided" }, { status: 400 })
    }

    const count = mode === "run" ? 2 : 5
    const testCases = buildTestCases(problem, count, language, code)
    const timeout = LANG_TIMEOUT[language] ?? 5000

    const results = []
    for (const tc of testCases) {
      let output = "", error = "", runtimeMs = 0, tle = false

      try {
        const codeToRun = tc.isScript ? `${code}\n\n# -- test harness --\n${tc.input}` : code
        if (Buffer.byteLength(codeToRun, "utf8") > MAX_CODE_BYTES) {
          error = "Code and test harness exceed maximum size"
        } else {
          const stdin = tc.isScript ? "" : tc.input
          ;({ output, error, runtimeMs, tle } = await executeCode(codeToRun, language, stdin, timeout))
        }
      } catch (e) {
        error = mapSafeExecutorError(e)
      }

      const cleanError = (err: string) => {
        if (!err) return err
        const lines = err.split("\n").map((l) => l.trim()).filter(Boolean)
        const errorLine = lines.findLast((l) =>
          /^(\w+Error|Exception|SyntaxError|ValueError|TypeError|NameError|IndexError|KeyError|AttributeError|RuntimeError|RecursionError|ZeroDivisionError|MemoryError|TimeoutError|OverflowError|AssertionError|NotImplementedError|OSError|ImportError)/.test(l),
        )
        if (errorLine) return errorLine
        return lines[lines.length - 1] ?? err
      }

      const raw = output.trim()
      const hasTraceback = raw.startsWith("Traceback") || raw.startsWith("Error:") || /^\w+Error:/.test(raw)
      const actual = hasTraceback ? "" : raw
      const effectiveErr = cleanError(error || (hasTraceback ? raw : ""))
      const expected = tc.expected.trim()
      const hasExpected = expected !== ""
      const isErr = Boolean(effectiveErr) && !tle
      const normalize = (s: string) => s.replace(/\r\n/g, "\n").toLowerCase().replace(/\s+/g, " ").trim()

      const passed = tle || isErr
        ? false
        : hasExpected && tc.isPublic
          ? normalize(actual) === normalize(expected)
          : !tc.isPublic
            ? !isErr && actual.length > 0
            : !isErr

      results.push({
        input:          tc.isPublic ? tc.input : "(hidden)",
        expectedOutput: tc.isPublic ? (tc.expected || "") : "(hidden)",
        actualOutput:   tle ? "Time Limit Exceeded" : isErr ? "" : (tc.isPublic ? actual : "(hidden)"),
        passed,
        isPublic:       tc.isPublic,
        runtimeMs,
        tle,
        error:          effectiveErr || undefined,
      })
    }

    const passedCount = results.filter((r) => r.passed).length
    const total = results.length
    const allPassed = passedCount === total
    const maxRuntime = Math.max(0, ...results.map((r) => r.runtimeMs ?? 0))

    return NextResponse.json({
      success:      true,
      results,
      passed:       passedCount,
      total,
      allPassed,
      publicPassed: results[0]?.passed ?? false,
      mode,
      runtimeMs:    maxRuntime,
      timeLimit:    timeout,
      language,
      summary:      allPassed ? `${total}/${total} passed` : `${passedCount}/${total} passed`,
    })
  } catch (err) {
    console.error("[run-code]", err instanceof Error ? err.name : "UnknownError")
    return NextResponse.json({ error: "Failed to run code" }, { status: 500 })
  } finally {
    await releaseConcurrencyLeases(lease.leaseIds)
  }
}
