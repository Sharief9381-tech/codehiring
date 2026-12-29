# Code Execution Infrastructure Setup (Phase 37)

See also [`CODE-EXECUTION-SECURITY.md`](./CODE-EXECUTION-SECURITY.md).

## Isolation Architecture
- **Never runs inside the Next.js app server.** Runs in a dedicated container service (`code-executor/Dockerfile`).
- Enforces `--network=none`, `--pids-limit=64`, `--memory=128m --memory-swap=128m`, `--read-only`, clean environment (no host secrets), wall-clock timeouts, and `32 KB` output truncation.
- Protected on the web side by `EXECUTOR_SECRET`, `enforceResourceBudget()` (rate limit + daily quota + concurrency leases), `30s` Vercel timeout (`vercel.json`), and `DISABLE_CODE_EXECUTION` kill switch.

## External Deployment Steps
1. Build & deploy `./code-executor` on an isolated Docker-capable VM/host (Fly.io, Railway, AWS ECS, Hetzner).
2. Configure strong shared `EXECUTOR_SECRET` on both the executor host and Vercel.
3. Configure HTTPS `EXECUTOR_URL` in Vercel (never expose unauthenticated HTTP).
4. Validate on a disposable host using:
   ```bash
   RUN_SANDBOX_TESTS=1 node --test tests/code-executor-sandbox.live.test.mjs
   ```
