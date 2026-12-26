import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  evaluateSessionAndRole,
  getSessionUserId,
  isDriveOwnerOrAdmin,
  isJobOwnerOrAdmin,
  isLegacySha256Hash,
  isOwnerOrAdmin,
  isShortlistOwnerOrAdmin,
} from "../backend/lib/access-control.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("shared session & role helper (401 unauthenticated / 403 wrong role)", () => {
  it("returns 401 when user is missing or has no _id", () => {
    assert.deepEqual(evaluateSessionAndRole(null, ["student"]), {
      allowed: false,
      status: 401,
      error: "Not authenticated",
      userId: null,
    })
    assert.deepEqual(evaluateSessionAndRole(undefined, ["recruiter"]), {
      allowed: false,
      status: 401,
      error: "Not authenticated",
      userId: null,
    })
    assert.equal(evaluateSessionAndRole({ role: "student" }, ["student"]).status, 401)
    assert.equal(evaluateSessionAndRole({ _id: "   ", role: "student" }, ["student"]).status, 401)
  })

  it("returns 403 when authenticated user has the wrong role", () => {
    const recruiter = { _id: "rec-1", role: "recruiter" }
    const student = { _id: "stu-1", role: "student" }
    const college = { _id: "col-1", role: "college" }

    // Wrong-role requests must return 403, never 401
    const r1 = evaluateSessionAndRole(recruiter, ["student"])
    assert.equal(r1.allowed, false)
    assert.equal(r1.status, 403)
    assert.equal(r1.error, "Forbidden")

    const r2 = evaluateSessionAndRole(student, ["recruiter"])
    assert.equal(r2.allowed, false)
    assert.equal(r2.status, 403)

    const r3 = evaluateSessionAndRole(student, ["college"])
    assert.equal(r3.allowed, false)
    assert.equal(r3.status, 403)

    const r4 = evaluateSessionAndRole(college, ["recruiter"])
    assert.equal(r4.allowed, false)
    assert.equal(r4.status, 403)
  })

  it("allows matching role and returns session userId", () => {
    const objId = { toString: () => "507f1f77bcf86cd799439011" }
    const decision = evaluateSessionAndRole({ _id: objId, role: "recruiter" }, ["recruiter", "admin"])
    assert.deepEqual(decision, {
      allowed: true,
      status: 200,
      error: null,
      userId: "507f1f77bcf86cd799439011",
    })
    assert.equal(getSessionUserId({ _id: objId }), "507f1f77bcf86cd799439011")
  })
})

describe("ownership checks (blocks access to another user's record)", () => {
  const owner = { _id: "rec-owner", role: "recruiter" }
  const otherRecruiter = { _id: "rec-other", role: "recruiter" }
  const student = { _id: "stu-1", role: "student" }
  const admin = { _id: "admin-1", role: "admin" }

  it("blocks another recruiter or student from accessing someone else's drive", () => {
    const drive = { recruiterId: "rec-owner" }
    assert.equal(isDriveOwnerOrAdmin(owner, drive), true)
    assert.equal(isDriveOwnerOrAdmin(otherRecruiter, drive), false)
    assert.equal(isDriveOwnerOrAdmin(student, drive), false)
    assert.equal(isDriveOwnerOrAdmin(admin, drive), true)
    assert.equal(isDriveOwnerOrAdmin(null, drive), false)
    assert.equal(isDriveOwnerOrAdmin(owner, null), false)
  })

  it("blocks another recruiter from accessing or modifying someone else's job posting", () => {
    const job = { recruiterId: "rec-owner" }
    assert.equal(isJobOwnerOrAdmin(owner, job), true)
    assert.equal(isJobOwnerOrAdmin(otherRecruiter, job), false)
    assert.equal(isJobOwnerOrAdmin(student, job), false)
    assert.equal(isJobOwnerOrAdmin(admin, job), true)
  })

  it("blocks another recruiter from accessing or modifying someone else's shortlist", () => {
    const shortlist = { recruiterId: "rec-owner" }
    assert.equal(isShortlistOwnerOrAdmin(owner, shortlist), true)
    assert.equal(isShortlistOwnerOrAdmin(otherRecruiter, shortlist), false)
    assert.equal(isShortlistOwnerOrAdmin(student, shortlist), false)
    assert.equal(isShortlistOwnerOrAdmin(admin, shortlist), true)
  })

  it("supports MongoDB ObjectId-like values in owner comparisons", () => {
    const ownerObj = { _id: { toString: () => "abc123" }, role: "recruiter" }
    assert.equal(isOwnerOrAdmin(ownerObj, { toString: () => "abc123" }), true)
    assert.equal(isOwnerOrAdmin(ownerObj, { toString: () => "def456" }), false)
  })
})

describe("password hash detection & login/fallback hardening", () => {
  it("distinguishes legacy SHA-256 hex hashes from bcrypt hashes", () => {
    assert.equal(isLegacySha256Hash("a".repeat(64)), true)
    assert.equal(isLegacySha256Hash("0123456789abcdef".repeat(4)), true)
    assert.equal(isLegacySha256Hash("$2b$12$" + "x".repeat(53)), false)
    assert.equal(isLegacySha256Hash("not-a-hash"), false)
  })

  it("returns 503 when database is unavailable in login and signup", () => {
    const loginSrc = read("app/api/auth/login/route.ts")
    assert.ok(loginSrc.includes("status: 503"))
    assert.ok(loginSrc.includes("verifyPasswordAndUpgrade"))
    assert.ok(loginSrc.includes("sanitizeUser"))

    const signupSrc = read("app/api/auth/signup/route.ts")
    assert.ok(signupSrc.includes("status: 503"))
    assert.ok(signupSrc.includes("sanitizeUser"))
  })
})

describe("every student, college, and recruiter route uses requireRole()", () => {
  const groups = ["student", "college", "recruiter"]
  for (const grp of groups) {
    it(`all /api/${grp} routes enforce requireRole(["${grp}"])`, () => {
      const dir = path.join(root, "app/api", grp)
      const walk = (d) =>
        fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
          const full = path.join(d, e.name)
          return e.isDirectory() ? walk(full) : e.name === "route.ts" ? [full] : []
        })
      for (const file of walk(dir)) {
        const rel = path.relative(root, file).replace(/\\/g, "/")
        const src = fs.readFileSync(file, "utf8")
        assert.ok(
          src.includes(`requireRole(["${grp}"])`) || src.includes(`requireRole(["${grp}",`),
          `${rel} must use requireRole(["${grp}"])`,
        )
        assert.equal(src.includes("getCurrentUser("), false, `${rel} should not call getCurrentUser directly`)
        assert.equal(src.includes("requireAuth("), false, `${rel} should use requireRole, not requireAuth`)
      }
    })
  }

  it("enforces ownership filters on drives/[id], recruiter/jobs/[id], and recruiter/shortlists/[id]", () => {
    for (const rel of [
      "app/api/drives/[id]/route.ts",
      "app/api/drives/[id]/applicants/route.ts",
      "app/api/drives/[id]/assessment/route.ts",
      "app/api/drives/[id]/evaluate/route.ts",
      "app/api/drives/[id]/interview/route.ts",
      "app/api/drives/[id]/notify/route.ts",
      "app/api/drives/[id]/offer/route.ts",
      "app/api/drives/[id]/shortlist/route.ts",
    ]) {
      assert.ok(read(rel).includes("isDriveOwnerOrAdmin"), `${rel} missing drive ownership check`)
    }
    // Interview PATCH must scope update to driveId from URL params
    assert.ok(read("app/api/drives/[id]/interview/route.ts").includes("{ _id: new ObjectId(interviewId), driveId }"))
    // Recruiter jobs applicants PATCH must scope update to recruiterId from session
    assert.ok(
      read("app/api/recruiter/jobs/[id]/applicants/route.ts").includes(
        '{ _id: new ObjectId(id), recruiterId: userId, "applicants.studentId": studentId }',
      ),
    )
    assert.ok(read("app/api/recruiter/jobs/[id]/route.ts").includes("isJobOwnerOrAdmin"))
    assert.ok(read("app/api/recruiter/match/route.ts").includes("isJobOwnerOrAdmin"))
    assert.ok(read("app/api/recruiter/shortlists/[id]/route.ts").includes("isShortlistOwnerOrAdmin"))
    assert.ok(read("app/api/recruiter/shortlists/[id]/candidates/route.ts").includes("isShortlistOwnerOrAdmin"))
  })
})
