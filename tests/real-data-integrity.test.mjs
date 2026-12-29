import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const ROOT = process.cwd()
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")

test("platforms/search contains zero mock fallback results and fails honestly with 503 when unconfigured", () => {
  const src = read("app/api/platforms/search/route.ts")
  assert.equal(src.includes("getMockPlatforms"), false)
  assert.equal(src.includes("Using mock results"), false)
  assert.match(src, /available:\s*false/)
  assert.match(src, /status:\s*503/)
})

test("public and platform stats APIs distinguish unavailable DB (null) from verified zero (0)", () => {
  for (const rel of ["app/api/stats/route.ts", "app/api/public/stats/route.ts"]) {
    const src = read(rel)
    assert.match(src, /available:\s*false/)
    assert.match(src, /students:\s*null/)
    assert.match(src, /status:\s*503/)
    assert.match(src, /available:\s*true/)
  }
})

test("AI insights and smart-resume generation never invent default readiness or fake 60-95 scores", () => {
  const aiInsights = read("app/api/student/ai-insights/route.ts")
  assert.equal(aiInsights.includes("|| 50"), false)
  assert.match(aiInsights, /aiGenerated\s*=\s*true/)

  const resumeGen = read("app/api/student/smart-resume/generate/route.ts")
  assert.equal(resumeGen.includes("Solved 500+ problems on LeetCode with Knight badge"), false)
  assert.equal(resumeGen.includes("<number 60-95"), false)
  assert.match(resumeGen, /or null if insufficient data/)

  const resumeAi = read("app/api/student/resume-ai/route.ts")
  assert.equal(resumeAi.includes("serving 10,000+ daily requests"), false)
})

test("seed-colleges never auto-verifies institutions and audit-synthetic-data is strictly read-only", () => {
  const seed = read("backend/scripts/seed-colleges.ts")
  assert.equal(seed.includes('status:  "verified"'), false)
  assert.match(seed, /status:\s+"pending_verification"/)

  const audit = read("backend/scripts/audit-synthetic-data.mjs")
  assert.equal(audit.includes("deleteOne"), false)
  assert.equal(audit.includes("deleteMany"), false)
  assert.equal(audit.includes("drop("), false)
  assert.match(audit, /DRY-RUN READ-ONLY AUDIT/)
})

test("sidebar skeleton does not use Math.random() and real-data audit doc exists", () => {
  assert.equal(read("frontend/components/ui/sidebar.tsx").includes("Math.random()"), false)
  assert.equal(fs.existsSync(path.join(ROOT, "docs/REAL-DATA-AUDIT.md")), true)
})

test("landing page hero, product showcase, and live stats contain zero sample data or fake metrics", () => {
  const landing = read("frontend/components/landing/landing-page.tsx")
  const showcase = read("frontend/components/landing/product-showcase.tsx")
  const analytics = read("frontend/components/student/analytics-dashboard.tsx")
  const landingApi = read("app/api/landing/route.ts")

  for (const forbidden of ["Sample data", "742", "1654", "442", "NEW JOB MATCHES DETECTED", "PLACEMENT READY"]) {
    assert.equal(landing.includes(forbidden), false, `landing-page.tsx must not contain ${forbidden}`)
  }
  // Exact counts without artificial "+" suffix
  assert.equal(landing.includes('`${n}+`'), false)
  assert.match(landing, /hasMeaningfulStats/)

  for (const forbidden of [
    "Sample data",
    "Sample College",
    "Sample Company",
    "Candidate A",
    "Candidate B",
    "Candidate C",
    "University 1",
    "University 2",
    "University 3",
    "Google Meet",
    "97% match",
    "742",
    "1654",
    "442",
  ]) {
    assert.equal(showcase.includes(forbidden), false, `product-showcase.tsx must not contain ${forbidden}`)
  }

  assert.equal(analytics.includes("Sample dataset"), false)
  assert.equal(analytics.includes("Disabled during demo preview"), false)

  assert.match(landingApi, /statsAvailable/)
  assert.match(landingApi, /confirmedPlacements/)
  assert.match(landingApi, /students:\s*null/)
})
