/**
 * Phase 46 — Frontend Quality, Security, Accessibility & UX Regression Suite.
 * Verifies static/structural invariants across app/ and frontend/.
 */
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const ROOT = process.cwd()
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

function walkUiFiles(dir) {
  const out = []
  const full = path.join(ROOT, dir)
  if (!fs.existsSync(full)) return out
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git", "test-results"].includes(entry.name)) continue
    const rel = path.join(dir, entry.name).replace(/\\/g, "/")
    if (entry.isDirectory()) {
      if (rel === "app/api") continue
      out.push(...walkUiFiles(rel))
    } else if (/\.(tsx|ts)$/.test(entry.name)) {
      out.push(rel)
    }
  }
  return out
}

const uiFiles = [...walkUiFiles("app"), ...walkUiFiles("frontend")]

test("Phase 46: branded global 404 recovery page and error boundary exist", () => {
  assert.ok(exists("app/not-found.tsx"))
  const notFound = read("app/not-found.tsx")
  assert.match(notFound, /<main\b/)
  assert.match(notFound, /href="\/"/)
  assert.match(notFound, /href="\/login"/)
  assert.match(notFound, /href="\/support"/)
  assert.ok(exists("app/error.tsx"))
  assert.match(read("app/error.tsx"), /role="alert"/)
})

test("Phase 46: global CSS enforces reduced motion, visible focus, and overflow-x clip", () => {
  const css = read("app/globals.css")
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/)
  assert.match(css, /:focus-visible/)
  assert.match(css, /overflow-x:\s*clip/)
})

test("Phase 46: zero native window.confirm, window.prompt, or window.alert dialogs remain in UI", () => {
  const hits = []
  for (const f of uiFiles) {
    const content = read(f)
    if (/\bwindow\.(confirm|prompt|alert)\s*\(/.test(content)) hits.push(f)
  }
  assert.deepEqual(hits, [])
})

test("Phase 46: all target=_blank links include rel=noopener", () => {
  const hits = []
  for (const f of uiFiles) {
    const content = read(f)
    const matches = content.match(/target\s*=\s*["']_blank["'](?![^>]*noopener)/g)
    if (matches) hits.push({ file: f, count: matches.length })
  }
  assert.deepEqual(hits, [])
})

test("Phase 46: zero unescaped content dangerouslySetInnerHTML remains (only ui/chart.tsx theme injector)", () => {
  const hits = []
  for (const f of uiFiles) {
    if (f === "frontend/components/ui/chart.tsx") continue
    const content = read(f)
    if (/dangerouslySetInnerHTML/.test(content)) hits.push(f)
  }
  assert.deepEqual(hits, [])
})

test("Phase 46: zero console.log/debug/info statements in UI code", () => {
  const hits = []
  for (const f of uiFiles) {
    const content = read(f)
    if (/\bconsole\.(log|debug|info)\s*\(/.test(content)) hits.push(f)
  }
  assert.deepEqual(hits, [])
})

test("Phase 46: security, privacy, and trust-safety pages expose main landmarks and alert/status roles", () => {
  for (const rel of [
    "app/settings/security/page.tsx",
    "app/student/settings/privacy/page.tsx",
    "app/admin/trust-safety/page.tsx",
  ]) {
    const txt = read(rel)
    assert.match(txt, /<main\b/, `${rel} should include <main>`)
    assert.match(txt, /role="alert"/, `${rel} should announce errors with role="alert"`)
    assert.match(txt, /role="status"/, `${rel} should announce status updates with role="status"`)
  }
})

test("Phase 46: required documentation artifacts exist", () => {
  for (const rel of [
    "docs/PHASE46-FRONTEND-AUDIT.md",
    "docs/ROUTE-AND-ACTION-INVENTORY.md",
    "docs/UI-UX-QUALITY-REPORT.md",
    "docs/RESPONSIVE-VALIDATION.md",
    "docs/ACCESSIBILITY-REPORT.md",
    "docs/PERFORMANCE-REPORT.md",
    "docs/CROSS-PORTAL-VALIDATION.md",
    "docs/TESTING-REPORT.md",
    "docs/MASTER-IMPLEMENTATION-PROGRESS.md",
    "docs/FINAL-RELEASE-REPORT.md",
  ]) {
    assert.ok(exists(rel), `Missing doc: ${rel}`)
  }
})
