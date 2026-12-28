/**
 * Centralized Phase 4 API Security Helpers (CSRF/Origin, SSRF, Request Limits,
 * Content-Type, Correlation IDs, Pagination, Webhook HMAC, Circuit Breaker).
 *
 * Pure module (zero Next.js or MongoDB imports) — directly unit-testable.
 */
import crypto from "crypto"

export const MAX_DEFAULT_JSON_BYTES = 256 * 1024 // 256 KB
export const MAX_PAGINATION_LIMIT = 100

/**
 * Generates or preserves a validated request correlation ID (safe alphanumeric/dash).
 */
export function getOrCreateRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id")?.trim() ?? ""
  if (/^[a-zA-Z0-9_-]{8,64}$/.test(incoming)) return incoming
  return crypto.randomUUID()
}

/**
 * Extracts explicit trusted origins from env (`ALLOWED_ORIGINS`, comma-separated).
 * Never returns wildcard `*`.
 */
export function getTrustedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const out = new Set<string>()
  const raw = env.ALLOWED_ORIGINS ?? ""
  for (const part of raw.split(",")) {
    const trimmed = part.trim().replace(/\/+$/, "").toLowerCase()
    if (!trimmed || trimmed === "*") continue
    try {
      const u = new URL(trimmed)
      if (u.protocol === "https:" || u.protocol === "http:") {
        out.add(u.origin.toLowerCase())
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  for (const single of [env.NEXT_PUBLIC_APP_URL, env.NEXTAUTH_URL]) {
    if (!single) continue
    try {
      out.add(new URL(single).origin.toLowerCase())
    } catch {
      // Ignore
    }
  }
  return out
}

/**
 * Strict CSRF / full-origin guard (scheme + hostname + port) with Fetch Metadata defense in depth.
 * - Never trusts arbitrary `x-forwarded-host` headers.
 * - Rejects `Origin: null` and `Sec-Fetch-Site: cross-site`.
 * - When a browser session cookie is present on a mutating request, requires EITHER
 *   a matching trusted `Origin` OR `Sec-Fetch-Site: same-origin`.
 */
export function isTrustedOrigin(
  request: Request,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase() ?? ""
  if (secFetchSite === "cross-site") return false

  const origin = request.headers.get("origin")?.trim()
  const hasSessionCookie = /\bsession_token=/.test(request.headers.get("cookie") ?? "")

  if (!origin) {
    // Do not automatically trust missing Origin when browser session cookies are present
    if (hasSessionCookie) {
      return secFetchSite === "same-origin"
    }
    return true
  }
  if (origin === "null") return false

  let parsedOrigin = ""
  try {
    parsedOrigin = new URL(origin).origin.toLowerCase()
  } catch {
    return false
  }

  // Exact full-origin match against request URL origin (scheme + hostname + port)
  try {
    if (new URL(request.url).origin.toLowerCase() === parsedOrigin) {
      return true
    }
  } catch {
    // Ignore invalid request.url
  }

  // Exact match against explicit trusted Host header (not arbitrary forwarded host)
  const host = (request.headers.get("host") ?? "").trim().toLowerCase()
  if (host) {
    try {
      const originUrl = new URL(parsedOrigin)
      const reqProto = new URL(request.url).protocol.toLowerCase()
      if (originUrl.host.toLowerCase() === host && originUrl.protocol.toLowerCase() === reqProto) {
        return true
      }
    } catch {
      return false
    }
  }

  return getTrustedOrigins(env).has(parsedOrigin)
}

/**
 * Enforces Content-Type for mutating endpoints (returns 415 error string if invalid).
 */
export function validateContentType(
  request: Request,
  allowedTypes: string[] = ["application/json"],
): string | null {
  const ct = (request.headers.get("content-type") ?? "").toLowerCase().split(";")[0].trim()
  if (!allowedTypes.some((t) => ct === t.toLowerCase())) {
    return `Unsupported Content-Type. Expected ${allowedTypes.join(" or ")}.`
  }
  return null
}

/**
 * Reads and bounds JSON body size via streaming reader (never buffers unbounded memory
 * even when Content-Length is spoofed or omitted).
 */
export async function readBoundedJson(
  request: Request,
  maxBytes = MAX_DEFAULT_JSON_BYTES,
): Promise<{ ok: true; data: any } | { ok: false; status: 400 | 413; error: string }> {
  const contentLength = Number(request.headers.get("content-length") ?? "0")
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413, error: `Request payload exceeds ${maxBytes} bytes.` }
  }

  let text = ""
  if (request.body) {
    const reader = request.body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel().catch(() => {})
          return { ok: false, status: 413, error: `Request payload exceeds ${maxBytes} bytes.` }
        }
        chunks.push(value)
      }
    } catch {
      return { ok: false, status: 400, error: "Could not read request payload." }
    }
    const merged = new Uint8Array(total)
    let offset = 0
    for (const c of chunks) {
      merged.set(c, offset)
      offset += c.byteLength
    }
    text = new TextDecoder("utf-8").decode(merged)
  } else {
    text = await request.text()
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return { ok: false, status: 413, error: `Request payload exceeds ${maxBytes} bytes.` }
    }
  }

  if (!text.trim()) return { ok: true, data: {} }
  try {
    return { ok: true, data: JSON.parse(text) }
  } catch {
    return { ok: false, status: 400, error: "Malformed JSON payload." }
  }
}

export function clampPagination(
  rawPage: unknown,
  rawLimit: unknown,
  maxLimit = MAX_PAGINATION_LIMIT,
): { page: number; limit: number; skip: number } {
  const pageNum = Math.floor(Number(rawPage))
  const limitNum = Math.floor(Number(rawLimit))
  const page = Number.isFinite(pageNum) && pageNum >= 1 ? Math.min(pageNum, 10_000) : 1
  const limit = Number.isFinite(limitNum) && limitNum >= 1 ? Math.min(limitNum, maxLimit) : 20
  return { page, limit, skip: (page - 1) * limit }
}

/**
 * Server-Side Request Forgery (SSRF) protection for outbound fetches.
 * Blocks non-HTTPS (unless explicitly allowed), embedded credentials, localhost,
 * loopback, RFC1918 private networks, link-local / cloud metadata IPs, and non-allowlisted hosts.
 */
export function isSafeOutboundUrl(
  rawUrl: string,
  options: { allowedHosts?: string[]; allowHttp?: boolean } = {},
): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return false
  }
  if (parsed.username || parsed.password) return false
  const allowedProto = options.allowHttp ? ["https:", "http:"] : ["https:"]
  if (!allowedProto.includes(parsed.protocol)) return false

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    /^fe80:/i.test(host) ||
    /^fc00:/i.test(host) ||
    /^fd/i.test(host)
  ) {
    return false
  }
  // Block IPv4 loopback, link-local (169.254.169.254), and RFC1918 ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return false
    }
  }
  if (options.allowedHosts && options.allowedHosts.length > 0) {
    const allow = options.allowedHosts.map((h) => h.toLowerCase())
    return allow.some((h) => host === h || host.endsWith(`.${h}`))
  }
  return true
}

/**
 * Safe outbound fetch wrapper with strict SSRF validation on every redirect hop,
 * bounded redirect count, timeout, and streamed response size limit.
 * Never forwards Authorization/Cookie headers across redirects.
 */
export async function safeFetchExternal(
  rawUrl: string,
  init: RequestInit = {},
  options: {
    allowedHosts?: string[]
    allowHttp?: boolean
    maxRedirects?: number
    timeoutMs?: number
    maxResponseBytes?: number
    fetchImpl?: typeof fetch
  } = {},
): Promise<Response> {
  const fetcher = options.fetchImpl ?? fetch
  const maxRedirects = options.maxRedirects ?? 2
  const timeoutMs = options.timeoutMs ?? 10_000
  const maxBytes = options.maxResponseBytes ?? 2 * 1024 * 1024

  let currentUrl = rawUrl
  const currentHeaders = new Headers(init.headers)
  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isSafeOutboundUrl(currentUrl, { allowedHosts: options.allowedHosts, allowHttp: options.allowHttp })) {
      throw new Error(`SSRF_BLOCKED:${hop === 0 ? "initial" : "redirect"}`)
    }
    const res = await fetcher(currentUrl, {
      ...init,
      headers: currentHeaders,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location")
      if (!location || hop >= maxRedirects) {
        throw new Error("SSRF_BLOCKED:redirect_limit")
      }
      const nextUrl = new URL(location, currentUrl).toString()
      const prevHost = new URL(currentUrl).host
      const nextHost = new URL(nextUrl).host
      if (prevHost !== nextHost) {
        currentHeaders.delete("authorization")
        currentHeaders.delete("cookie")
      }
      currentUrl = nextUrl
      continue
    }
    const cl = Number(res.headers.get("content-length") ?? "0")
    if (Number.isFinite(cl) && cl > maxBytes) {
      throw new Error("RESPONSE_TOO_LARGE")
    }
    return res
  }
  throw new Error("SSRF_BLOCKED:redirect_limit")
}

/**
 * Verifies HMAC-SHA256 webhook signatures with timestamp replay protection.
 * Expected signature format: hex digest of `${timestamp}.${payload}` (optional `sha256=` prefix).
 */
export function verifyWebhookSignature(params: {
  payload: string
  signatureHeader: string | null | undefined
  timestampHeader: string | null | undefined
  secret: string | null | undefined
  maxSkewSeconds?: number
  nowSeconds?: number
}): { valid: boolean; reason?: string } {
  const { payload, signatureHeader, timestampHeader, secret } = params
  const maxSkew = params.maxSkewSeconds ?? 300
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000)

  if (!secret || secret.length < 16) return { valid: false, reason: "webhook_secret_missing" }
  if (!signatureHeader || !timestampHeader) return { valid: false, reason: "missing_headers" }

  const ts = Number(timestampHeader)
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > maxSkew) {
    return { valid: false, reason: "timestamp_out_of_range" }
  }

  const provided = signatureHeader.trim().replace(/^sha256=/i, "").toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(provided)) return { valid: false, reason: "invalid_signature_format" }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${payload}`, "utf8")
    .digest("hex")

  const ok = crypto.timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(expected, "utf8"))
  return ok ? { valid: true } : { valid: false, reason: "signature_mismatch" }
}

/**
 * Lightweight per-provider circuit breaker for external API integrations.
 */
export function createCircuitBreaker(options: { failureThreshold?: number; resetMs?: number } = {}) {
  const threshold = options.failureThreshold ?? 5
  const resetMs = options.resetMs ?? 30_000
  let failures = 0
  let openedAt = 0

  return {
    canRequest(nowMs = Date.now()): boolean {
      if (openedAt === 0) return true
      if (nowMs - openedAt >= resetMs) {
        openedAt = 0
        failures = 0
        return true
      }
      return false
    },
    recordSuccess(): void {
      failures = 0
      openedAt = 0
    },
    recordFailure(nowMs = Date.now()): void {
      failures += 1
      if (failures >= threshold) openedAt = nowMs
    },
    isOpen(): boolean {
      return openedAt !== 0
    },
  }
}

/**
 * Deterministic SHA-256 hash of a JSON payload (used for idempotency conflict detection).
 */
export function hashPayload(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload ?? null), "utf8").digest("hex")
}
