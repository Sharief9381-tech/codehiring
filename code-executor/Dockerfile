# Minimal hardened Node.js orchestrator for isolated code execution.
# Each user submission runs inside a separate short-lived container with:
#   --network=none --read-only --cap-drop=ALL --security-opt=no-new-privileges
#   --user 65534:65534 --cpus=0.5 --memory=128m --memory-swap=128m --pids-limit=64
FROM node:22.14.0-alpine3.21

RUN addgroup -S runner -g 1001 && adduser -S runner -u 1001 -G runner

WORKDIR /app
COPY --chown=runner:runner server.js ./

ENV NODE_ENV=production \
    PORT=4000

EXPOSE 4000
USER runner

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1

CMD ["node", "server.js"]
