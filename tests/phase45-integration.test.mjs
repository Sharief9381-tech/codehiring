/**
 * Phase 45 — Frontend-to-Backend Integration Wiring Tests.
 * Verifies all newly connected UI pages, components, navigation links,
 * API endpoints, and Phase 45 documentation artifacts exist and wire cleanly.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const ROOT = process.cwd()
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

test("Phase 45: college bulk student import UI is wired to /api/college/students/import", () => {
  assert.ok(exists("frontend/components/college/student-import-panel.tsx"))
  const panel = read("frontend/components/college/student-import-panel.tsx")
  assert.match(panel, /\/api\/college\/students\/import/)
  assert.match(panel, /template|dryRun|dry_run|commit/i)

  const page = read("app/college/students/page.tsx")
  assert.match(page, /StudentImportPanel/)
  assert.match(page, /Import Students/)
})

test("Phase 45: recruiter offers page and UI are wired to /api/recruiter/offers", () => {
  assert.ok(exists("app/recruiter/offers/page.tsx"))
  assert.ok(exists("frontend/components/recruiter/offers-client.tsx"))
  const client = read("frontend/components/recruiter/offers-client.tsx")
  assert.match(client, /\/api\/recruiter\/offers/)
  assert.match(client, /withdraw/i)
})

test("Phase 45: student offers page and UI are wired to /api/student/offers", () => {
  assert.ok(exists("app/student/offers/page.tsx"))
  assert.ok(exists("frontend/components/student/offers-client.tsx"))
  const client = read("frontend/components/student/offers-client.tsx")
  assert.match(client, /\/api\/student\/offers/)
  assert.match(client, /accept/i)
  assert.match(client, /decline/i)
})

test("Phase 45: sidebar exposes My Offers and Offers links", () => {
  const sidebar = read("frontend/components/dashboard/sidebar.tsx")
  assert.match(sidebar, /\/student\/offers/)
  assert.match(sidebar, /\/recruiter\/offers/)
})

test("Phase 45: passkeys UI is wired to /api/auth/passkeys in account security page", () => {
  const page = read("app/settings/security/page.tsx")
  assert.match(page, /\/api\/auth\/passkeys/)
  assert.match(page, /PublicKeyCredential/)
  assert.match(page, /begin_register/)
  assert.match(page, /finish_register/)
  assert.match(page, /DELETE/)
})

test("Phase 45: notification preferences, reports, and appeals are wired in student privacy page", () => {
  const page = read("app/student/settings/privacy/page.tsx")
  assert.match(page, /\/api\/safety\/notification-preferences/)
  assert.match(page, /\/api\/safety\/reports/)
  assert.match(page, /\/api\/safety\/appeals/)
  assert.match(page, /marketingCommunications/)
  assert.match(page, /reportRef/)
})

test("Phase 45: required documentation artifacts exist", () => {
  assert.ok(exists("docs/PHASE45-INTEGRATION-REPORT.md"))
  assert.ok(exists("docs/API-UI-INTEGRATION-MATRIX.md"))
  assert.ok(exists("docs/CROSS-PORTAL-VALIDATION.md"))
})
