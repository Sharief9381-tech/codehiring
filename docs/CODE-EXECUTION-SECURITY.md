# Code Execution Security

## Isolation Boundary
User-submitted programs are **never** executed inside the Next.js serverless process. `POST /api/student/run-code` delegates strictly over HTTP Bearer auth (`EXECUTOR_SECRET`, min 32 chars, no default) to the external isolated `code-executor/` service (`EXECUTOR_URL`).

## Application-Side Controls Implemented
- Authenticated `student` role required (`requireRole(["student"])`).
- Operational kill switch: `DISABLE_CODE_EXECUTION=true`.
- Fail-closed rate limit (`code_execution`: `10/min`), daily quota (`200/day`), and atomic distributed concurrency leases (`user: 2`, `global: 40`, `60s` TTL).
- Input bounds: `MAX_CODE_BYTES = 32 KB`, `MAX_STDIN_BYTES = 32 KB`, strict language allowlist (`Python`, `JavaScript`, `TypeScript`, `Java`, `C++`, `C`, `C#`, `Go`, `Kotlin`, `Swift`), per-language timeout (3–6s + 10s request timeout).
- Hidden test case inputs/expected/actual outputs are redacted from responses (`"(hidden)"`).
- Executor errors are sanitized before returning to clients.

## Executor Hosting Requirements (External Config)
Deploy `./code-executor` Dockerfile (validated in CI) on an isolated container host enforcing non-root UID, read-only root filesystem, `--network=none`, tmpfs size limits, CPU/memory/PID cgroups, HTTPS ingress, and zero access to `MONGODB_URI` or platform secrets.
