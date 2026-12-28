import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  hashOtp,
  hashSecretToken,
  isExpired,
  redactPII,
  verifyHashedOtp,
  verifyHashedToken,
} from "../backend/lib/token-security.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("token & OTP hashing, expiry, and single-use verification", () => {
  it("hashes secret tokens deterministically as 64-char SHA-256 hex without storing plaintext", () => {
    const raw = "super-random-reset-token-abc123"
    const h1 = hashSecretToken(raw)
    const h2 = hashSecretToken(raw)
    assert.match(h1, /^[a-f0-9]{64}$/)
    assert.equal(h1, h2)
    assert.notEqual(h1, raw)
  })

  it("binds OTP hashes to email so identical codes produce different hashes across users", () => {
    const h1 = hashOtp("alice@example.com", "123456")
    const h2 = hashOtp("bob@example.com", "123456")
    const h3 = hashOtp("ALICE@example.com", "123456")
    assert.notEqual(h1, h2)
    assert.equal(h1, h3)
    assert.equal(h1.includes("123456"), false)
  })

  it("verifies valid unexpired tokens/OTPs and rejects wrong or expired ones", () => {
    const now = Date.now()
    const future = new Date(now + 60_000)
    const past = new Date(now - 60_000)

    const token = "raw-token-xyz"
    const tokenHash = hashSecretToken(token)
    assert.equal(verifyHashedToken(token, tokenHash, future, now), true)
    assert.equal(verifyHashedToken("wrong-token", tokenHash, future, now), false)
    assert.equal(verifyHashedToken(token, tokenHash, past, now), false)
    assert.equal(verifyHashedToken(token, null, future, now), false)

    const otpHash = hashOtp("user@example.com", "654321")
    assert.equal(verifyHashedOtp("user@example.com", "654321", otpHash, future, now), true)
    assert.equal(verifyHashedOtp("USER@example.com", "654321", otpHash, future, now), true)
    assert.equal(verifyHashedOtp("other@example.com", "654321", otpHash, future, now), false)
    assert.equal(verifyHashedOtp("user@example.com", "000000", otpHash, future, now), false)
    assert.equal(verifyHashedOtp("user@example.com", "654321", otpHash, past, now), false)

    assert.equal(isExpired(null, now), true)
    assert.equal(isExpired(past, now), true)
    assert.equal(isExpired(future, now), false)
  })

  it("stores ONLY hashed tokens/OTPs and consumes them atomically in auth routes", () => {
    const forgot = read("app/api/auth/forgot-password/route.ts")
    assert.ok(forgot.includes("hashSecretToken(resetToken)"))
    assert.ok(forgot.includes("resetTokenHash"))

    const reset = read("app/api/auth/reset-password/route.ts")
    assert.ok(reset.includes("findOneAndUpdate"))
    assert.ok(reset.includes("resetTokenHash: tokenHash"))
    assert.ok(reset.includes("$unset"))

    const sendVer = read("app/api/auth/send-verification/route.ts")
    assert.ok(sendVer.includes("hashSecretToken(token)"))
    assert.ok(sendVer.includes("emailVerificationTokenHash"))

    const verifyEmail = read("app/api/auth/verify-email/route.ts")
    assert.ok(verifyEmail.includes("findOneAndUpdate"))
    assert.ok(verifyEmail.includes("emailVerificationTokenHash: tokenHash"))
    assert.equal(verifyEmail.includes("email: user.email"), false)

    const sendOtp = read("app/api/auth/send-otp/route.ts")
    assert.ok(sendOtp.includes("hashOtp(email, otp)"))
    assert.ok(/\$unset:\s*\{[^}]*otp:\s*""/.test(sendOtp))

    const verifyOtp = read("app/api/auth/verify-otp/route.ts")
    assert.ok(verifyOtp.includes("verifyHashedOtp("))
    assert.ok(verifyOtp.includes('$unset: { otp: "", otpHash: "", otpExpires: "" }'))

    const signup = read("app/api/auth/signup/route.ts")
    assert.ok(signup.includes("findOneAndDelete("))
    assert.equal(signup.includes("emailVerificationToken:"), false)
  })
})

describe("PII redaction, .env hygiene, and safe API responses", () => {
  it("redacts PII, tokens, OTPs, secrets, and stdin from log payloads", () => {
    const cleaned = redactPII({
      email: "user@example.com",
      password: "secret",
      resetToken: "abc",
      resetTokenHash: "def",
      emailVerificationToken: "ghi",
      otp: "123456",
      otpHash: "jkl",
      sessionToken: "mno",
      stdin: "1 2 3",
      role: "student",
      action: "login",
    })
    assert.deepEqual(cleaned, { role: "student", action: "login" })
  })

  it("ignores .env files in .gitignore and keeps only placeholders in .env.example", () => {
    const gi = read(".gitignore")
    for (const entry of [".env", ".env.local", ".env.production.local"]) {
      assert.ok(gi.split(/\r?\n/).includes(entry), `.gitignore missing ${entry}`)
    }
    const envEx = read(".env.example")
    assert.equal(/mongodb\+srv:\/\/(?!<username>)/.test(envEx), false)
    assert.equal(/(?:sk-|gsk_|AIza)[A-Za-z0-9_-]{16,}/.test(envEx), false)
  })

  it("ensures seed-rag and all admin routes never accept NEXTAUTH_SECRET or SEED_SECRET", () => {
    const adminDir = path.join(root, "app/api/admin")
    for (const entry of fs.readdirSync(adminDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const file = path.join(adminDir, entry.name, "route.ts")
      if (!fs.existsSync(file)) continue
      const src = fs.readFileSync(file, "utf8")
      assert.ok(
        src.includes("requireAdmin(") ||
          src.includes('role !== "admin"') ||
          /requireRole\(\s*\[[^\]]*"admin"[^\]]*"super_admin"/.test(src),
        `/api/admin/${entry.name} must enforce admin session`,
      )
      assert.equal(src.includes("NEXTAUTH_SECRET"), false, `/api/admin/${entry.name} must not reference NEXTAUTH_SECRET`)
      assert.equal(src.includes("SEED_SECRET"), false, `/api/admin/${entry.name} must not reference SEED_SECRET`)
    }
  })

  it("does not expose raw err.message or stdin in patched routes", () => {
    assert.equal(read("app/api/student/run-code/route.ts").includes('console.log("[run-code] tc"'), false)
    assert.equal(read("app/api/student/profile/route.ts").includes("const { password, ...safe }"), false)
    assert.ok(read("app/api/student/profile/route.ts").includes("sanitizeUser("))
    for (const rel of [
      "app/api/admin/clear-problem-cache/route.ts",
      "app/api/admin/refresh-patterns/route.ts",
      "app/api/admin/seed-topic-problems/route.ts",
      "app/api/student/generate-assessment/route.ts",
      "app/api/student/company-coding-ai/route.ts",
      "app/api/student/enhancv/route.ts",
      "app/api/student/generate-practice-questions/route.ts",
      "app/api/platforms/link/route.ts",
      "app/api/platforms/sync/route.ts",
      "app/api/student/run-code/route.ts",
    ]) {
      const src = read(rel)
      assert.equal(src.includes("detail: err.message"), false, `${rel} leaks detail: err.message`)
      assert.equal(src.includes("{ error: err.message }"), false, `${rel} leaks err.message`)
      assert.equal(src.includes("err.message ??"), false, `${rel} leaks err.message`)
    }
  })

  it("removes email/name PII from login and signup analytics metadata", () => {
    assert.equal(read("app/api/auth/login/route.ts").includes("email: user.email"), false)
    assert.equal(read("app/api/auth/signup/route.ts").includes("email: user.email"), false)
  })

  it("verifies record counts in seed-question-banks.ts before static files can be removed", () => {
    const seedSrc = read("backend/scripts/seed-question-banks.ts")
    assert.ok(seedSrc.includes("--dry-run"))
    assert.ok(seedSrc.includes("countDocuments()"))
    assert.ok(seedSrc.includes("actualCount >= expectedUnique"))
    assert.ok(seedSrc.includes("process.exit(1)"))
  })
})
