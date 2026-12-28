/**
 * Automated API Security Policy & Runtime Coverage Verifier.
 * Directly scans app/api/**\/route.ts and compares against backend/lib/api-security-registry.json.
 * Prints separate measured counts for:
 *   - Discovered methods
 *   - Registered methods
 *   - Runtime auth-enforced methods
 *   - Runtime resource-budget-enforced methods
 *   - Methods directly referenced in automated tests
 *   - Explicit exceptions with justification
 *
 * Exits non-zero if any exported HTTP method is missing from the registry,
 * if stale registry entries remain, or if any non-public method lacks runtime auth.
 */
import fs from "node:fs"
import path from "node:path"

const ROOT = process.cwd()
const API_DIR = path.join(ROOT, "app", "api")
const REGISTRY_PATH = path.join(ROOT, "backend", "lib", "api-security-registry.json")
const TESTS_DIR = path.join(ROOT, "tests")

const HTTP_RE = /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=/g
const AUTH_RE = /require(?:Auth|Role|Admin|CronSecret|VerifiedOrganization|CollegeMembership|CompanyMembership|ResourceAccess)\(|getCurrentUser(?:WithReason)?\(|CRON_SECRET|EXECUTOR_SECRET/
const ORG_RE = /requireVerifiedOrganization|requireCollegeMembership|requireCompanyMembership|canCollegeAccessStudent|isDriveOwnerOrAdmin|isJobOwnerOrAdmin|isShortlistOwnerOrAdmin|student_college_memberships|recruiter_memberships|college_staff_memberships/
const RL_RE = /rateLimit|enforceResourceBudget/
const BUDGET_RE = /enforceResourceBudget\(/
const IDEM_RE = /withIdempotency|idempotency/i
const AUDIT_RE = /logAccessEvent\(|logAuthEvent\(|writeAuditLog\(/
const FLAG_RE = /requireFeatureEnabled\(/

const EXPLICIT_PUBLIC_EXCEPTIONS = {
  "/api/health": "Readiness probe — returns non-PII service status only",
  "/api/stats": "Aggregate platform counters — zero PII",
  "/api/landing": "Public marketing landing metadata — zero PII",
  "/api/feedback": "GET requires auth; POST accepts product feedback",
  "/api/auth/login": "Unauthenticated login entry point (rate-limited + progressive throttling)",
  "/api/auth/logout": "Clears session cookies cleanly",
  "/api/auth/signup": "Account registration (OTP-verified + rate-limited + kill switch)",
  "/api/auth/send-otp": "Email OTP dispatch (rate-limited + cooldown)",
  "/api/auth/verify-otp": "Email OTP verification (atomic 5-attempt cap)",
  "/api/auth/forgot-password": "Anti-enumeration password reset request (rate-limited)",
  "/api/auth/reset-password": "Single-use hashed password reset token verification",
  "/api/auth/send-verification": "Verification link dispatch (rate-limited)",
  "/api/auth/verify-email": "Single-use hashed email verification token",
  "/api/public/blog": "Published educational blog articles",
  "/api/public/careers": "Public careers listings",
  "/api/public/colleges": "Public verified college directory",
  "/api/public/colleges/search": "Public verified college search",
  "/api/public/drives": "Public open campus drive listings (non-PII)",
  "/api/public/profile/[username]": "Opt-in public student profile (privacy-by-default === true)",
  "/api/public/recruiters": "Public verified recruiter directory",
  "/api/public/stats": "Aggregate public counters — zero PII",
  "/api/public/students": "Opt-in public student directory (privacy-by-default === true)",
  "/api/public/top-colleges": "Public aggregate college summary",
}

function walkRoutes(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkRoutes(full))
    else if (entry.name === "route.ts") out.push(full)
  }
  return out.sort()
}

function readAllTestText(dir) {
  let text = ""
  if (!fs.existsSync(dir)) return text
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) text += readAllTestText(full)
    else if (entry.name.endsWith(".mjs") || entry.name.endsWith(".ts")) {
      text += fs.readFileSync(full, "utf8") + "\n"
    }
  }
  return text
}

const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"))
const regMap = new Map()
for (const e of registry.endpoints) {
  regMap.set(`${e.method} ${e.path}`, e)
}

const routeFiles = walkRoutes(API_DIR)
const testText = readAllTestText(TESTS_DIR)

let discoveredMethods = 0
let registeredMethods = 0
let runtimeAuthMethods = 0
let runtimeOrgMethods = 0
let runtimeRateLimitMethods = 0
let runtimeBudgetMethods = 0
let runtimeIdemMethods = 0
let runtimeAuditMethods = 0
let runtimeFlagMethods = 0
let testReferencedMethods = 0
let testReferencedFiles = 0

const missingInRegistry = []
const missingRuntimeAuth = []
const seenKeys = new Set()
const byClass = {}

for (const file of routeFiles) {
  const rel = path.relative(API_DIR, file).replace(/\\/g, "/")
  const apiPath = "/api/" + rel.slice(0, -"/route.ts".length)
  const src = fs.readFileSync(file, "utf8")
  const methods = [...new Set([...src.matchAll(HTTP_RE)].map((m) => m[1] || m[2]))]

  const hasAuth = AUTH_RE.test(src)
  const hasOrg = ORG_RE.test(src)
  const hasRl = RL_RE.test(src)
  const hasBudget = BUDGET_RE.test(src)
  const hasIdem = IDEM_RE.test(src)
  const hasAudit = AUDIT_RE.test(src)
  const hasFlag = FLAG_RE.test(src)
  const inTests = testText.includes(apiPath)
  if (inTests) testReferencedFiles++

  for (const method of methods) {
    discoveredMethods++
    const key = `${method} ${apiPath}`
    seenKeys.add(key)
    const entry = regMap.get(key)
    if (!entry) {
      missingInRegistry.push(key)
      continue
    }
    registeredMethods++
    const cls = entry.classification || "unknown"
    byClass[cls] = (byClass[cls] || 0) + 1

    if (hasAuth) runtimeAuthMethods++
    else if (cls !== "public" && !(apiPath in EXPLICIT_PUBLIC_EXCEPTIONS)) {
      missingRuntimeAuth.push(`${key} (${cls})`)
    }
    if (hasOrg) runtimeOrgMethods++
    if (hasRl) runtimeRateLimitMethods++
    if (hasBudget) runtimeBudgetMethods++
    if (hasIdem) runtimeIdemMethods++
    if (hasAudit) runtimeAuditMethods++
    if (hasFlag) runtimeFlagMethods++
    if (inTests) testReferencedMethods++
  }
}

const staleInRegistry = [...regMap.keys()].filter((k) => !seenKeys.has(k))

const report = {
  generatedAt: new Date().toISOString(),
  routeFiles: routeFiles.length,
  discoveredMethods,
  registeredMethods,
  missingInRegistry,
  staleInRegistry,
  missingRuntimeAuth,
  runtimeCoverageByMethod: {
    authEnforced: runtimeAuthMethods,
    orgOrMembershipChecked: runtimeOrgMethods,
    rateLimited: runtimeRateLimitMethods,
    resourceBudgeted: runtimeBudgetMethods,
    idempotencyProtected: runtimeIdemMethods,
    auditLogged: runtimeAuditMethods,
    featureFlagGuarded: runtimeFlagMethods,
  },
  testCoverage: {
    filesDirectlyReferenced: testReferencedFiles,
    totalRouteFiles: routeFiles.length,
    methodsDirectlyReferenced: testReferencedMethods,
    totalMethods: discoveredMethods,
  },
  classificationBreakdown: byClass,
  explicitPublicExceptions: Object.keys(EXPLICIT_PUBLIC_EXCEPTIONS).length,
}

console.log(JSON.stringify(report, null, 2))

if (missingInRegistry.length > 0 || staleInRegistry.length > 0 || missingRuntimeAuth.length > 0) {
  process.exit(1)
}
