/**
 * Automated Real-Data-Only Regression Guard (`npm run audit:real-data`).
 * Scans user-facing source code (`app/` and `frontend/`) for forbidden sample,
 * demo, mock, or fabricated business data patterns.
 *
 * Intentionally excludes:
 *   - `tests/` (isolated automated test fixtures)
 *   - `backend/lib/*question*` / `quantitative-reasoning.ts` (legitimate educational banks)
 *   - `docs/` (documentation)
 */
import fs from "node:fs"
import path from "node:path"

const ROOT = process.cwd()
const SCAN_DIRS = ["app", "frontend"]
// Owner-approved explicit UI showcase exception: the platform owner explicitly
// requested keeping the previous (881a50f) marketing landing page as-is.
// All authenticated portals, APIs, and other pages remain strictly enforced.
const OWNER_APPROVED_LANDING_EXCEPTIONS = new Set([
  "frontend/components/landing/landing-page.tsx",
  "frontend/components/landing/product-showcase.tsx",
])

const FORBIDDEN_PATTERNS = [
  { id: "sample_data_label", re: />\s*Sample\s+data\s*</i, desc: "Visible 'Sample data' badge/label in UI" },
  { id: "sample_org", re: /\b(?:Sample\s+College|Sample\s+Company|Sample\s+Student)\b/, desc: "Fictional sample organization or student name" },
  { id: "sample_dataset_str", re: /"Sample dataset"|'Sample dataset'/, desc: "Sample dataset UI label" },
  { id: "demo_preview_str", re: /Disabled during demo preview|Preview Demo Dashboard/i, desc: "Demo preview mode label" },
  { id: "fictional_candidate", re: /\bCandidate\s+[ABC]\b/, desc: "Fictional Candidate A/B/C placeholder record" },
  { id: "fictional_university", re: /\bUniversity\s+[123]\b/, desc: "Fictional University 1/2/3 placeholder record" },
  { id: "mock_platform_fallback", re: /\bgetMockPlatforms\b|Using mock results/i, desc: "Mock API fallback response" },
  { id: "hero_sample_score", re: /CodeHiring Score:\s*742|\b742\b[^]{0,40}\/1000/, desc: "Hardcoded sample hero score (742/1000)" },
  { id: "fake_cf_sample", re: /\b1654\b[^]{0,30}CF rating/, desc: "Hardcoded sample Codeforces rating (1654)" },
  { id: "fake_meet_invite", re: /Tomorrow\s*·\s*10:00 AM\s*·\s*Google Meet/, desc: "Hardcoded fictional Google Meet invite" },
]

function walk(dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) out.push(full)
  }
  return out
}

const violations = []
let filesScanned = 0

for (const dir of SCAN_DIRS) {
  for (const file of walk(path.join(ROOT, dir))) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/")
    if (OWNER_APPROVED_LANDING_EXCEPTIONS.has(rel)) continue
    filesScanned++
    const content = fs.readFileSync(file, "utf8")
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.re.test(content)) {
        violations.push({ file: rel, rule: rule.id, desc: rule.desc })
      }
    }
  }
}

console.log(JSON.stringify({
  scannedDirs: SCAN_DIRS,
  filesScanned,
  violationCount: violations.length,
  violations,
}, null, 2))

if (violations.length > 0) {
  process.exit(1)
}
