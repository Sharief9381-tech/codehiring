import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

import {
  getSpamLimitRule,
  computeMessageFingerprint,
  computeProgressiveCooldownMs,
  buildNotificationDedupeKey,
  inspectMessageLinks,
  containsEmbeddedContactInfo,
  verifyTurnstileToken,
} from "../backend/lib/anti-spam.ts"
import {
  RECRUITMENT_SAFETY_WARNING,
  evaluateRecruitmentSafety,
} from "../backend/lib/recruitment-safety.ts"
import {
  normalizePrivacySettings,
  evaluateContactFieldAccess,
  redactResumeContactInfo,
} from "../backend/lib/contact-privacy.ts"
import {
  INDIA_SAFETY_RESOURCES,
  generateReferenceId,
} from "../backend/lib/trust-safety-collections.ts"
import {
  isMfaRequiredForRole,
  generateTotpEnrollment,
  verifyTotpCode,
  generateRecoveryCodes,
  matchAndConsumeRecoveryCode,
} from "../backend/lib/mfa.ts"
import { TOTP, Secret } from "otpauth"

const ROOT = process.cwd()
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

// --- Phase 19: Anti-Spam & Bot Protection ---

test("anti-spam starting limits, env overrides, cooldown escalation, and dedupe keys work", () => {
  assert.equal(getSpamLimitRule("otp_request").limit, 3)
  assert.equal(getSpamLimitRule("otp_request").cooldownSeconds, 60)
  assert.equal(getSpamLimitRule("password_recovery").limit, 3)
  assert.equal(getSpamLimitRule("recruiter_connection").limit, 20)
  assert.equal(getSpamLimitRule("new_conversation").limit, 20)
  assert.equal(getSpamLimitRule("message_per_conversation").limit, 10)
  assert.equal(getSpamLimitRule("contact_request").limit, 5)
  assert.equal(getSpamLimitRule("resume_download").limit, 20)
  assert.equal(getSpamLimitRule("contact_request", { SPAM_LIMIT_CONTACT_REQUEST_MAX: "8" }).limit, 8)

  assert.equal(computeProgressiveCooldownMs(0), 0)
  assert.equal(computeProgressiveCooldownMs(1), 15_000)
  assert.equal(computeProgressiveCooldownMs(2), 60_000)
  assert.equal(computeProgressiveCooldownMs(99), 60 * 60_000)

  const f1 = computeMessageFingerprint("u1", "Hello   World")
  const f2 = computeMessageFingerprint("u1", "hello world")
  assert.equal(f1, f2)
  assert.notEqual(f1, computeMessageFingerprint("u2", "hello world"))

  assert.equal(
    buildNotificationDedupeKey("u1", "msg", "c1", 15, 1_000_000),
    buildNotificationDedupeKey("u1", "msg", "c1", 15, 1_001_000),
  )
})

test("anti-spam detects shortened links, embedded contacts, and verifies Turnstile server-side", async () => {
  assert.equal(inspectMessageLinks("Join https://bit.ly/abc now").hasShortenedOrExternalChatLink, true)
  assert.equal(inspectMessageLinks("Official site https://example.org/jobs").hasShortenedOrExternalChatLink, false)
  assert.equal(containsEmbeddedContactInfo("Call +91 9876543210").hasPhone, true)
  assert.equal(containsEmbeddedContactInfo("Mail test@example.org").hasEmail, true)
  assert.equal(containsEmbeddedContactInfo("Salary package is 1200000 INR").hasPhone, false)

  // Skipped when TURNSTILE_SECRET_KEY unset
  const skipped = await verifyTurnstileToken({ token: "", env: {} })
  assert.equal(skipped.verified, true)
  assert.equal(skipped.skipped, true)

  // Enforced when TURNSTILE_SECRET_KEY set
  const missing = await verifyTurnstileToken({ token: "", env: { TURNSTILE_SECRET_KEY: "sec" } })
  assert.equal(missing.verified, false)

  const passed = await verifyTurnstileToken({
    token: "ok-tok",
    env: { TURNSTILE_SECRET_KEY: "sec" },
    fetchImpl: async () => new Response(JSON.stringify({ success: true }), { status: 200 }),
  })
  assert.equal(passed.verified, true)
})

// --- Phase 20: Contact Privacy & Consent ---

test("contact privacy defaults strictly to false and enforces explicit recipient consent & expiry", () => {
  const norm = normalizePrivacySettings(null)
  assert.equal(norm.allowPublicProfile, false)
  assert.equal(norm.showPhoneToRecruiters, false)
  assert.equal(norm.showEmailToRecruiters, false)
  assert.equal(norm.showResumeToRecruiters, false)
  assert.equal(norm.allowMarketingCommunications, false)

  // Connection accepted alone with no permission -> denied
  assert.equal(
    evaluateContactFieldAccess({ studentPrivacy: {}, field: "phone", permission: null, isBlocked: false }).allowed,
    false,
  )

  // Blocked -> ALWAYS denied even with approved permission
  const approved = {
    studentId: "s1",
    recipientId: "r1",
    fields: ["phone"],
    purpose: "Interview coordination",
    status: "approved",
    expiresAt: new Date(Date.now() + 86_400_000),
  }
  assert.equal(
    evaluateContactFieldAccess({ studentPrivacy: {}, field: "phone", permission: approved, isBlocked: true }).allowed,
    false,
  )

  // Expired -> denied
  const expired = { ...approved, expiresAt: new Date(Date.now() - 1000) }
  assert.equal(
    evaluateContactFieldAccess({ studentPrivacy: {}, field: "phone", permission: expired, isBlocked: false }).allowed,
    false,
  )

  // Field not approved -> denied
  assert.equal(
    evaluateContactFieldAccess({ studentPrivacy: {}, field: "email", permission: approved, isBlocked: false }).allowed,
    false,
  )

  // Explicitly approved, unexpired, not blocked -> allowed
  assert.equal(
    evaluateContactFieldAccess({ studentPrivacy: {}, field: "phone", permission: approved, isBlocked: false }).allowed,
    true,
  )
})

test("redactResumeContactInfo strips emails, phone numbers, WhatsApp links, and pincodes", () => {
  const res = redactResumeContactInfo("Alice | alice@domain.org | +91 9876543210 | https://wa.me/919876543210 | PIN: 522001")
  assert.ok(res.redactedCount >= 4)
  assert.ok(!res.redactedText.includes("alice@domain.org"))
  assert.ok(!res.redactedText.includes("9876543210"))
  assert.ok(!res.redactedText.includes("wa.me"))
  assert.ok(!res.redactedText.includes("522001"))
})

// --- Phase 22: Recruitment Safety & Scam Detection ---

test("recruitment safety flags fee/OTP/deposit demands without penalizing benign context", () => {
  const fee = evaluateRecruitmentSafety("Please pay a registration fee of Rs 1500 before interview.")
  assert.equal(fee.outcome, "pending_manual_review")
  assert.equal(fee.warningText, RECRUITMENT_SAFETY_WARNING)

  const otp = evaluateRecruitmentSafety("Please share your OTP to verify your interview slot.")
  assert.equal(otp.outcome, "pending_manual_review")

  const benign1 = evaluateRecruitmentSafety("There is zero registration fee for this campus drive.")
  assert.equal(benign1.outcome, "allowed")

  const benign2 = evaluateRecruitmentSafety("We never ask candidates to share OTP or pay any deposit.")
  assert.equal(benign2.outcome, "allowed")

  const salary = evaluateRecruitmentSafety("CTC: 12 LPA fixed plus benefits for Software Engineer role.")
  assert.equal(salary.outcome, "allowed")
})

// --- Phase 24: MFA (TOTP + Single-Use Recovery Codes) ---

test("MFA enforces role policy, verifies RFC 6238 TOTP, and consumes recovery codes once", () => {
  assert.equal(isMfaRequiredForRole("admin"), true)
  assert.equal(isMfaRequiredForRole("college"), true)
  assert.equal(isMfaRequiredForRole("recruiter"), true)
  assert.equal(isMfaRequiredForRole("student"), false)

  const { secretBase32, otpauthUrl } = generateTotpEnrollment("user@example.com")
  assert.ok(otpauthUrl.startsWith("otpauth://totp/"))
  const validCode = new TOTP({
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate()
  assert.equal(verifyTotpCode(secretBase32, validCode), true)
  assert.equal(verifyTotpCode(secretBase32, "000000"), validCode === "000000")

  const { plainCodes, hashedCodes } = generateRecoveryCodes(4)
  assert.equal(plainCodes.length, 4)
  const first = matchAndConsumeRecoveryCode(plainCodes[0], hashedCodes)
  assert.equal(first.matched, true)
  assert.equal(first.remainingHashes.length, 3)
  const replay = matchAndConsumeRecoveryCode(plainCodes[0], first.remainingHashes)
  assert.equal(replay.matched, false)
})

// --- Phase 23, 25, India Safety Resources & Required Docs ---

test("reference IDs, India official safety links, founder hygiene, and required pages/docs exist", () => {
  assert.match(generateReferenceId("RPT"), /^RPT-\d{8}-[A-F0-9]{8}$/)
  assert.match(generateReferenceId("TKT"), /^TKT-\d{8}-[A-F0-9]{8}$/)

  const urls = INDIA_SAFETY_RESOURCES.map((r) => r.url)
  assert.ok(urls.includes("https://anubhav.trai.gov.in/citizen"))
  assert.ok(urls.includes("https://sancharsaathi.gov.in/sfc/"))
  assert.ok(urls.includes("https://cybercrime.gov.in/"))
  assert.equal(INDIA_SAFETY_RESOURCES.find((r) => r.id === "trai-dnd")?.phone, "1909")
  assert.equal(INDIA_SAFETY_RESOURCES.find((r) => r.id === "cybercrime")?.phone, "1930")

  // Founder personal email not hardcoded in contact/footer
  assert.equal(read("frontend/components/landing/footer.tsx").includes("mailto:support@codehiring.io"), false)
  assert.equal(read("app/contact/page.tsx").includes("mailto:support@CodeHiring.io"), false)

  // Key pages & docs exist
  for (const rel of [
    "app/safety/page.tsx",
    "app/support/page.tsx",
    "app/messages/page.tsx",
    "app/settings/security/page.tsx",
    "app/student/settings/privacy/page.tsx",
    "app/admin/trust-safety/page.tsx",
    "docs/TRUST-AND-SAFETY.md",
    "docs/ANTI-SPAM-POLICY.md",
    "docs/CONTACT-PRIVACY.md",
    "docs/MODERATION-GUIDELINES.md",
    "docs/MFA-SETUP.md",
    "docs/INCIDENT-RESPONSE.md",
    "docs/OWNER-SECURITY-SETUP.md",
  ]) {
    assert.equal(exists(rel), true, `Missing ${rel}`)
  }
})
