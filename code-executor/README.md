# CodeHiring Isolated Code Executor

Runs untrusted student code submissions inside ephemeral Docker containers with strict isolation.

## Isolation Controls
- `--network=none` — zero outbound or inbound network access
- `--user=65534:65534` — runs as non-root `nobody`
- `--read-only` — immutable container root filesystem + read-only code bind mount
- `--tmpfs /tmp` — bounded scratch space (`noexec,nosuid` for interpreted languages)
- `--cap-drop=ALL` & `--security-opt=no-new-privileges`
- `--cpus=0.5`, `--memory=128m`, `--memory-swap=128m`, `--pids-limit=64`
- `--ulimit nofile=64:64` & `--ulimit fsize=1048576:1048576`
- Hard wall-clock timeout (250 ms – 10 s) with `docker kill` cleanup

## Configuration
- `EXECUTOR_SECRET` (**required**, minimum 16 characters) — Bearer token matched in constant time. The server refuses to start without it.
- `PORT` (optional, default `4000`)

## Pre-pull runtime images
```bash
docker pull python:3.12-alpine node:22-alpine gcc:14 eclipse-temurin:21-jdk-alpine golang:1.23-alpine
```

## Run
```bash
docker build -t codehiring-executor .
docker run -d --name codehiring-executor \
  -p 4000:4000 \
  -e EXECUTOR_SECRET="$(openssl rand -hex 32)" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  codehiring-executor
```
