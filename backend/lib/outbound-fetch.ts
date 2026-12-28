/**
 * Server-only DNS-aware SSRF-safe outbound HTTP client & streamed byte-limit reader.
 * Zero client-side imports — uses Node `dns/promises` to validate resolved IPs.
 */
import dns from "dns/promises"

function isSafeOutboundUrl(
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
  if (isBlockedResolvedIp(host) || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "metadata.google.internal") {
    return false
  }
  if (options.allowedHosts && options.allowedHosts.length > 0) {
    const allow = options.allowedHosts.map((h) => h.toLowerCase())
    return allow.some((h) => host === h || host.endsWith(`.${h}`))
  }
  return true
}

/**
 * Validates an IPv4 or IPv6 literal against loopback, RFC1918 private,
 * link-local, cloud metadata, and reserved ranges.
 */
export function isBlockedResolvedIp(ip: string): boolean {
  const norm = String(ip ?? "").trim().toLowerCase()
  if (!norm) return true
  if (
    norm === "::1" ||
    norm === "::" ||
    norm.startsWith("fe80:") ||
    norm.startsWith("fc") ||
    norm.startsWith("fd") ||
    norm.startsWith("::ffff:127.") ||
    norm.startsWith("::ffff:10.") ||
    norm.startsWith("::ffff:192.168.") ||
    norm.startsWith("::ffff:169.254.")
  ) {
    return true
  }
  const m = norm.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) ||           // link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||  // RFC1918
      (a === 192 && b === 168) ||           // RFC1918
      a >= 224                              // multicast / reserved
    ) {
      return true
    }
  }
  return false
}

/**
 * Resolves a hostname and rejects if ANY returned A/AAAA record points to a private/reserved IP.
 */
export async function validateDnsResolution(hostname: string): Promise<void> {
  const clean = hostname.replace(/^\[|\]$/g, "")
  if (isBlockedResolvedIp(clean)) {
    throw new Error("SSRF_BLOCKED:ip_literal")
  }
  // Skip DNS lookup for already-validated public IP literals
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.includes(":")) return

  const records = await dns.lookup(clean, { all: true, verbatim: true })
  if (!records || records.length === 0) {
    throw new Error("SSRF_BLOCKED:dns_empty")
  }
  for (const r of records) {
    if (isBlockedResolvedIp(r.address)) {
      throw new Error("SSRF_BLOCKED:dns_private_ip")
    }
  }
}

/**
 * Reads an HTTP Response stream up to `maxBytes` strictly independent of Content-Length.
 * Immediately cancels the stream when exceeded to bound memory allocation.
 */
export async function readBoundedResponseText(
  response: Response,
  maxBytes = 2 * 1024 * 1024,
): Promise<string> {
  const cl = Number(response.headers.get("content-length") ?? "0")
  if (Number.isFinite(cl) && cl > maxBytes) {
    await response.body?.cancel().catch(() => {})
    throw new Error("RESPONSE_TOO_LARGE")
  }
  if (!response.body) {
    const text = await response.text()
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      throw new Error("RESPONSE_TOO_LARGE")
    }
    return text
  }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      throw new Error("RESPONSE_TOO_LARGE")
    }
    chunks.push(value)
  }
  const merged = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    merged.set(c, offset)
    offset += c.byteLength
  }
  return new TextDecoder("utf-8").decode(merged)
}

/**
 * Performs an SSRF-protected fetch verifying URL allowlist, DNS resolution, every redirect hop,
 * cross-host header stripping, timeout, and streamed response size limit.
 */
export async function fetchSafeExternalText(
  rawUrl: string,
  init: RequestInit = {},
  options: {
    allowedHosts?: string[]
    allowHttp?: boolean
    maxRedirects?: number
    timeoutMs?: number
    maxResponseBytes?: number
  } = {},
): Promise<{ status: number; text: string; headers: Headers }> {
  const maxRedirects = options.maxRedirects ?? 2
  const timeoutMs = options.timeoutMs ?? 10_000
  const maxBytes = options.maxResponseBytes ?? 2 * 1024 * 1024

  let currentUrl = rawUrl
  const currentHeaders = new Headers(init.headers)

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (!isSafeOutboundUrl(currentUrl, { allowedHosts: options.allowedHosts, allowHttp: options.allowHttp })) {
      throw new Error(`SSRF_BLOCKED:${hop === 0 ? "initial" : "redirect"}`)
    }
    await validateDnsResolution(new URL(currentUrl).hostname)

    const res = await fetch(currentUrl, {
      ...init,
      headers: currentHeaders,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location")
      await res.body?.cancel().catch(() => {})
      if (!loc || hop >= maxRedirects) {
        throw new Error("SSRF_BLOCKED:redirect_limit")
      }
      const nextUrl = new URL(loc, currentUrl).toString()
      if (new URL(currentUrl).host !== new URL(nextUrl).host) {
        currentHeaders.delete("authorization")
        currentHeaders.delete("cookie")
      }
      currentUrl = nextUrl
      continue
    }

    const text = await readBoundedResponseText(res, maxBytes)
    return { status: res.status, text, headers: res.headers }
  }
  throw new Error("SSRF_BLOCKED:redirect_limit")
}
