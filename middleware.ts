/**
 * Next.js Edge Middleware — strict route protection.
 *
 * Enforces genuine session cookies across /student, /college, /recruiter,
 * /admin, and all protected /api/* routes. No demo or x-demo-role bypass.
 * Full database session, role, organization, and suspension verification
 * still executes inside every API route and Server Component.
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
  "/api/notifications/",
  "/api/platforms/",
  "/api/ecosystem/",
  "/api/analytics",
  "/api/stats",
]

const PUBLIC_API_PREFIXES = [
  "/api/auth/",
  "/api/public/",
  "/api/health",
  "/api/landing",
  "/api/cron/",
]

function getSessionRole(request: NextRequest): string | null {
  return request.cookies.get("session_role")?.value ?? null
}

function hasSession(request: NextRequest): boolean {
  return Boolean(request.cookies.get("session_token")?.value)
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Always strip any client-supplied bypass headers
  const requestHeaders = new Headers(request.headers)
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
        const url = request.nextUrl.clone()
        url.pathname = ROLE_PORTAL_MAP[role] ?? "/login"
        url.searchParams.delete("redirect")
        return NextResponse.redirect(url)
      }
      return NextResponse.next({ request: { headers: requestHeaders } })
    }
  }

  // ── API route protection ───────────────────────────────────────────────────
  if (pathname.startsWith("/api/")) {
    if (PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p))) {
      return NextResponse.next({ request: { headers: requestHeaders } })
    }
    if (PROTECTED_API_PREFIXES.some((p) => pathname.startsWith(p))) {
      if (!hasSession(request)) {
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
      }
    }
  }

  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?)$).*)",
  ],
}
