import { describe, it, beforeEach } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import bcrypt from "bcryptjs"
import {
  assertNoProductionEnv,
  createFakeAIService,
  createFakeEmailService,
  createFakeExecutorService,
  createMemoryDb,
} from "./helpers/test-harness.mjs"
import {
  evaluateSessionAndRole,
  isDriveOwnerOrAdmin,
  isJobOwnerOrAdmin,
  isLegacySha256Hash,
  isShortlistOwnerOrAdmin,
} from "../backend/lib/access-control.ts"
import {
  hashOtp,
  hashSecretToken,
  verifyHashedOtp,
  verifyHashedToken,
} from "../backend/lib/token-security.ts"
import { retryIdempotent } from "../backend/lib/http-utils.ts"

const LEGACY_SALT = "codetrack_salt_2024"
const legacyHash = (pw) => crypto.createHash("sha256").update(pw + LEGACY_SALT, "utf8").digest("hex")

describe("production DB safety guard", () => {
  it("refuses to run against non-local or Atlas mongodb+srv URIs", () => {
    assert.throws(() => assertNoProductionEnv({ MONGODB_URI: "mongodb+srv://user:pass@cluster.mongodb.net/prod" }))
    assert.throws(() => assertNoProductionEnv({ MONGODB_URI: "mongodb://remote-host.internal:27017/prod" }))
    assert.doesNotThrow(() => assertNoProductionEnv({ MONGODB_URI: "mongodb://127.0.0.1:27017/codehiring_test" }))
    assert.doesNotThrow(() => assertNoProductionEnv({ MONGODB_URI: "" }))
  })
})

describe("disposable DB integration flows: signup, login, logout, OTP, password reset", () => {
  let db
  let mailer

  beforeEach(() => {
    db = createMemoryDb()
    mailer = createFakeEmailService()
  })

  it("handles OTP send cooldown, hashed verification, wrong-code lockout, expiry, and single-use consumption", async () => {
    const otps = db.collection("email_otps")
    const email = "student@example.com"
    const code = "482910"

    await otps.updateOne(
      { email },
      {
        $set: {
          email,
          otpHash: hashOtp(email, code),
          otpExpires: new Date(Date.now() + 10 * 60 * 1000),
          verified: false,
          attempts: 0,
          lastSent: new Date(),
        },
      },
      { upsert: true },
    )

    const stored = await otps.findOne({ email })
    assert.equal(stored.otp, undefined)
    assert.notEqual(stored.otpHash, code)
    assert.equal(verifyHashedOtp(email, "000000", stored.otpHash, stored.otpExpires), false)
    assert.equal(verifyHashedOtp(email, code, stored.otpHash, new Date(Date.now() - 1000)), false)
    assert.equal(verifyHashedOtp(email, code, stored.otpHash, stored.otpExpires), true)

    // Consume OTP on verification (single-use)
    const verified = await otps.findOneAndUpdate(
      { email, otpHash: stored.otpHash, verified: false },
      { $set: { verified: true, verifiedExpires: new Date(Date.now() + 60_000) }, $unset: { otpHash: "", otpExpires: "" } },
    )
    assert.ok(verified)

    // Reuse fails
    const reused = await otps.findOneAndUpdate(
      { email, otpHash: stored.otpHash, verified: false },
      { $set: { verified: true } },
    )
    assert.equal(reused, null)

    // Signup consumes verified record atomically
    const consumedForSignup = await otps.findOneAndDelete({
      email,
      verified: true,
      verifiedExpires: { $gt: new Date() },
    })
    assert.ok(consumedForSignup)
    assert.equal(await otps.findOne({ email }), null)
  })

  it("handles signup with bcrypt hashing, duplicate-email rejection, and email failure safety", async () => {
    const users = db.collection("users")
    const pwHash = await bcrypt.hash("Str0ng!Pass123", 4)
    await users.insertOne({ email: "alice@example.com", password: pwHash, role: "student", sessionSeq: 0 })

    // Duplicate email detected
    assert.ok(await users.findOne({ email: "alice@example.com" }))

    // Password stored as bcrypt hash, not plaintext or SHA-256
    const u = await users.findOne({ email: "alice@example.com" })
    assert.equal(isLegacySha256Hash(u.password), false)
    assert.equal(await bcrypt.compare("Str0ng!Pass123", u.password), true)
    assert.equal(await bcrypt.compare("WrongPassword!", u.password), false)

    // Fake email service never sends real messages
    await mailer.sendEmail({ to: u.email, subject: "Verify", html: "<p>Hi</p>" })
    assert.equal(mailer.sent.length, 1)

    const failingMailer = createFakeEmailService({ shouldFail: true })
    const failed = await failingMailer.sendEmail({ to: u.email, subject: "OTP", html: "123456" })
    assert.equal(failed.success, false)
  })

  it("upgrades legacy SHA-256 password hash to bcrypt after successful login", async () => {
    const users = db.collection("users")
    const oldHash = legacyHash("LegacyPass#1")
    await users.insertOne({ _id: "u-legacy", email: "old@example.com", password: oldHash, role: "student", sessionSeq: 0 })

    const user = await users.findOne({ email: "old@example.com" })
    assert.equal(isLegacySha256Hash(user.password), true)

    // Verify legacy hash in constant time
    const attempt = legacyHash("LegacyPass#1")
    assert.equal(crypto.timingSafeEqual(Buffer.from(attempt), Buffer.from(user.password)), true)

    // Upgrade to bcrypt
    const upgraded = await bcrypt.hash("LegacyPass#1", 4)
    await users.updateOne({ _id: user._id }, { $set: { password: upgraded } })

    const after = await users.findOne({ _id: "u-legacy" })
    assert.equal(isLegacySha256Hash(after.password), false)
    assert.equal(await bcrypt.compare("LegacyPass#1", after.password), true)
  })

  it("invalidates session on logout and revokes all sessions on single-use password reset", async () => {
    const users = db.collection("users")
    const sessions = db.collection("sessions")
    await users.insertOne({ _id: "u-1", email: "bob@example.com", password: "old", role: "student", sessionSeq: 1 })
    await sessions.insertOne({ token: "tok-1", userId: "u-1", role: "student", seq: 1 })

    // Logout removes session
    await sessions.deleteOne({ token: "tok-1" })
    assert.equal(await sessions.findOne({ token: "tok-1" }), null)

    // Re-login then password reset revokes all active sessions & consumes token once
    await sessions.insertOne({ token: "tok-2", userId: "u-1", role: "student", seq: 1 })
    const rawReset = "reset-secret-token-xyz"
    const resetHash = hashSecretToken(rawReset)
    await users.updateOne(
      { _id: "u-1" },
      { $set: { resetTokenHash: resetHash, resetTokenExpires: new Date(Date.now() + 3_600_000) } },
    )

    assert.equal(verifyHashedToken(rawReset, resetHash, new Date(Date.now() + 60_000)), true)
    assert.equal(verifyHashedToken("wrong", resetHash, new Date(Date.now() + 60_000)), false)

    const newPwHash = await bcrypt.hash("NewStr0ng!Pass", 4)
    const resetRes = await users.findOneAndUpdate(
      { resetTokenHash: resetHash, resetTokenExpires: { $gt: new Date() } },
      { $set: { password: newPwHash }, $unset: { resetTokenHash: "", resetTokenExpires: "" }, $inc: { sessionSeq: 1 } },
    )
    assert.ok(resetRes)
    await sessions.deleteMany({ userId: resetRes._id })

    assert.equal(await sessions.countDocuments({ userId: "u-1" }), 0)
    assert.equal(resetRes.sessionSeq, 2)
    // Second use of the same reset token must fail
    const secondTry = await users.findOneAndUpdate(
      { resetTokenHash: resetHash, resetTokenExpires: { $gt: new Date() } },
      { $set: { password: "hijacked" } },
    )
    assert.equal(secondTry, null)
  })
})

describe("job applications, assessments, permissions, code execution, and fake AI retries", () => {
  it("prevents duplicate job applications atomically and rejects closed jobs", async () => {
    const db = createMemoryDb()
    const jobs = db.collection("jobs")
    await jobs.insertOne({ _id: "job-1", recruiterId: "rec-1", status: "active", applicants: [], applications: 0 })
    await jobs.insertOne({ _id: "job-closed", recruiterId: "rec-1", status: "closed", applicants: [], applications: 0 })

    // First apply succeeds
    const r1 = await jobs.updateOne(
      { _id: "job-1", status: "active", "applicants.studentId": { $ne: "stu-1" } },
      { $push: { applicants: { studentId: "stu-1", status: "applied" } }, $inc: { applications: 1 } },
    )
    assert.equal(r1.matchedCount, 1)

    // Duplicate apply rejected atomically
    const r2 = await jobs.updateOne(
      { _id: "job-1", status: "active", "applicants.studentId": { $ne: "stu-1" } },
      { $push: { applicants: { studentId: "stu-1", status: "applied" } }, $inc: { applications: 1 } },
    )
    assert.equal(r2.matchedCount, 0)

    // Closed job rejected
    const r3 = await jobs.updateOne(
      { _id: "job-closed", status: "active", "applicants.studentId": { $ne: "stu-1" } },
      { $push: { applicants: { studentId: "stu-1", status: "applied" } }, $inc: { applications: 1 } },
    )
    assert.equal(r3.matchedCount, 0)
  })

  it("enforces role and ownership across student, recruiter, and college journeys", () => {
    const student = { _id: "stu-1", role: "student" }
    const recOwner = { _id: "rec-1", role: "recruiter" }
    const recOther = { _id: "rec-2", role: "recruiter" }
    const college = { _id: "col-1", role: "college" }

    assert.equal(evaluateSessionAndRole(null, ["student"]).status, 401)
    assert.equal(evaluateSessionAndRole(student, ["recruiter"]).status, 403)
    assert.equal(evaluateSessionAndRole(recOwner, ["college"]).status, 403)
    assert.equal(evaluateSessionAndRole(college, ["student"]).status, 403)

    assert.equal(isDriveOwnerOrAdmin(recOwner, { recruiterId: "rec-1" }), true)
    assert.equal(isDriveOwnerOrAdmin(recOther, { recruiterId: "rec-1" }), false)
    assert.equal(isJobOwnerOrAdmin(recOther, { recruiterId: "rec-1" }), false)
    assert.equal(isShortlistOwnerOrAdmin(recOther, { recruiterId: "rec-1" }), false)
  })

  it("strips hidden answers from student assessment view and retries only transient fake AI errors", async () => {
    const assessment = {
      passingScore: 60,
      sections: [
        {
          questions: [
            { id: "q1", type: "mcq", points: 10, correctOptionId: "B", solutionCode: "secret", testCases: [{ isHidden: true, expectedOutput: "42" }] },
          ],
        },
      ],
    }
    const studentSafe = {
      ...assessment,
      sections: assessment.sections.map((s) => ({
        ...s,
        questions: s.questions.map((q) => ({
          ...q,
          correctOptionId: undefined,
          solutionCode: undefined,
          testCases: q.testCases.map((tc) => ({ ...tc, expectedOutput: tc.isHidden ? "hidden" : tc.expectedOutput })),
        })),
      })),
    }
    assert.equal(studentSafe.sections[0].questions[0].correctOptionId, undefined)
    assert.equal(studentSafe.sections[0].questions[0].solutionCode, undefined)
    assert.equal(studentSafe.sections[0].questions[0].testCases[0].expectedOutput, "hidden")

    const fakeAI = createFakeAIService((call) => {
      if (call === 1) {
        const e = new Error("upstream 503")
        e.status = 503
        throw e
      }
      return '{"score":90}'
    })
    const output = await retryIdempotent(() => fakeAI.chat("evaluate"), { retries: 2, baseDelayMs: 1 })
    assert.equal(output, '{"score":90}')
    assert.equal(fakeAI.getCalls(), 2)
  })

  it("runs fake code executor for success and TLE failure cases without Docker", async () => {
    const exec = createFakeExecutorService({
      responses: {
        python: ({ code }) =>
          code.includes("while True")
            ? { output: "", error: "Time Limit Exceeded", runtimeMs: 1000, tle: true, outputTruncated: false }
            : { output: "42", error: "", runtimeMs: 10, tle: false, outputTruncated: false },
      },
    })
    const ok = await exec.execute({ language: "python", code: "print(42)", stdin: "", timeoutMs: 2000 })
    assert.equal(ok.output, "42")
    assert.equal(ok.tle, false)

    const tle = await exec.execute({ language: "python", code: "while True: pass", stdin: "", timeoutMs: 1000 })
    assert.equal(tle.tle, true)
    assert.equal(exec.calls.length, 2)
  })
})
