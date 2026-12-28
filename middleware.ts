/**
 * Next.js Edge Middleware — strict route protection, CSRF origin guard,
 * and request correlation IDs.
 *
 * Full database session, role, verified membership, organization status,
 * and suspension checks execute inside every API route and Server Component.
 */

import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

const ROLE_PORTAL_MAP: Record<string, string> = {
  student: "/student/dashboard",
  college: "/college/dashboard",
  college_admin: "/college/dashboard",
  placement_officer: "/college/dashboard",
  recruiter: "/recruiter/dashboard",
  company_admin: "/recruiter/dashboard",
  admin: "/admin",
  super_admin: "/admin",
}

const PROTECTED: Array<{ prefix: string; roles: string[] }> = [
  { prefix: "/student", roles: ["student"] },
  { prefix: "/college", roles: ["college", "college_admin", "placement_officer"] },
  { prefix: "/recruiter", roles: ["recruiter", "company_admin"] },
  { prefix: "/admin", roles: ["admin", "super_admin"] },
]

const PROTECTED_API_PREFIXES = [
  "/api/admin/",
  "/api/student/",
  "/api/recruiter/",
  "/api/college/",
  "/api/drives/",
  "/api/notifications",
  "/api/platforms/",
  "/api/ecosystem/",
]

const PUBLIC_API_PREFIXES = [
  "/api/auth/",
  "/api/public/",
  "/api/health",
  "/api/landing",
  "/api/stats",
  "/api/cron/",
]

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

function getSessionRole(request: NextRequest): string | null {
  return request.cookies.get("session_role")?.value ?? null
}

function hasSession(request: NextRequest): boolean {
  return Boolean(request.cookies.get("session_token")?.value)
}

function resolveRequestId(request: NextRequest): string {
  const incoming = request.headers.get("x-request-id")?.trim() ?? ""
  if (/^[a-zA-Z0-9_-]{8,64}$/.test(incoming)) return incoming
  return crypto.randomUUID()
}

function isSameOriginOrTrusted(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase() ?? ""
  if (secFetchSite === "cross-site") return false

  const origin = request.headers.get("origin")?.trim()
  if (!origin) {
    // Reject missing Origin when a browser session cookie is attached unless Fetch Metadata proves same-origin
    if (hasSession(request)) {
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

  // Exact full-origin match (scheme + hostname + port) against request URL
  try {
    if (request.nextUrl.origin.toLowerCase() === parsedOrigin) return true
  } catch {
    // Continue to explicit allowlist
  }

  const allowedEnv = (process.env.ALLOWED_ORIGINS ?? "").split(",")
  for (const raw of allowedEnv) {
    const trimmed = raw.trim().replace(/\/+$/, "").toLowerCase()
    if (trimmed && trimmed !== "*" && trimmed === parsedOrigin) return true
  }
  return false
}

function withRequestId(res: NextResponse, requestId: string): NextResponse {
  res.headers.set("x-request-id", requestId)
  return res
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const requestId = resolveRequestId(request)

  // Always strip any client-supplied bypass headers and attach correlation ID
  const requestHeaders = new Headers(request.headers)
  requestHeaders.delete("x-demo-role")
  requestHeaders.set("x-request-id", requestId)

  // ── Page route protection ──────────────────────────────────────────────────
  for (const { prefix, roles } of PROTECTED) {
    if (pathname.startsWith(prefix)) {
      if (!hasSession(request)) {
        const url = request.nextUrl.clone()
        url.pathname = "/login"
        url.searchParams.set("redirect", pathname)
        return withRequestId(NextResponse.redirect(url), requestId)
      }
      const role = getSessionRole(request)
      if (role && !roles.includes(role)) {
        const url = request.nextUrl.clone()
        url.pathname = ROLE_PORTAL_MAP[role] ?? "/login"
        url.searchParams.delete("redirect")
        return withRequestId(NextResponse.redirect(url), requestId)
      }
      return withRequestId(NextResponse.next({ request: { headers: requestHeaders } }), requestId)
    }
  }

  // ── API route protection & CSRF origin check ───────────────────────────────
  if (pathname.startsWith("/api/")) {
    if (MUTATING_METHODS.has(request.method) && !pathname.startsWith("/api/cron/")) {
      if (!isSameOriginOrTrusted(request)) {
        return withRequestId(
          NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 }),
          requestId,
        )
      }
    }

    if (PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p))) {
      return withRequestId(NextResponse.next({ request: { headers: requestHeaders } }), requestId)
    }
    if (PROTECTED_API_PREFIXES.some((p) => pathname.startsWith(p))) {
      if (!hasSession(request)) {
        return withRequestId(
          NextResponse.json({ error: "Not authenticated" }, { status: 401 }),
          requestId,
        )
      }
    }
  }

  return withRequestId(NextResponse.next({ request: { headers: requestHeaders } }), requestId)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)",
  ],
}
