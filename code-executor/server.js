/**
 * Isolated Code Execution Service
 *
 * Security controls:
 *  - Fails closed at startup if EXECUTOR_SECRET is missing or shorter than 16 chars
 *  - Constant-time Bearer token authentication (crypto.timingSafeEqual)
 *  - Per-submission isolated Docker container:
 *      no network, non-root UID 65534, read-only rootfs, tmpfs /tmp (noexec,nosuid),
 *      all Linux capabilities dropped, no-new-privileges, CPU/memory/PID/time limits
 *  - Request body & stdin size caps and strict language allowlist
 *  - Automatic container cleanup on timeout or completion
 */
"use strict"

const crypto = require("crypto")
const fs = require("fs")
const http = require("http")
const os = require("os")
const path = require("path")
const { spawn } = require("child_process")

const PORT = Number(process.env.PORT || 4000)
const MAX_BODY_BYTES = 64 * 1024
const MAX_CODE_BYTES = 32 * 1024
const MAX_STDIN_BYTES = 32 * 1024
const MAX_OUTPUT_BYTES = 32 * 1024
const MIN_TIMEOUT_MS = 250
const MAX_TIMEOUT_MS = 10_000
const DEFAULT_TIMEOUT_MS = 5_000

// Strict allowlist of pinned runtime images and commands (no shell interpolation)
const LANGUAGE_SPECS = {
  python: {
    filename: "main.py",
    image: process.env.IMAGE_PYTHON || "python:3.12-alpine",
    cmd: ["python3", "-I", "/workspace/main.py"],
  },
  javascript: {
    filename: "main.js",
    image: process.env.IMAGE_NODE || "node:22-alpine",
    cmd: ["node", "/workspace/main.js"],
  },
  typescript: {
    filename: "main.ts",
    image: process.env.IMAGE_NODE || "node:22-alpine",
    cmd: ["node", "--experimental-strip-types", "/workspace/main.ts"],
  },
  c: {
    filename: "main.c",
    image: process.env.IMAGE_GCC || "gcc:14",
    cmd: ["sh", "-c", "gcc -O2 /workspace/main.c -o /tmp/a.out && /tmp/a.out"],
  },
  "c++": {
    filename: "main.cpp",
    image: process.env.IMAGE_GCC || "gcc:14",
    cmd: ["sh", "-c", "g++ -std=c++17 -O2 /workspace/main.cpp -o /tmp/a.out && /tmp/a.out"],
  },
  java: {
    filename: "Main.java",
    image: process.env.IMAGE_JAVA || "eclipse-temurin:21-jdk-alpine",
    cmd: ["sh", "-c", "javac -d /tmp /workspace/Main.java && java -cp /tmp Main"],
  },
  go: {
    filename: "main.go",
    image: process.env.IMAGE_GO || "golang:1.23-alpine",
    cmd: ["sh", "-c", "go run /workspace/main.go"],
  },
}

function getRequiredSecret(env = process.env) {
  const secret = (env.EXECUTOR_SECRET || "").trim()
  if (secret.length < 16) {
    throw new Error("EXECUTOR_SECRET must be set and at least 16 characters long.")
  }
  return secret
}

function isSafeTokenEqual(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false
  if (!provided || !expected) return false
  const a = Buffer.from(provided, "utf8")
  const b = Buffer.from(expected, "utf8")
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function buildDockerArgs({ containerName, workDir, spec }) {
  return [
    "run",
    "--rm",
    "--interactive",
    "--name", containerName,
    // Network & privilege isolation
    "--network=none",
    "--user=65534:65534",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    // Resource limits (CPU, RAM, swap, PIDs)
    "--cpus=0.5",
    "--memory=128m",
    "--memory-swap=128m",
    "--pids-limit=64",
    "--ulimit", "nofile=64:64",
    "--ulimit", "fsize=1048576:1048576",
    // Writable scratch space (small, no setuid, no exec unless compiler needs /tmp)
    "--tmpfs", spec.cmd[0] === "sh" ? "/tmp:rw,nosuid,size=64m" : "/tmp:rw,noexec,nosuid,size=32m",
    "--mount", `type=bind,source=${workDir},target=/workspace,readonly`,
    "--workdir", "/workspace",
    "--env", "HOME=/tmp",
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

function executeInDocker({ spec, code, stdin, timeoutMs }) {
  return new Promise((resolve) => {
    const start = Date.now()
    const containerName = `ch-exec-${crypto.randomUUID()}`
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "ch-exec-"))
    const srcPath = path.join(workDir, spec.filename)
    fs.chmodSync(workDir, 0o755)
    fs.writeFileSync(srcPath, code, { encoding: "utf8", mode: 0o644 })

    const args = buildDockerArgs({ containerName, workDir, spec })
    const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] })

    let stdout = ""
    let stderr = ""
    let settled = false
    let tle = false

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
        output: stdout.slice(0, MAX_OUTPUT_BYTES),
        error: (errorMsg || stderr).slice(0, MAX_OUTPUT_BYTES),
        runtimeMs: Date.now() - start,
        tle,
      })
    }

    const timer = setTimeout(() => {
      tle = true
      const killer = spawn("docker", ["kill", containerName], { stdio: "ignore" })
      killer.on("close", () => finish("Time Limit Exceeded"))
      child.kill("SIGKILL")
    }, timeoutMs)

    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX_OUTPUT_BYTES) {
        stdout += chunk.toString("utf8")
      }
    })
    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_OUTPUT_BYTES) {
        stderr += chunk.toString("utf8")
      }
    })
    child.on("error", (err) => {
      finish(`Executor runtime error: ${err.message}`)
    })
    child.on("close", (codeExit) => {
      if (tle) return finish("Time Limit Exceeded")
      if (codeExit !== 0 && !stderr) {
        return finish(`Process exited with code ${codeExit}`)
      }
      finish("")
    })

    if (stdin) child.stdin.write(stdin)
    child.stdin.end()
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

function sendJson(res, status, payload) {
  const data = JSON.stringify(payload)
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data),
    "X-Content-Type-Options": "nosniff",
  })
  res.end(data)
}

function createServer(expectedSecret) {
  return http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      return sendJson(res, 200, { status: "ok" })
    }

    if (req.method === "POST" && req.url === "/execute") {
      const auth = req.headers.authorization || ""
      const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : ""
      if (!isSafeTokenEqual(token, expectedSecret)) {
        return sendJson(res, 401, { error: "Unauthorized" })
      }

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

      const result = await executeInDocker(validated)
      return sendJson(res, 200, result)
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
  getRequiredSecret,
  isSafeTokenEqual,
  buildDockerArgs,
  validateExecuteRequest,
  createServer,
}
