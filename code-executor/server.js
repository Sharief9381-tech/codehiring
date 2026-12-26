/**
 * Isolated Code Execution Service
 *
 * Security controls:
 *  - Fails closed at startup if EXECUTOR_SECRET is missing or shorter than 32 chars
 *  - Constant-time Bearer token authentication (crypto.timingSafeEqual)
 *  - Per-submission isolated Docker container:
 *      --network=none, --ipc=none, --user=65534:65534 (non-root),
 *      --read-only rootfs, bounded --tmpfs /tmp, readonly code bind mount,
 *      --cap-drop=ALL, --security-opt=no-new-privileges, ZERO host env vars forwarded
 *  - Strict limits: CPU rate (--cpus=0.5), CPU seconds (--ulimit cpu=...),
 *      wall-clock timeout, memory + swap (--memory=128m --memory-swap=128m),
 *      process count (--pids-limit=64), open files (--ulimit nofile=64:64),
 *      file size (--ulimit fsize=1048576:1048576), and output size (32 KB, kill on overflow)
 *  - Global concurrency cap (MAX_CONCURRENT_RUNS) returning 429 when saturated
 *  - Unconditional container kill/rm and temp-directory deletion after every run
 */
"use strict"

const crypto = require("crypto")
const fs = require("fs")
const http = require("http")
const os = require("os")
const path = require("path")
const { spawn } = require("child_process")

const PORT = Number(process.env.PORT || 4000)
const MIN_SECRET_LENGTH = 32
const MAX_BODY_BYTES = 64 * 1024
const MAX_CODE_BYTES = 32 * 1024
const MAX_STDIN_BYTES = 32 * 1024
const MAX_OUTPUT_BYTES = 32 * 1024
const MIN_TIMEOUT_MS = 250
const MAX_TIMEOUT_MS = 10_000
const DEFAULT_TIMEOUT_MS = 5_000
const DEFAULT_MAX_CONCURRENT_RUNS = 4

// Strict allowlist of pinned runtime images and commands (zero shell interpolation of user input)
const LANGUAGE_SPECS = {
  python: {
    filename: "main.py",
    image: process.env.IMAGE_PYTHON || "python:3.12-alpine",
    cmd: ["python3", "-I", "/workspace/main.py"],
    needsExecTmp: false,
  },
  javascript: {
    filename: "main.js",
    image: process.env.IMAGE_NODE || "node:22-alpine",
    cmd: ["node", "/workspace/main.js"],
    needsExecTmp: false,
  },
  typescript: {
    filename: "main.ts",
    image: process.env.IMAGE_NODE || "node:22-alpine",
    cmd: ["node", "--experimental-strip-types", "/workspace/main.ts"],
    needsExecTmp: false,
  },
  c: {
    filename: "main.c",
    image: process.env.IMAGE_GCC || "gcc:14",
    cmd: ["sh", "-c", "gcc -O2 /workspace/main.c -o /tmp/a.out && /tmp/a.out"],
    needsExecTmp: true,
  },
  "c++": {
    filename: "main.cpp",
    image: process.env.IMAGE_GCC || "gcc:14",
    cmd: ["sh", "-c", "g++ -std=c++17 -O2 /workspace/main.cpp -o /tmp/a.out && /tmp/a.out"],
    needsExecTmp: true,
  },
  java: {
    filename: "Main.java",
    image: process.env.IMAGE_JAVA || "eclipse-temurin:21-jdk-alpine",
    cmd: ["sh", "-c", "javac -d /tmp /workspace/Main.java && java -cp /tmp Main"],
    needsExecTmp: true,
  },
  go: {
    filename: "main.go",
    image: process.env.IMAGE_GO || "golang:1.23-alpine",
    cmd: ["sh", "-c", "GOCACHE=/tmp/gocache GOPATH=/tmp/go go run /workspace/main.go"],
    needsExecTmp: true,
  },
  csharp: {
    filename: "Program.cs",
    image: process.env.IMAGE_CSHARP || "mono:6.12",
    cmd: ["sh", "-c", "mcs -out:/tmp/app.exe /workspace/Program.cs && mono /tmp/app.exe"],
    needsExecTmp: true,
  },
  kotlin: {
    filename: "Main.kt",
    image: process.env.IMAGE_KOTLIN || "zenika/kotlin:1.9",
    cmd: ["sh", "-c", "kotlinc /workspace/Main.kt -include-runtime -d /tmp/app.jar && java -jar /tmp/app.jar"],
    needsExecTmp: true,
  },
  swift: {
    filename: "main.swift",
    image: process.env.IMAGE_SWIFT || "swift:5.10-slim",
    cmd: ["sh", "-c", "swiftc /workspace/main.swift -o /tmp/app && /tmp/app"],
    needsExecTmp: true,
  },
}

function getRequiredSecret(env = process.env) {
  const secret = String(env.EXECUTOR_SECRET || "").trim()
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`EXECUTOR_SECRET must be set and at least ${MIN_SECRET_LENGTH} characters long.`)
  }
  return secret
}

function getMaxConcurrentRuns(env = process.env) {
  const raw = Number(env.MAX_CONCURRENT_RUNS ?? DEFAULT_MAX_CONCURRENT_RUNS)
  if (!Number.isFinite(raw)) return DEFAULT_MAX_CONCURRENT_RUNS
  return Math.max(1, Math.min(16, Math.round(raw)))
}

function createConcurrencyLimiter(maxConcurrent) {
  let active = 0
  return {
    tryAcquire() {
      if (active >= maxConcurrent) return false
      active++
      return true
    },
    release() {
      if (active > 0) active--
    },
    getActive() {
      return active
    },
    getMax() {
      return maxConcurrent
    },
  }
}

function isSafeTokenEqual(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false
  if (!provided || !expected) return false
  const a = Buffer.from(provided, "utf8")
  const b = Buffer.from(expected, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function appendWithCap(current, chunkStr, maxBytes) {
  const remaining = maxBytes - Buffer.byteLength(current, "utf8")
  if (remaining <= 0) {
    return { text: current, overflowed: true }
  }
  if (Buffer.byteLength(chunkStr, "utf8") <= remaining) {
    return { text: current + chunkStr, overflowed: false }
  }
  const clipped = Buffer.from(chunkStr, "utf8").subarray(0, remaining).toString("utf8")
  return { text: current + clipped, overflowed: true }
}

function buildDockerArgs({ containerName, workDir, spec, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const cpuLimitSec = Math.max(1, Math.ceil(timeoutMs / 1000))
  const tmpfsOpts = spec.needsExecTmp
    ? "/tmp:rw,nosuid,nodev,size=64m"
    : "/tmp:rw,noexec,nosuid,nodev,size=32m"

  return [
    "run",
    "--rm",
    "--interactive",
    "--name", containerName,
    // Complete isolation: no network, no IPC sharing, non-root, read-only rootfs, no caps
    "--network=none",
    "--ipc=none",
    "--user=65534:65534",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    // Resource limits: CPU rate, CPU seconds, memory + swap, PIDs, open files, file size
    "--cpus=0.5",
    "--memory=128m",
    "--memory-swap=128m",
    "--pids-limit=64",
    "--ulimit", `cpu=${cpuLimitSec}:${cpuLimitSec}`,
    "--ulimit", "nofile=64:64",
    "--ulimit", "fsize=1048576:1048576",
    // Writable temporary folder only; submission source mounted read-only
    "--tmpfs", tmpfsOpts,
    "--mount", `type=bind,source=${workDir},target=/workspace,readonly`,
    "--workdir", "/workspace",
    // Clean minimal environment — zero host secrets forwarded
    "--env", "HOME=/tmp",
    "--env", "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    spec.image,
    ...spec.cmd,
  ]
}

function validateExecuteRequest(body) {
  if (!body || typeof body !== "object") {
    return { error: "Invalid JSON body" }
  }
  const language = String(body.language || "").toLowerCase().trim()
  const spec = LANGUAGE_SPECS[language]
  if (!spec) {
    return { error: `Unsupported language: ${language || "(empty)"}` }
  }
  const code = typeof body.code === "string" ? body.code : ""
  if (!code.trim()) {
    return { error: "Code is required" }
  }
  if (Buffer.byteLength(code, "utf8") > MAX_CODE_BYTES) {
    return { error: `Code exceeds max size of ${MAX_CODE_BYTES} bytes` }
  }
  const stdin = typeof body.stdin === "string" ? body.stdin : ""
  if (Buffer.byteLength(stdin, "utf8") > MAX_STDIN_BYTES) {
    return { error: `stdin exceeds max size of ${MAX_STDIN_BYTES} bytes` }
  }
  const rawTimeout = Number(body.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const timeoutMs = Number.isFinite(rawTimeout)
    ? Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.round(rawTimeout)))
    : DEFAULT_TIMEOUT_MS

  return { language, spec, code, stdin, timeoutMs }
}

function killContainer(containerName) {
  try {
    const killer = spawn("docker", ["rm", "-f", containerName], { stdio: "ignore" })
    killer.on("error", () => {})
  } catch {}
}

function executeInDocker({ spec, code, stdin, timeoutMs }) {
  return new Promise((resolve) => {
    const start = Date.now()
    const containerName = `ch-exec-${crypto.randomUUID()}`
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "ch-exec-"))
    const srcPath = path.join(workDir, spec.filename)
    fs.chmodSync(workDir, 0o755)
    fs.writeFileSync(srcPath, code, { encoding: "utf8", mode: 0o644 })

    const args = buildDockerArgs({ containerName, workDir, spec, timeoutMs })
    const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] })

    let stdout = ""
    let stderr = ""
    let settled = false
    let tle = false
    let outputExceeded = false

    const cleanup = () => {
      try {
        fs.rmSync(workDir, { recursive: true, force: true })
      } catch {}
    }

    const finish = (errorMsg) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      cleanup()
      resolve({
        output: stdout,
        error: errorMsg || stderr,
        runtimeMs: Date.now() - start,
        tle,
        outputTruncated: outputExceeded,
      })
    }

    const terminate = (reason, isTle = false) => {
      if (settled) return
      if (isTle) tle = true
      killContainer(containerName)
      try {
        child.kill("SIGKILL")
      } catch {}
      finish(reason)
    }

    const timer = setTimeout(() => {
      terminate("Time Limit Exceeded", true)
    }, timeoutMs)

    child.stdout.on("data", (chunk) => {
      const res = appendWithCap(stdout, chunk.toString("utf8"), MAX_OUTPUT_BYTES)
      stdout = res.text
      if (res.overflowed && !outputExceeded) {
        outputExceeded = true
        terminate("Output Limit Exceeded")
      }
    })

    child.stderr.on("data", (chunk) => {
      const res = appendWithCap(stderr, chunk.toString("utf8"), MAX_OUTPUT_BYTES)
      stderr = res.text
      if (res.overflowed && !outputExceeded) {
        outputExceeded = true
        terminate("Output Limit Exceeded")
      }
    })

    child.on("error", () => {
      finish("Executor runtime unavailable")
    })

    child.on("close", (codeExit) => {
      if (settled) return
      if (tle) return finish("Time Limit Exceeded")
      if (outputExceeded) return finish("Output Limit Exceeded")
      if (codeExit === 137) {
        return finish("Execution killed (memory, CPU, or time limit exceeded)")
      }
      if (codeExit !== 0 && !stderr) {
        return finish(`Process exited with code ${codeExit}`)
      }
      finish("")
    })

    try {
      if (stdin) child.stdin.write(stdin)
      child.stdin.end()
    } catch {}
  })
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on("data", (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"))
      } catch {
        reject(new Error("INVALID_JSON"))
      }
    })
    req.on("error", reject)
  })
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const data = JSON.stringify(payload)
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data),
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders,
  })
  res.end(data)
}

function createServer(expectedSecret, options = {}) {
  const maxConcurrent = options.maxConcurrentRuns ?? getMaxConcurrentRuns()
  const limiter = createConcurrencyLimiter(maxConcurrent)
  const runner = options.runner || executeInDocker

  return http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      return sendJson(res, 200, {
        status: "ok",
        activeRuns: limiter.getActive(),
        maxConcurrentRuns: limiter.getMax(),
      })
    }

    if (req.method === "POST" && req.url === "/execute") {
      const auth = req.headers.authorization || ""
      const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : ""
      if (!isSafeTokenEqual(token, expectedSecret)) {
        return sendJson(res, 401, { error: "Unauthorized" })
      }

      if (!limiter.tryAcquire()) {
        return sendJson(
          res,
          429,
          { error: "Executor busy — max simultaneous runs reached. Try again shortly." },
          { "Retry-After": "2" },
        )
      }

      try {
        let body
        try {
          body = await readJsonBody(req)
        } catch (err) {
          if (err.message === "BODY_TOO_LARGE") {
            return sendJson(res, 413, { error: "Request body too large" })
          }
          return sendJson(res, 400, { error: "Invalid JSON body" })
        }

        const validated = validateExecuteRequest(body)
        if (validated.error) {
          return sendJson(res, 400, { error: validated.error })
        }

        const result = await runner(validated)
        return sendJson(res, 200, result)
      } finally {
        limiter.release()
      }
    }

    return sendJson(res, 404, { error: "Not found" })
  })
}

if (require.main === module) {
  const secret = getRequiredSecret()
  const server = createServer(secret)
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`CodeHiring isolated executor listening on :${PORT}`)
  })
}

module.exports = {
  LANGUAGE_SPECS,
  MIN_SECRET_LENGTH,
  MAX_CODE_BYTES,
  MAX_STDIN_BYTES,
  MAX_OUTPUT_BYTES,
  getRequiredSecret,
  getMaxConcurrentRuns,
  createConcurrencyLimiter,
  isSafeTokenEqual,
  appendWithCap,
  buildDockerArgs,
  validateExecuteRequest,
  createServer,
}
