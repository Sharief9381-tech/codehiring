import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

import { evaluatePlacementEligibility } from "../shared/placement-eligibility.ts"
import {
  canTransitionAtsStage,
  isOfferActionable,
  summarizePlacements,
} from "../shared/ats-workflow.ts"
import {
  generateBlankStudentImportTemplate,
  parseCsvText,
  validateStudentImportRows,
} from "../backend/lib/csv-import.ts"
import {
  validateDocumentMetadata,
  createSignedDownloadToken,
  verifySignedDownloadToken,
} from "../backend/lib/document-security.ts"
import { resolveWebAuthnConfig } from "../backend/lib/webauthn.ts"

const ROOT = process.cwd()
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

// --- Phase 29.4: Deterministic Placement Eligibility ---

test("evaluatePlacementEligibility enforces deterministic criteria and flags missing data for human review", () => {
  const rules = {
    allowedGraduationYears: [2026],
    allowedDepartments: ["CSE", "ECE"],
    minCgpa: 7.0,
    maxActiveBacklogs: 0,
    requiredSkills: ["TypeScript"],
    allowAlreadyPlaced: false,
    maxExistingOffers: 0,
    minProblemsSolved: 50,
  }

  const eligible = evaluatePlacementEligibility(
    {
      membershipVerified: true,
      graduationYear: 2026,
      department: "CSE",
      cgpa: 8.4,
      activeBacklogs: 0,
      skills: ["typescript", "SQL"],
      isPlaced: false,
      acceptedOfferCount: 0,
      problemsSolved: 120,
    },
    rules,
  )
  assert.equal(eligible.eligible, true)
  assert.equal(eligible.needsHumanReview, false)

  const missingData = evaluatePlacementEligibility(
    {
      membershipVerified: true,
      graduationYear: 2026,
      department: "CSE",
      cgpa: null,
      activeBacklogs: 0,
      skills: ["TypeScript"],
      isPlaced: false,
      acceptedOfferCount: 0,
      problemsSolved: 80,
    },
    rules,
  )
  assert.equal(missingData.eligible, false)
  assert.equal(missingData.needsHumanReview, true)

  const unverified = evaluatePlacementEligibility(
    {
      membershipVerified: false,
      graduationYear: 2026,
      department: "CSE",
      cgpa: 9.0,
      activeBacklogs: 0,
      skills: ["TypeScript"],
      problemsSolved: 200,
    },
    rules,
  )
  assert.equal(unverified.eligible, false)
  assert.equal(unverified.needsHumanReview, false)
})

// --- Phase 30.6 & 30.8: ATS Workflow & Unique Placed vs Total Offers ---

test("ATS stage transitions prevent invalid jumps and summarizePlacements separates unique placed students from total offers", () => {
  assert.equal(canTransitionAtsStage("applied", "under_review"), true)
  assert.equal(canTransitionAtsStage("offer_issued", "offer_accepted"), true)
  assert.equal(canTransitionAtsStage("rejected", "offer_issued"), false)
  assert.equal(canTransitionAtsStage("applied", "offer_accepted"), false)

  assert.equal(isOfferActionable({ status: "issued", expiresAt: new Date(Date.now() + 60_000) }).actionable, true)
  assert.equal(isOfferActionable({ status: "issued", expiresAt: new Date(Date.now() - 1000) }).actionable, false)
  assert.equal(isOfferActionable({ status: "accepted" }).actionable, false)

  const summary = summarizePlacements(
    [
      { studentId: "s1", status: "accepted", packageLpa: 12 },
      { studentId: "s1", status: "accepted", packageLpa: 18 }, // second offer for SAME student
      { studentId: "s2", status: "issued", packageLpa: 10 },
      { studentId: "s3", status: "declined", packageLpa: 9 },
    ],
    4,
  )
  assert.equal(summary.totalOffersIssued, 4)
  assert.equal(summary.totalAcceptedOffers, 2)
  assert.equal(summary.uniquePlacedStudents, 1) // MUST count s1 once!
  assert.equal(summary.placementPercentage, 25)
  assert.equal(summary.recordedCompensationCount, 2)
  assert.equal(summary.averagePackageLpa, 15)

  // Missing eligible count -> null percentage (never fake 0%)
  assert.equal(summarizePlacements([], 0).placementPercentage, null)
})

// --- Phase 29.3: Bulk Student CSV Import ---

test("CSV import template, parsing, duplicate detection, and validation report work cleanly", () => {
  const tpl = generateBlankStudentImportTemplate()
  assert.match(tpl, /name,email,enrollmentNumber,department,degree,graduationYear,cgpa,activeBacklogs/)

  const csv = [
    tpl.trim(),
    "Asha Rao,asha@college.edu,22CS001,Computer Science,B.Tech,2026,8.5,0",
    "Dup User,asha@college.edu,22CS002,CSE,B.Tech,2026,7.8,1",
    "Bad Row,not-an-email,,ECE,B.Tech,1990,15,0",
  ].join("\n")

  const { rows } = parseCsvText(csv)
  assert.equal(rows.length, 3)

  const report = validateStudentImportRows(rows, {
    departmentMap: { "Computer Science": "CSE" },
  })
  assert.equal(report.totalRows, 3)
  assert.equal(report.validRows.length, 1)
  assert.equal(report.validRows[0].department, "CSE")
  assert.equal(report.invalidRows.length, 2)
  assert.deepEqual(report.duplicateEmails, ["asha@college.edu"])
})

// --- Phase 36: Document Security & Short-Lived Signed Links ---

test("document metadata policies and HMAC signed download tokens enforce type, size, viewer, and expiry", () => {
  assert.equal(validateDocumentMetadata({ category: "offer_letter", fileName: "offer.pdf", sizeBytes: 1024 }).valid, true)
  assert.equal(validateDocumentMetadata({ category: "offer_letter", fileName: "offer.exe", sizeBytes: 1024 }).valid, false)
  assert.equal(validateDocumentMetadata({ category: "profile_image", fileName: "a.png", sizeBytes: 5 * 1024 * 1024 }).valid, false)

  const now = 1_700_000_000_000
  const tok = createSignedDownloadToken({
    documentId: "doc1",
    viewerId: "user1",
    ttlSeconds: 300,
    secret: "unit-test-secret-key",
    nowMs: now,
  })
  assert.equal(verifySignedDownloadToken({ token: tok, expectedDocumentId: "doc1", expectedViewerId: "user1", secret: "unit-test-secret-key", nowMs: now + 1000 }).valid, true)
  assert.equal(verifySignedDownloadToken({ token: tok, expectedDocumentId: "doc1", expectedViewerId: "user2", secret: "unit-test-secret-key", nowMs: now + 1000 }).valid, false)
  assert.equal(verifySignedDownloadToken({ token: tok, expectedDocumentId: "doc1", expectedViewerId: "user1", secret: "unit-test-secret-key", nowMs: now + 400_000 }).valid, false)
  assert.equal(verifySignedDownloadToken({ token: tok, expectedDocumentId: "doc1", expectedViewerId: "user1", secret: "wrong-secret", nowMs: now + 1000 }).valid, false)
})

// --- Phase 35: WebAuthn / Passkeys Config ---

test("resolveWebAuthnConfig derives RP ID and origin cleanly from env vars", () => {
  const cfg = resolveWebAuthnConfig({ NEXTAUTH_URL: "https://codehiring.example.edu/" })
  assert.equal(cfg.rpID, "codehiring.example.edu")
  assert.equal(cfg.expectedOrigin, "https://codehiring.example.edu")
  assert.equal(cfg.rpName, "CodeHiring")

  const custom = resolveWebAuthnConfig({
    WEBAUTHN_RP_ID: "auth.codehiring.example",
    WEBAUTHN_ORIGIN: "https://app.codehiring.example",
    WEBAUTHN_RP_NAME: "CodeHiring Custom",
  })
  assert.equal(custom.rpID, "auth.codehiring.example")
  assert.equal(custom.expectedOrigin, "https://app.codehiring.example")
  assert.equal(custom.rpName, "CodeHiring Custom")
})

// --- Phases 40 & 42: Outdated SHA-256 Claims Removed + Required Docs Exist ---

test("legal/security pages reflect bcrypt cost 12 and all Phases 27-44 docs exist", () => {
  const privacy = read("app/privacy/page.tsx")
  const security = read("app/security/page.tsx")
  const terms = read("app/terms/page.tsx")

  assert.equal(privacy.includes("SHA-256 with a server-side salt"), false)
  assert.equal(security.includes("SHA-256 with a server-side salt"), false)
  assert.equal(privacy.includes("mailto:support@CodeHiring.io"), false)
  assert.equal(terms.includes("mailto:legal@CodeHiring.io"), false)
  assert.match(privacy, /bcrypt/)
  assert.match(security, /bcrypt/)

  for (const rel of [
    "app/cookies/page.tsx",
    "backend/scripts/validate-dataset-import.mjs",
    "docs/MASTER-IMPLEMENTATION-PROGRESS.md",
    "docs/UI-UX-AUDIT.md",
    "docs/STUDENT-PORTAL.md",
    "docs/COLLEGE-PORTAL.md",
    "docs/RECRUITER-PORTAL.md",
    "docs/ADMIN-PORTAL.md",
    "docs/CROSS-PORTAL-WORKFLOWS.md",
    "docs/NOTIFICATION-WORKFLOWS.md",
    "docs/DOCUMENT-STORAGE.md",
    "docs/CODE-EXECUTION-SETUP.md",
    "docs/DATABASE-ARCHITECTURE.md",
    "docs/DATASET-IMPORT-GUIDE.md",
    "docs/DATABASE-MIGRATION-GUIDE.md",
    "docs/PILOT-LAUNCH-PLAN.md",
  ]) {
    assert.equal(exists(rel), true, `Missing ${rel}`)
  }
})
