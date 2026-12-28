/**
 * Isolated Phase 1 OWASP Auth & Session Security unit tests.
 * Zero database, network, or production-account interactions.
 * Run with: node --experimental-strip-types --test tests/phase1-auth-security.test.mjs
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  OTP_TTL_MS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_MAX_ATTEMPTS,
  RESET_TOKEN_TTL_MS,
  validateStrongPassword,
  getRoleSessionPolicy,
  isSessionIdleExpired,
  sanitizeRedirectPath,
  shouldUseSecureCookie,
  buildCookieOptions,
} from "../backend/lib/auth-security.ts"
import {
  hashOtp,
  hashSecretToken,
  verifyHashedOtp,
  verifyHashedToken,
  isExpired,
  redactPII,
} from "../backend/lib/token-security.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 1 constants", () => {
  it("enforces OWASP/NIST Phase 1 thresholds", () => {
    assert.equal(PASSWORD_MIN_LENGTH, 15)
    assert.ok(PASSWORD_MAX_LENGTH >= 64)
    assert.equal(OTP_TTL_MS, 5 * 60 * 1000)
    assert.equal(OTP_RESEND_COOLDOWN_MS, 60 * 1000)
    assert.equal(OTP_MAX_ATTEMPTS, 5)
    assert.equal(RESET_TOKEN_TTL_MS, 15 * 60 * 1000)
  })
})

describe("Password policy (NIST SP 800-63B / OWASP)", () => {
  it("rejects short, missing, overly long, common, repeated, and sequential passwords", () => {
    assert.ok(validateStrongPassword(null))
    assert.ok(validateStrongPassword(undefined))
    assert.ok(validateStrongPassword("Short!1A"))
    assert.ok(validateStrongPassword("a".repeat(14)))
    assert.ok(validateStrongPassword("a".repeat(PASSWORD_MAX_LENGTH + 1)))
    assert.ok(validateStrongPassword("password1234567"))
    assert.ok(validateStrongPassword("CODEHIRING12345"))
    assert.ok(validateStrongPassword("aaaaaaaaaaaaaaaa"))
    assert.ok(validateStrongPassword("0123456789012345"))
  })

  it("accepts long passphrases (64+ chars) without forced character composition", () => {
    assert.equal(validateStrongPassword("correct horse battery staple"), null)
    assert.equal(validateStrongPassword("blue river stone maple quiet lantern"), null)
    assert.equal(validateStrongPassword("a quiet meadow under autumn clouds in november morning sunlight"), null)
    assert.equal(validateStrongPassword("x".repeat(10) + "y".repeat(60)), null)
  })
})

describe("Role-based session policy & idle timeout", () => {
  it("assigns stricter lifetimes to admin and institutional roles", () => {
    const admin = getRoleSessionPolicy("admin")
    const superAdmin = getRoleSessionPolicy("super_admin")
    const college = getRoleSessionPolicy("college")
    const recruiter = getRoleSessionPolicy("recruiter")
    const student = getRoleSessionPolicy("student")

    assert.equal(admin.maxAgeMs, 12 * 60 * 60 * 1000)
    assert.equal(admin.idleTimeoutMs, 30 * 60 * 1000)
    assert.deepEqual(superAdmin, admin)
    assert.equal(college.maxAgeMs, 24 * 60 * 60 * 1000)
    assert.equal(college.idleTimeoutMs, 2 * 60 * 60 * 1000)
    assert.deepEqual(recruiter, college)
    assert.equal(student.maxAgeMs, 7 * 24 * 60 * 60 * 1000)
    assert.equal(student.idleTimeoutMs, 24 * 60 * 60 * 1000)
  })

  it("detects idle expiration while tolerating missing legacy timestamps", () => {
    const now = Date.now()
    assert.equal(isSessionIdleExpired(null, "admin", now), false)
    assert.equal(isSessionIdleExpired(undefined, "admin", now), false)
    assert.equal(isSessionIdleExpired(now - 29 * 60 * 1000, "admin", now), false)
    assert.equal(isSessionIdleExpired(now - 31 * 60 * 1000, "admin", now), true)
    assert.equal(isSessionIdleExpired(now - 90 * 60 * 1000, "recruiter", now), false)
    assert.equal(isSessionIdleExpired(now - 121 * 60 * 1000, "recruiter", now), true)
    assert.equal(isSessionIdleExpired(now - 23 * 60 * 60 * 1000, "student", now), false)
    assert.equal(isSessionIdleExpired(now - 25 * 60 * 60 * 1000, "student", now), true)
  })
})

describe("Open redirect & cookie flag protections", () => {
  it("allows only safe same-origin relative paths", () => {
    assert.equal(sanitizeRedirectPath("/student/dashboard"), "/student/dashboard")
    assert.equal(sanitizeRedirectPath("/college/drives?status=open"), "/college/drives?status=open")
    assert.equal(sanitizeRedirectPath("//evil.com/phish", "/login"), "/login")
    assert.equal(sanitizeRedirectPath("/\\evil.com", "/login"), "/login")
    assert.equal(sanitizeRedirectPath("https://evil.com", "/login"), "/login")
    assert.equal(sanitizeRedirectPath("javascript:alert(1)", "/login"), "/login")
    assert.equal(sanitizeRedirectPath("/ok\r\nSet-Cookie: evil=1", "/login"), "/login")
    assert.equal(sanitizeRedirectPath("", "/home"), "/home")
  })

  it("sets Secure flag on cookies in production and HTTPS, false only on HTTP localhost dev", () => {
    const prodHttp = new Request("http://example.com/api/auth/login")
    assert.equal(shouldUseSecureCookie(prodHttp, "production"), true)

    const proxiedHttps = new Request("http://internal:3000/api/auth/login", {
      headers: { "x-forwarded-proto": "https" },
    })
    assert.equal(shouldUseSecureCookie(proxiedHttps, "development"), true)

    const localDev = new Request("http://localhost:3000/api/auth/login")
    assert.equal(shouldUseSecureCookie(localDev, "development"), false)

    const cookieOpts = buildCookieOptions(proxiedHttps, 3600, true)
    assert.deepEqual(cookieOpts, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 3600,
      path: "/",
    })
  })
})

describe("Hashed OTP & single-use reset token verification", () => {
  it("binds OTP hash to normalized email and rejects expired or mismatched codes", () => {
    const now = Date.now()
    const hashA = hashOtp("User@Example.COM", "482913")
    const hashB = hashOtp("other@example.com", "482913")
    assert.notEqual(hashA, hashB)
    assert.equal(verifyHashedOtp("user@example.com", "482913", hashA, now + OTP_TTL_MS, now), true)
    assert.equal(verifyHashedOtp("other@example.com", "482913", hashA, now + OTP_TTL_MS, now), false)
    assert.equal(verifyHashedOtp("user@example.com", "482914", hashA, now + OTP_TTL_MS, now), false)
    assert.equal(verifyHashedOtp("user@example.com", "482913", hashA, now - 1, now), false)
  })

  it("verifies hashed reset tokens and rejects expired tokens", () => {
    const now = Date.now()
    const raw = "a".repeat(64)
    const storedHash = hashSecretToken(raw)
    assert.notEqual(storedHash, raw)
    assert.equal(verifyHashedToken(raw, storedHash, now + RESET_TOKEN_TTL_MS, now), true)
    assert.equal(verifyHashedToken(raw, storedHash, now - 1, now), false)
    assert.equal(verifyHashedToken("b".repeat(64), storedHash, now + RESET_TOKEN_TTL_MS, now), false)
    assert.equal(isExpired(null, now), true)
  })

  it("redacts sensitive auth fields from logs", () => {
    const clean = redactPII({
      action: "login",
      email: "user@example.com",
      password: "supersecretpassphrase",
      otp: "123456",
      otpHash: "deadbeef",
      session_token: "tok",
      resetTokenHash: "rth",
      role: "student",
    })
    assert.deepEqual(clean, { action: "login", role: "student" })
  })
})

describe("Production auth bypass removal & route hardening checks", () => {
  it("removes college-dev-bypass module and all references across app/backend/frontend/middleware", () => {
    assert.equal(fs.existsSync(path.join(root, "backend/lib/college-dev-bypass.ts")), false)
    const forbidden = [
      "college-dev-bypass",
      "DEV_COLLEGE_PREVIEW_ID",
      "DEV_RECRUITER_PREVIEW_ID",
    ]
    const scanDirs = ["app", "backend", "frontend"]
    const walk = (dir) => {
      if (!fs.existsSync(dir)) return []
      return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) return walk(full)
        return /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) ? [full] : []
      })
    }
    const files = [...scanDirs.flatMap((d) => walk(path.join(root, d))), path.join(root, "middleware.ts")]
    for (const file of files) {
      const src = fs.readFileSync(file, "utf8")
      const rel = path.relative(root, file).replace(/\\/g, "/")
      for (const bad of forbidden) {
        assert.equal(src.includes(bad), false, `Found forbidden bypass marker "${bad}" in ${rel}`)
      }
    }
    // middleware must strip x-demo-role rather than honor it
    assert.ok(read("middleware.ts").includes('requestHeaders.delete("x-demo-role")'))
  })

  it("enforces generic login errors, suspended-account blocking, and logout-all support", () => {
    const loginSrc = read("app/api/auth/login/route.ts")
    assert.ok(loginSrc.includes("Invalid email or password."))
    assert.equal(loginSrc.includes("No account exists"), false)
    assert.ok(loginSrc.includes("suspended"))
    assert.ok(loginSrc.includes("buildCookieOptions"))
    assert.ok(loginSrc.includes("logAuthEvent"))

    const logoutSrc = read("app/api/auth/logout/route.ts")
    assert.ok(logoutSrc.includes("sessionSeq"))
    assert.ok(logoutSrc.includes("deleteByUserId"))
    assert.ok(logoutSrc.includes("logAuthEvent"))
  })

  it("enforces atomic OTP attempt reservation, 5-min TTL, 60s cooldown, and 15+ char passwords", () => {
    const sendOtpSrc = read("app/api/auth/send-otp/route.ts")
    assert.ok(sendOtpSrc.includes("crypto.randomInt"))
    assert.ok(sendOtpSrc.includes("OTP_TTL_MS"))
    assert.ok(sendOtpSrc.includes("OTP_RESEND_COOLDOWN_MS"))
    assert.ok(sendOtpSrc.includes("challengeId"))

    const verifyOtpSrc = read("app/api/auth/verify-otp/route.ts")
    assert.ok(verifyOtpSrc.includes("attempts: { $lt: OTP_MAX_ATTEMPTS }"))
    assert.ok(verifyOtpSrc.includes("verifyHashedOtp"))

    const signupSrc = read("app/api/auth/signup/route.ts")
    assert.ok(signupSrc.includes("validateStrongPassword"))
    assert.ok(signupSrc.includes('verificationStatus: "pending"'))
    assert.ok(signupSrc.includes("emailVerified: true"))
    assert.equal(signupSrc.includes("verifiedExpires: { $exists: false }"), false)
  })
})
