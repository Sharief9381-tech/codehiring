/**
 * Next.js Edge Middleware — route protection.
 *
 * Runs before every request that matches the config.matcher below.
 * Does a lightweight session-cookie check and redirects unauthenticated
 * or wrong-role requests before the page or API handler is ever invoked.
 *
 * We do NOT call the database here (Edge runtime has no native MongoDB driver).
 * Instead we just verify the cookie exists and check the role embedded in the
 * session stored in the signed cookie value via a simple prefix convention.
 * Full DB validation still happens inside each API route via getCurrentUser().
 */

import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Routes that require a logged-in session, keyed by path prefix → allowed role(s)
const PROTECTED: Array<{ prefix: string; roles: string[] }> = [
  { prefix: "/student",   roles: ["student"] },
  { prefix: "/college",   roles: ["college"] },
  { prefix: "/recruiter", roles: ["recruiter"] },
  { prefix: "/admin",     roles: ["admin"] },
]

// API routes that require authentication (admin subset)
const PROTECTED_API_PREFIXES = [
  "/api/admin/",
  "/api/student/",
  "/api/recruiter/",
  "/api/college/",
  "/api/drives/",
  "/api/notifications/",
  "/api/platforms/",
  "/api/analytics",
  "/api/stats",
]

// API routes that are explicitly public — never block these
const PUBLIC_API_PREFIXES = [
  "/api/auth/",
  "/api/public/",
  "/api/health",
  "/api/landing",
  "/api/cron/",
]

function getSessionRole(request: NextRequest): string | null {
  // Session token is httpOnly so we can't read it in Edge middleware.
  // We rely on a companion non-httpOnly cookie "session_role" that the
  // login/signup API sets alongside session_token.
  const role = request.cookies.get("session_role")?.value
  return role ?? null
}

function hasSession(request: NextRequest): boolean {
  return !!request.cookies.get("session_token")?.value
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // TEMPORARY: disable /login and /signup screens (keep /login?admin=1 or /login?redirect=/admin for admin sign-in)
  const isAdminLogin =
    request.nextUrl.searchParams.get("admin") === "1" ||
    (request.nextUrl.searchParams.get("redirect") ?? "").startsWith("/admin")
  if (
    (pathname === "/login" && !isAdminLogin) ||
    pathname === "/signup"
  ) {
    const url = request.nextUrl.clone()
    url.pathname = "/student/dashboard"
    url.search = ""
    return NextResponse.redirect(url)
  }

  // TEMPORARY: allow student, college, and recruiter routes without login (remove to re-enable login)
  const requestHeaders = new Headers(request.headers)
  if (pathname.startsWith("/college") || pathname.startsWith("/api/college/")) {
    requestHeaders.set("x-demo-role", "college")
    return NextResponse.next({ request: { headers: requestHeaders } })
  }
  if (pathname.startsWith("/recruiter") || pathname.startsWith("/api/recruiter/")) {
    requestHeaders.set("x-demo-role", "recruiter")
    return NextResponse.next({ request: { headers: requestHeaders } })
  }
  if (
    pathname.startsWith("/student") ||
    pathname.startsWith("/api/student/") ||
    pathname.startsWith("/api/platforms/") ||
    pathname.startsWith("/api/analytics") ||
    pathname.startsWith("/api/stats")
  ) {
    requestHeaders.set("x-demo-role", "student")
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  // Strip any client-supplied x-demo-role header on non-bypassed routes (incl. /admin, /api/admin/*)
  requestHeaders.delete("x-demo-role")

  // ── Page route protection ──────────────────────────────────────────────────
  for (const { prefix, roles } of PROTECTED) {
    if (pathname.startsWith(prefix)) {
      if (!hasSession(request)) {
        const url = request.nextUrl.clone()
        url.pathname = "/login"
        url.searchParams.set("redirect", pathname)
        return NextResponse.redirect(url)
      }
      const role = getSessionRole(request)
      if (role && !roles.includes(role)) {
        // Logged in as wrong role — redirect to their own dashboard
        const url = request.nextUrl.clone()
        url.pathname = `/${role}/dashboard`
        url.searchParams.delete("redirect")
        return NextResponse.redirect(url)
      }
      return NextResponse.next({ request: { headers: requestHeaders } })
    }
  }

  // ── API route protection ───────────────────────────────────────────────────
  if (pathname.startsWith("/api/")) {
    // Always allow public API routes
    if (PUBLIC_API_PREFIXES.some(p => pathname.startsWith(p))) {
      return NextResponse.next({ request: { headers: requestHeaders } })
    }
    // Require session for protected API routes
    if (PROTECTED_API_PREFIXES.some(p => pathname.startsWith(p))) {
      if (!hasSession(request)) {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
      }
    }
  }

  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     * - _next/static (static files)
     * - _next/image (image optimisation)
     * - favicon.ico
     * - Public assets in /public
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)",
  ],
}
