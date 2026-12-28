/**
 * Isolated Phase 2 RBAC, Ownership & Multi-Organization Isolation Test Matrix.
 * Runs purely offline via node:test — zero production DB or network calls.
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import {
  normalizeCanonicalRole,
  hasPermission,
  isOrganizationStatusAllowed,
  isVerifiedRecruiterMembership,
  isVerifiedCollegeStaffMembership,
  canCollegeAccessStudent,
  evaluateStudentDiscoveryAccess,
  sanitizeClientUpdate,
  sanitizeRecruiterStudentView,
  isValidJobApplicationStatus,
  isValidDriveStatus,
  isSafeHttpUrl,
  sanitizeSafeFilename,
} from "../backend/lib/rbac.ts"
import {
  evaluateSessionAndRole,
  isDriveOwnerOrAdmin,
  isJobOwnerOrAdmin,
  isShortlistOwnerOrAdmin,
} from "../backend/lib/access-control.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 2 centralized role mapping & least-privilege matrix", () => {
  it("maps legacy and canonical role strings and denies unknown roles by default", () => {
    assert.equal(normalizeCanonicalRole("admin"), "SUPER_ADMIN")
    assert.equal(normalizeCanonicalRole("super_admin"), "SUPER_ADMIN")
    assert.equal(normalizeCanonicalRole("college"), "COLLEGE_ADMIN")
    assert.equal(normalizeCanonicalRole("college_admin"), "COLLEGE_ADMIN")
    assert.equal(normalizeCanonicalRole("placement_officer"), "PLACEMENT_OFFICER")
    assert.equal(normalizeCanonicalRole("student"), "STUDENT")
    assert.equal(normalizeCanonicalRole("company_admin"), "COMPANY_ADMIN")
    assert.equal(normalizeCanonicalRole("recruiter"), "RECRUITER")
    assert.equal(normalizeCanonicalRole("root"), null)
    assert.equal(normalizeCanonicalRole(""), null)
    assert.equal(hasPermission("unknown_role", "student:profile:self"), false)
  })

  it("blocks students from college, recruiter, and admin permissions", () => {
    assert.equal(hasPermission("student", "student:profile:self"), true)
    assert.equal(hasPermission("student", "student:compare:peer"), true)
    assert.equal(hasPermission("student", "college:students:read"), false)
    assert.equal(hasPermission("student", "college:drives:manage"), false)
    assert.equal(hasPermission("student", "recruiter:jobs:manage"), false)
    assert.equal(hasPermission("student", "recruiter:candidates:discover"), false)
    assert.equal(hasPermission("student", "admin:verifications:manage"), false)
    assert.equal(hasPermission("student", "drive:delete"), false)
  })

  it("gives placement officers a restricted subset compared to college admins", () => {
    assert.equal(hasPermission("college_admin", "college:staff:manage"), true)
    assert.equal(hasPermission("college_admin", "college:org:manage"), true)
    assert.equal(hasPermission("college_admin", "drive:delete"), true)
    assert.equal(hasPermission("placement_officer", "college:students:read"), true)
    assert.equal(hasPermission("placement_officer", "college:reports:export"), true)
    assert.equal(hasPermission("placement_officer", "college:staff:manage"), false)
    assert.equal(hasPermission("placement_officer", "college:org:manage"), false)
    assert.equal(hasPermission("placement_officer", "drive:delete"), false)
    assert.equal(hasPermission("placement_officer", "admin:verifications:manage"), false)
  })

  it("gives recruiters a restricted subset compared to company admins", () => {
    assert.equal(hasPermission("company_admin", "company:staff:manage"), true)
    assert.equal(hasPermission("company_admin", "company:org:manage"), true)
    assert.equal(hasPermission("recruiter", "recruiter:jobs:manage"), true)
    assert.equal(hasPermission("recruiter", "recruiter:candidates:discover"), true)
    assert.equal(hasPermission("recruiter", "company:staff:manage"), false)
    assert.equal(hasPermission("recruiter", "company:org:manage"), false)
    assert.equal(hasPermission("recruiter", "admin:orgs:suspend"), false)
    assert.equal(hasPermission("recruiter", "college:students:read"), false)
  })

  it("blocks suspended users immediately in evaluateSessionAndRole", () => {
    assert.equal(evaluateSessionAndRole({ _id: "u1", role: "student", accountStatus: "suspended" }, ["student"]).status, 403)
    assert.equal(evaluateSessionAndRole({ _id: "u2", role: "recruiter", verificationStatus: "suspended" }, ["recruiter"]).status, 403)
    assert.equal(evaluateSessionAndRole({ _id: "u3", role: "college_admin" }, ["college"]).allowed, true)
    assert.equal(evaluateSessionAndRole({ _id: "u4", role: "company_admin" }, ["recruiter"]).allowed, true)
    assert.equal(evaluateSessionAndRole({ _id: "u5", role: "super_admin" }, ["admin"]).allowed, true)
  })
})

describe("Phase 2 organization-level data isolation & BOLA prevention", () => {
  it("isolates College A from College B students using authoritative verified membership collegeId only", () => {
    const collegeA = { role: "college_admin", collegeId: "COL-A", collegeCode: "RVRJC" }
    const collegeB = { role: "college_admin", collegeId: "COL-B", collegeCode: "NITW" }
    const studentA = { collegeId: "COL-A", collegeCode: "RVRJC" }
    const studentSpoofCode = { collegeId: "COL-B", collegeCode: "RVRJC" }
    const unverifiedLegacyStudent = { collegeCode: "RVRJC" }

    // Matching verified membership collegeId -> allowed
    assert.equal(canCollegeAccessStudent(collegeA, studentA, "COL-A"), true)
    // Different college -> denied
    assert.equal(canCollegeAccessStudent(collegeB, studentA, "COL-A"), false)
    // Spoofed collegeCode or conflicting student.collegeId -> denied
    assert.equal(canCollegeAccessStudent(collegeA, studentSpoofCode, "COL-B"), false)
    assert.equal(canCollegeAccessStudent(collegeA, studentSpoofCode, "COL-A"), false)
    // Missing verified membership -> ALWAYS denied (no collegeCode-only fallback!)
    assert.equal(canCollegeAccessStudent(collegeA, unverifiedLegacyStudent, null), false)
    assert.equal(canCollegeAccessStudent(collegeA, studentA, null), false)
    assert.equal(canCollegeAccessStudent({ role: "student", collegeId: "COL-A" }, studentA, "COL-A"), false)
  })

  it("validates authoritative recruiter and college staff memberships", () => {
    assert.equal(
      isVerifiedRecruiterMembership({ companyId: "CMP-1", status: "approved", verificationStatus: "verified" }, "CMP-1"),
      true,
    )
    assert.equal(
      isVerifiedRecruiterMembership({ companyId: "CMP-2", status: "approved", verificationStatus: "verified" }, "CMP-1"),
      false,
    )
    assert.equal(
      isVerifiedRecruiterMembership({ companyId: "CMP-1", status: "pending", verificationStatus: "pending_verification" }, "CMP-1"),
      false,
    )
    assert.equal(
      isVerifiedRecruiterMembership({ companyId: "CMP-1", status: "approved", verificationStatus: "revoked" }, "CMP-1"),
      false,
    )
    assert.equal(isVerifiedRecruiterMembership(null, "CMP-1"), false)

    assert.equal(isVerifiedCollegeStaffMembership({ collegeId: "COL-1", status: "approved" }, "COL-1"), true)
    assert.equal(isVerifiedCollegeStaffMembership({ collegeId: "COL-1", status: "verified" }, "COL-1"), true)
    assert.equal(isVerifiedCollegeStaffMembership({ collegeId: "COL-2", status: "approved" }, "COL-1"), false)
    assert.equal(isVerifiedCollegeStaffMembership({ collegeId: "COL-1", status: "revoked" }, "COL-1"), false)
    assert.equal(isVerifiedCollegeStaffMembership(null, "COL-1"), false)
  })

  it("prevents a student carrying collegeId from matching isDriveOwnerOrAdmin / isJobOwnerOrAdmin", () => {
    const studentSameCollege = { _id: "stu-1", role: "student", collegeId: "COL-A", companyId: "CMP-1" }
    const drive = { recruiterId: "rec-1", companyId: "CMP-1", collegeId: "COL-A" }
    const job = { recruiterId: "rec-1", companyId: "CMP-1", collegeId: "COL-A" }
    const shortlist = { recruiterId: "rec-1", companyId: "CMP-1" }

    assert.equal(isDriveOwnerOrAdmin(studentSameCollege, drive), false)
    assert.equal(isJobOwnerOrAdmin(studentSameCollege, job), false)
    assert.equal(isShortlistOwnerOrAdmin(studentSameCollege, shortlist), false)

    // Company A teammate CAN access Company A drive/job; Company B recruiter CANNOT
    assert.equal(isDriveOwnerOrAdmin({ _id: "rec-2", role: "recruiter", companyId: "CMP-1" }, drive), true)
    assert.equal(isDriveOwnerOrAdmin({ _id: "rec-3", role: "recruiter", companyId: "CMP-2" }, drive), false)
    assert.equal(isJobOwnerOrAdmin({ _id: "rec-2", role: "company_admin", companyId: "CMP-1" }, job), true)
    assert.equal(isJobOwnerOrAdmin({ _id: "rec-3", role: "company_admin", companyId: "CMP-2" }, job), false)
  })

  it("blocks missing, unverified, rejected, suspended, and revoked organizations by default", () => {
    assert.equal(isOrganizationStatusAllowed(undefined).allowed, false)
    assert.equal(isOrganizationStatusAllowed(null).allowed, false)
    assert.equal(isOrganizationStatusAllowed("").allowed, false)
    assert.equal(isOrganizationStatusAllowed("pending").allowed, false)
    assert.equal(isOrganizationStatusAllowed("pending_verification").allowed, false)
    assert.equal(isOrganizationStatusAllowed("under_review").allowed, false)
    assert.equal(isOrganizationStatusAllowed("additional_info_required").allowed, false)
    assert.equal(isOrganizationStatusAllowed("rejected").allowed, false)
    assert.equal(isOrganizationStatusAllowed("suspended").allowed, false)
    assert.equal(isOrganizationStatusAllowed("revoked").allowed, false)
    assert.equal(isOrganizationStatusAllowed("approved").allowed, false)
    assert.equal(isOrganizationStatusAllowed("verified").allowed, true)
  })
})

describe("Phase 2 privacy, field allowlist & mass-assignment prevention", () => {
  it("enforces student discovery privacy and hides private contact info unless allowed", () => {
    const privateStudent = {
      isOpenToWork: true,
      privacySettings: { allowRecruiterDiscovery: false },
    }
    assert.equal(evaluateStudentDiscoveryAccess(privateStudent, { isOwnApplicant: false }).allowed, false)
    // Own applicants remain accessible to the recruiting org with contact info
    const ownApp = evaluateStudentDiscoveryAccess(privateStudent, { isOwnApplicant: true })
    assert.equal(ownApp.allowed, true)
    assert.equal(ownApp.canViewPrivateContact, true)

    const discoverableNoContact = {
      isOpenToWork: true,
      privacySettings: { allowRecruiterDiscovery: true, showContactToRecruiters: false },
    }
    const disc = evaluateStudentDiscoveryAccess(discoverableNoContact, { isOwnApplicant: false })
    assert.equal(disc.allowed, true)
    assert.equal(disc.canViewPrivateContact, false)

    const suspended = { accountStatus: "suspended", isOpenToWork: true }
    assert.equal(evaluateStudentDiscoveryAccess(suspended, { isOwnApplicant: true }).allowed, false)
  })

  it("strips protected fields against mass-assignment attacks", () => {
    const { updates, rejectedProtected } = sanitizeClientUpdate(
      {
        name: "Alice",
        role: "admin",
        collegeId: "COL-FAKE",
        companyId: "CMP-FAKE",
        verificationStatus: "verified",
        accountStatus: "active",
        stats: { totalProblems: 9999 },
        readinessScore: 100,
        sessionSeq: 99,
      },
      ["name", "bio"],
    )
    assert.deepEqual(updates, { name: "Alice" })
    assert.ok(rejectedProtected.includes("role"))
    assert.ok(rejectedProtected.includes("collegeId"))
    assert.ok(rejectedProtected.includes("verificationStatus"))
    assert.ok(rejectedProtected.includes("stats"))
    assert.ok(rejectedProtected.includes("readinessScore"))
  })

  it("returns explicit allowlist for recruiter student view without base64 resumes or secrets", () => {
    const rawStudent = {
      _id: "stu-1",
      name: "Bob",
      email: "bob@private.edu",
      phone: "9999999999",
      password: "$2b$12$secret",
      sessionSeq: 5,
      resumeFile: { fileName: "bob.pdf", dataUri: "data:application/pdf;base64,AAA" },
      resumeUrl: "https://example.com/bob.pdf",
      skills: ["TypeScript"],
    }
    const hidden = sanitizeRecruiterStudentView(rawStudent, {
      canViewPrivateContact: false,
      platformSnapshots: {},
      latestSync: null,
    })
    assert.equal(hidden.email, null)
    assert.equal(hidden.phone, null)
    assert.equal(hidden.resumeUrl, null)
    assert.equal(hidden.resumeFilename, null)
    assert.equal("password" in hidden, false)
    assert.equal("sessionSeq" in hidden, false)
    assert.equal("resumeFile" in hidden, false)

    const shown = sanitizeRecruiterStudentView(rawStudent, {
      canViewPrivateContact: true,
      platformSnapshots: {},
      latestSync: null,
    })
    assert.equal(shown.email, "bob@private.edu")
    assert.equal(shown.resumeUrl, "https://example.com/bob.pdf")
    assert.equal("resumeFile" in shown, false)
  })

  it("validates URLs, status transitions, and Content-Disposition filenames", () => {
    assert.equal(isSafeHttpUrl("https://example.com/resume.pdf"), true)
    assert.equal(isSafeHttpUrl("javascript:alert(1)"), false)
    assert.equal(isSafeHttpUrl("data:text/html,<script>"), false)
    assert.equal(sanitizeSafeFilename('../../evil"\r\n.pdf'), ".._.._evil___.pdf")
    assert.equal(isValidJobApplicationStatus("shortlisted"), true)
    assert.equal(isValidJobApplicationStatus("super_hacked_status"), false)
    assert.equal(isValidDriveStatus("completed"), true)
    assert.equal(isValidDriveStatus("hacked"), false)
  })
})

describe("Phase 2 static route-hardening verification", () => {
  it("confirms critical BOLA, mass-assignment, privacy, and audit fixes are wired in routes", () => {
    assert.ok(read("app/api/college/profile/route.ts").includes("college_code_change_blocked"))
    assert.ok(read("app/api/recruiter/students/[id]/route.ts").includes("sanitizeRecruiterStudentView"))
    assert.ok(read("app/api/recruiter/students/[id]/route.ts").includes("evaluateStudentDiscoveryAccess"))
    assert.ok(read("app/api/recruiter/search/route.ts").includes("evaluateStudentDiscoveryAccess"))
    assert.ok(read("app/api/recruiter/jobs/[id]/route.ts").includes("sanitizeClientUpdate"))
    assert.ok(read("app/api/recruiter/jobs/[id]/applicants/route.ts").includes("isValidJobApplicationStatus"))
    assert.ok(read("app/api/ecosystem/connections/route.ts").includes("caller_not_party_to_connection"))
    assert.ok(read("app/api/ecosystem/connections/route.ts").includes("driveApprovalFilter"))
    assert.ok(read("app/api/ecosystem/outcomes/route.ts").includes("canCollegeAccessStudent"))
    assert.ok(read("app/api/ecosystem/outcomes/route.ts").includes("outcome_unrelated_student_denied"))
    assert.ok(read("app/api/drives/[id]/apply/route.ts").includes("allowedCollegeCodes"))
    assert.ok(read("app/api/drives/[id]/route.ts").includes("isValidDriveStatus"))
    assert.ok(read("app/api/college/students/[id]/resume/route.ts").includes("student_resume_viewed"))
    assert.ok(read("app/api/college/students/[id]/resume/route.ts").includes("canCollegeAccessStudent"))
    assert.ok(read("app/api/student/profile/route.ts").includes("mass_assignment_blocked"))
    assert.ok(read("app/api/student/compare/route.ts").includes("peer-compare:"))
    assert.ok(read("app/api/student/resume-download/route.ts").includes("sanitizeSafeFilename"))
    assert.ok(read("app/api/analytics/route.ts").includes("requireAdmin()"))
    assert.ok(read("app/api/platforms/route.ts").includes("requireAuth()"))
    assert.ok(read("app/api/platforms/search/route.ts").includes("requireAuth()"))
    assert.ok(read("app/api/platforms/verify/route.ts").includes("requireAuth()"))
    assert.ok(read("app/api/drives/[id]/verify/route.ts").includes("requireAdmin()"))
    assert.ok(read("app/api/recruiter/shortlists/[id]/route.ts").includes("sanitizeClientUpdate"))
    assert.ok(read("app/api/admin/verifications/route.ts").includes('"revoked"'))
    assert.ok(read("backend/lib/access-audit.ts").includes("getAccessAuditFailureCount"))
    assert.ok(read("backend/lib/auth-audit.ts").includes("getAuthAuditFailureCount"))
    assert.ok(read("backend/lib/models/ecosystem.ts").includes("getEcosystemAuditFailureCount"))

    // Ensure zero allowLegacyUnset: true bypasses remain anywhere under app/api
    const walk = (d) =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(d, e.name)
        return e.isDirectory() ? walk(full) : e.name === "route.ts" ? [full] : []
      })
    for (const file of walk(path.join(root, "app/api"))) {
      const src = fs.readFileSync(file, "utf8")
      const rel = path.relative(root, file).replace(/\\/g, "/")
      assert.equal(src.includes("allowLegacyUnset: true"), false, `Legacy verification bypass found in ${rel}`)
    }
  })
})
