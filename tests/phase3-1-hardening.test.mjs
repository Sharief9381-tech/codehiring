/**
 * Isolated Phase 3.1 Hardening Tests (Privacy-by-Default, Dotted-Key NoSQL Injection,
 * Transactional Account Deletion, TLS Cert Validation, UI Wiring & Dry-Run Migration).
 * Zero production DB or network calls.
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  isStudentPubliclyVisible,
  isPeerComparisonAllowed,
  serializeStudentForRole,
} from "../backend/lib/data-privacy.ts"
import {
  evaluateStudentDiscoveryAccess,
} from "../backend/lib/rbac.ts"
import {
  hasMongoOperators,
  assertNoMongoOperators,
  stripMongoOperators,
  isValidObjectIdString,
  UnsafeQueryError,
} from "../backend/lib/db-security.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 3.1 Privacy-by-Default (missing/null/invalid -> DENIED)", () => {
  it("denies public profile visibility unless allowPublicProfile is strictly true", () => {
    assert.equal(isStudentPubliclyVisible({}), false)
    assert.equal(isStudentPubliclyVisible({ privacySettings: null }), false)
    assert.equal(isStudentPubliclyVisible({ privacySettings: { allowPublicProfile: "true" } }), false)
    assert.equal(isStudentPubliclyVisible({ privacySettings: { allowPublicProfile: 1 } }), false)
    assert.equal(isStudentPubliclyVisible({ privacySettings: { allowPublicProfile: false } }), false)
    assert.equal(isStudentPubliclyVisible({ privacySettings: { allowPublicProfile: true }, accountStatus: "deleted" }), false)
    assert.equal(isStudentPubliclyVisible({ privacySettings: { allowPublicProfile: true } }), true)
    assert.equal(serializeStudentForRole({ name: "Alice" }, "public"), null)
  })

  it("denies peer and cross-college comparison unless explicitly opted in", () => {
    // Missing / invalid -> denied
    assert.equal(isPeerComparisonAllowed({}, true), false)
    assert.equal(isPeerComparisonAllowed({ privacySettings: null }, true), false)
    assert.equal(isPeerComparisonAllowed({ privacySettings: { allowPeerComparison: "yes" } }, true), false)
    // Same-college allowed only with allowPeerComparison === true
    const sameOnly = { privacySettings: { allowPeerComparison: true } }
    assert.equal(isPeerComparisonAllowed(sameOnly, true), true)
    assert.equal(isPeerComparisonAllowed(sameOnly, false), false)
    // Cross-college requires explicit allowCrossCollegeComparison === true
    const crossEnabled = { privacySettings: { allowPeerComparison: true, allowCrossCollegeComparison: true } }
    assert.equal(isPeerComparisonAllowed(crossEnabled, false), true)
    // showInCompare === false overrides immediately (consent withdrawal)
    assert.equal(isPeerComparisonAllowed({ ...crossEnabled, showInCompare: false }, true), false)
    assert.equal(serializeStudentForRole({}, "peer"), null)
  })

  it("denies recruiter discovery and contact sharing by default while keeping own applicants accessible", () => {
    assert.equal(evaluateStudentDiscoveryAccess({}, { isOwnApplicant: false }).allowed, false)
    assert.equal(evaluateStudentDiscoveryAccess({ isOpenToWork: true }, { isOwnApplicant: false }).allowed, false)
    assert.equal(
      evaluateStudentDiscoveryAccess({ privacySettings: { allowRecruiterDiscovery: "true" } }, { isOwnApplicant: false }).allowed,
      false,
    )
    const optedInNoContact = evaluateStudentDiscoveryAccess(
      { privacySettings: { allowRecruiterDiscovery: true } },
      { isOwnApplicant: false },
    )
    assert.equal(optedInNoContact.allowed, true)
    assert.equal(optedInNoContact.canViewPrivateContact, false)

    const optedInWithContact = evaluateStudentDiscoveryAccess(
      { privacySettings: { allowRecruiterDiscovery: true, showContactToRecruiters: true } },
      { isOwnApplicant: false },
    )
    assert.equal(optedInWithContact.allowed, true)
    assert.equal(optedInWithContact.canViewPrivateContact, true)

    // Own applicants stay accessible to the hiring org
    const ownApplicant = evaluateStudentDiscoveryAccess({}, { isOwnApplicant: true })
    assert.equal(ownApplicant.allowed, true)
    assert.equal(ownApplicant.canViewPrivateContact, true)
  })
})

describe("Phase 3.1 Dotted-Key NoSQL Injection & ObjectId Guards", () => {
  it("blocks dotted keys (update path injection) without blocking dots in string values", () => {
    assert.equal(hasMongoOperators({ email: "user@example.com" }), false)
    assert.equal(hasMongoOperators({ "privacySettings.allowPublicProfile": true }), true)
    assert.equal(hasMongoOperators({ "applicants.$.status": "hired" }), true)
    assert.throws(() => assertNoMongoOperators({ "user.role": "admin" }), UnsafeQueryError)
    assert.deepEqual(stripMongoOperators({ "a.b": 1, safe: "a.b" }), { safe: "a.b" })
  })

  it("validates 24-hex ObjectId strings safely", () => {
    assert.equal(isValidObjectIdString("507f1f77bcf86cd799439011"), true)
    assert.equal(isValidObjectIdString("not-an-id"), false)
    assert.equal(isValidObjectIdString({ $ne: "" }), false)
  })
})

describe("Phase 3.1 Static Integration Verification", () => {
  it("wires strict privacy-by-default DB queries, TLS cert checks, transactions, UI & dry-run migration", () => {
    // Public DB queries require explicit true
    assert.ok(read("app/api/public/students/route.ts").includes('"privacySettings.allowPublicProfile": true'))
    assert.ok(read("app/api/public/profile/[username]/route.ts").includes('"privacySettings.allowPublicProfile": true'))
    // Peer compare enforces cross-college consent
    assert.ok(read("app/api/student/compare/route.ts").includes("isPeerComparisonAllowed"))
    // Privacy API defaults strictly to === true (inline or via normalizePrivacySettings)
    const privacySrc = read("app/api/student/privacy/route.ts")
    assert.ok(
      privacySrc.includes("allowPublicProfile: p.allowPublicProfile === true") ||
        (privacySrc.includes("normalizePrivacySettings(") &&
          read("backend/lib/contact-privacy.ts").includes("src[key] === true")),
    )
    assert.ok(privacySrc.includes("allowCrossCollegeComparison") || read("backend/lib/contact-privacy.ts").includes("allowCrossCollegeComparison"))
    // badge-try rejects dotted/operator badgeId
    assert.ok(read("app/api/student/badge-try/route.ts").includes("/^[a-zA-Z0-9_-]{1,64}$/"))
    // assessment-history rejects MongoDB operators
    assert.ok(read("app/api/student/assessment-history/route.ts").includes("assertNoMongoOperators"))
    // TLS certificate & hostname validation enabled in production
    assert.ok(read("backend/lib/database.ts").includes("tlsAllowInvalidCertificates: false"))
    assert.ok(read("backend/lib/database.ts").includes("tlsAllowInvalidHostnames: false"))
    // Atomic transactional account deletion + durable deletion_jobs outbox
    const acct = read("app/api/student/account/route.ts")
    assert.ok(acct.includes("withTransaction"))
    assert.ok(acct.includes("deletion_jobs"))
    assert.ok(acct.includes("alreadyDeleted"))
    assert.ok(acct.includes("sessionSeq"))
    // Recoverable secret encryption wrapper fails closed
    assert.ok(read("backend/lib/secret-fields.ts").includes("encryptSensitiveField"))
    assert.ok(read("backend/lib/secret-fields.ts").includes("Refusing to read unencrypted recoverable secret"))
    // Privacy & Security UI mounted on student profile
    assert.ok(read("frontend/components/student/privacy-security-section.tsx").includes("DELETE MY ACCOUNT"))
    assert.ok(read("app/student/profile/profile-client.tsx").includes("<PrivacySecuritySection />"))
    // Dry-run-by-default migration script exists
    assert.ok(read("backend/scripts/migrate-phase3-db.mjs").includes("DRY-RUN (read-only)"))
  })
})
