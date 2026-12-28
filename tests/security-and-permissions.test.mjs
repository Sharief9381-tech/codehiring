import { describe, it } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("security regression checks (auth, permissions, reset, jobs, secrets)", () => {
  it("contains zero hardcoded admin emails, passwords, or MongoDB URIs", () => {
    const forbidden = [
      "sharief9381@gmail.com",
      "codetrack_super_secret_key_2024_replace_in_production",
      "codehiring-executor-secret",
      "12341234",
    ]
    const filesToCheck = [
      ".env.example",
      "dbcheck.mjs",
      "backend/scripts/setup.js",
      "backend/lib/auth.ts",
      "backend/lib/auth-guards.ts",
      "backend/lib/env.ts",
      "backend/lib/serialize.ts",
      "app/admin/layout.tsx",
      "app/admin/page.tsx",
      "app/api/auth/login/route.ts",
      "app/api/auth/reset-password/route.ts",
      "app/api/student/run-code/route.ts",
      "app/api/admin/seed-pattern-embeddings/route.ts",
      "frontend/components/dashboard-redirect.tsx",
      "frontend/components/landing/header.tsx",
      "frontend/components/debug-info.tsx",
    ]
    for (const rel of filesToCheck) {
      const content = read(rel)
      for (const bad of forbidden) {
        assert.equal(content.includes(bad), false, `Found forbidden literal in ${rel}`)
      }
    }
    assert.equal(/mongodb\+srv:\/\/(?!<username>)/.test(read(".env.example")), false)
    assert.equal(/mongodb\+srv:\/\//.test(read("dbcheck.mjs")), false)
  })

  it("removes insecure fallback login/signup/user endpoints and library", () => {
    const removed = [
      "backend/lib/auth-fallback.ts",
      "app/api/auth/login-fallback/route.ts",
      "app/api/auth/signup-fallback/route.ts",
      "app/api/auth/user-fallback/route.ts",
    ]
    for (const rel of removed) {
      assert.equal(fs.existsSync(path.join(root, rel)), false, `${rel} should be deleted`)
    }
  })

  it("requires admin session on every /api/admin route", () => {
    const adminDir = path.join(root, "app/api/admin")
    const entries = fs.readdirSync(adminDir, { withFileTypes: true })
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const routePath = path.join(adminDir, entry.name, "route.ts")
      if (!fs.existsSync(routePath)) continue
      const src = fs.readFileSync(routePath, "utf8")
      const checksAdmin =
        src.includes("requireAdmin(") ||
        src.includes('role !== "admin"') ||
        src.includes('requireRole(["admin", "super_admin"])') ||
        src.includes('requireRole(["admin"])')
      assert.equal(checksAdmin, true, `/api/admin/${entry.name} missing admin check`)
      assert.equal(src.includes('searchParams.get("secret")'), false, `/api/admin/${entry.name} still accepts ?secret=`)
    }
  })

  it("uses bcrypt with legacy SHA-256 upgrade and sanitizes sensitive user fields", () => {
    const authSrc = read("backend/lib/auth.ts")
    assert.ok(authSrc.includes('import bcrypt from "bcryptjs"'))
    assert.ok(authSrc.includes("bcrypt.hash("))
    assert.ok(authSrc.includes("bcrypt.compare("))
    assert.ok(authSrc.includes("verifyPasswordAndUpgrade"))
    assert.ok(authSrc.includes("crypto.timingSafeEqual"))
    for (const field of ["password", "resetToken", "resetTokenExpires", "emailVerificationToken", "sessionSeq"]) {
      assert.ok(authSrc.includes(`"${field}"`), `sanitizeUser missing field: ${field}`)
    }
  })

  it("invalidates sessions on password reset and avoids leaking OTPs", () => {
    const resetSrc = read("app/api/auth/reset-password/route.ts")
    assert.ok(resetSrc.includes("sessionSeq"))
    assert.ok(resetSrc.includes('collection("sessions").deleteMany'))
    assert.ok(resetSrc.includes("rateLimitDistributed"))

    const verifyOtpSrc = read("app/api/auth/verify-otp/route.ts")
    assert.ok(verifyOtpSrc.includes("verifyHashedOtp("))
    assert.ok(verifyOtpSrc.includes("rateLimitDistributed"))
  })

  it("enforces ownership and atomic duplicate checks on drives & job applications", () => {
    for (const rel of [
      "app/api/drives/[id]/route.ts",
      "app/api/drives/[id]/applicants/route.ts",
      "app/api/drives/[id]/shortlist/route.ts",
      "app/api/drives/[id]/offer/route.ts",
      "app/api/drives/[id]/evaluate/route.ts",
    ]) {
      const src = read(rel)
      assert.ok(src.includes("isDriveOwnerOrAdmin"), `${rel} missing ownership check`)
    }

    const applySrc = read("app/api/student/jobs/apply/route.ts")
    assert.ok(applySrc.includes("ObjectId.isValid(jobId)"))
    assert.ok(applySrc.includes('"applicants.studentId": { $ne: studentId }'))
  })

  it("redacts hidden test cases and requires EXECUTOR_SECRET in run-code", () => {
    const runCodeSrc = read("app/api/student/run-code/route.ts")
    assert.ok(runCodeSrc.includes('requireSecret("EXECUTOR_SECRET", 32)'))
    assert.ok(runCodeSrc.includes("rateLimitDistributed"))
    assert.ok(runCodeSrc.includes('tc.isPublic ? tc.input : "(hidden)"'))
  })

  it("disables ignoreBuildErrors and pins all previously-latest dependencies", () => {
    const nextCfg = read("next.config.mjs")
    assert.ok(nextCfg.includes("ignoreBuildErrors: false"))

    const pkg = JSON.parse(read("package.json"))
    for (const section of ["dependencies", "devDependencies"]) {
      for (const [name, ver] of Object.entries(pkg[section] || {})) {
        assert.notEqual(ver, "latest", `${section}.${name} must be pinned`)
        assert.notEqual(ver, "*", `${section}.${name} must be pinned`)
      }
    }
  })

  it("removes random/mock metrics from admin dashboard API and UI", () => {
    assert.equal(read("app/api/admin/dashboard/route.ts").includes("Math.random"), false)
    assert.equal(read("frontend/components/admin/admin-dashboard.tsx").includes("getMockData"), false)
  })
})

describe("crypto & permission behavior", () => {
  it("legacy SHA-256 hash matches exact format and timingSafeEqual rejects tampered hashes", () => {
    const salt = "codetrack_salt_2024"
    const h1 = crypto.createHash("sha256").update("Passw0rd!" + salt, "utf8").digest("hex")
    const h2 = crypto.createHash("sha256").update("Passw0rd?" + salt, "utf8").digest("hex")
    assert.match(h1, /^[a-f0-9]{64}$/)
    assert.equal(crypto.timingSafeEqual(Buffer.from(h1), Buffer.from(h1)), true)
    assert.equal(crypto.timingSafeEqual(Buffer.from(h1), Buffer.from(h2)), false)
  })

  it("admin route redirect target is /admin, not non-existent /admin/dashboard", () => {
    const loginSrc = read("app/api/auth/login/route.ts")
    assert.ok(loginSrc.includes('role === "admin" ? "/admin" : `/${role}/dashboard`'))
  })
})
