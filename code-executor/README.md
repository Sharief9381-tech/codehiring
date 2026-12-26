# CodeHiring Isolated Code Executor

Runs untrusted student code submissions inside ephemeral Docker containers with strict sandboxing.

## Isolation & Resource Limits
- `--network=none` — zero outbound or inbound network access
- `--ipc=none` — isolated IPC namespace
- `--user=65534:65534` — runs as non-root `nobody`
- `--read-only` — immutable root filesystem; submission mounted `readonly` at `/workspace`
- `--tmpfs /tmp` — bounded scratch folder (`noexec,nosuid,nodev` for interpreted languages)
- `--cap-drop=ALL` & `--security-opt=no-new-privileges`
- Clean minimal environment (`HOME` and `PATH` only — zero host secrets forwarded)
- `--cpus=0.5`, `--ulimit cpu=<timeoutSec>`, `--memory=128m`, `--memory-swap=128m`, `--pids-limit=64`
- `--ulimit nofile=64:64` & `--ulimit fsize=1048576:1048576`
- Output capped at 32 KB — container is killed immediately on overflow
- Global concurrency cap via `MAX_CONCURRENT_RUNS` (default `4`, returns HTTP `429`)
- Unconditional `docker rm -f <container>` and temp-dir cleanup after every run

## Supported Languages (10)
| Language | Image |
|---|---|
| `python` | `python:3.12-alpine` |
| `javascript` | `node:22-alpine` |
| `typescript` | `node:22-alpine` |
| `c` / `c++` | `gcc:14` |
| `java` | `eclipse-temurin:21-jdk-alpine` |
| `go` | `golang:1.23-alpine` |
| `csharp` | `mono:6.12` |
| `kotlin` | `zenika/kotlin:1.9` |
| `swift` | `swift:5.10-slim` |

## Required Environment Variables
- `EXECUTOR_SECRET` (**required**, minimum **32 characters**) — Bearer token matched in constant time. The server refuses to start without it.
- `PORT` (optional, default `4000`)
- `MAX_CONCURRENT_RUNS` (optional, default `4`, clamped to `1..16`)

## Hosting Note: Render without Docker-in-Docker
Standard Render Web Services run unprivileged containers **without access to the host Docker daemon and without Docker-in-Docker**. They **cannot** launch isolated per-submission containers (`docker run --network=none --cap-drop=ALL ...`). To get real OS-level isolation, host this service on a VM with Docker (or gVisor/Firecracker), Fly.io Machines, or a managed sandbox API (e.g., E2B, Modal, or Judge0 CE on a VPS).

## Running Live Sandbox Attack Tests
```bash
RUN_SANDBOX_TESTS=1 node --test tests/code-executor-sandbox.live.test.mjs
```
