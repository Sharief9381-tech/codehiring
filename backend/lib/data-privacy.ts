/**
 * Phase 3 Student Data Classification & Role-Based Field Allowlist Serializer.
 * Pure module (zero Next.js or MongoDB imports) — directly unit-testable with node:test.
 */

function isSafeHttpUrl(raw: unknown): boolean {
  if (typeof raw !== "string") return false
  const s = raw.trim()
  if (!s) return true
  try {
    const u = new URL(s)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}

export type DataClassification = "public" | "restricted" | "confidential"

export const STUDENT_DATA_CLASSIFICATION: Readonly<Record<string, DataClassification>> = {
  // Public (only when student enables public visibility)
  name: "public",
  branch: "public",
  degree: "public",
  graduationYear: "public",
  skills: "public",
  isOpenToWork: "public",
  linkedinUrl: "public",
  githubUrl: "public",
  portfolioUrl: "public",

  // Restricted (only authorized college / recruiter relationships / consenting peers)
  collegeId: "restricted",
  collegeCode: "restricted",
  collegeName: "restricted",
  cgpa: "restricted",
  backlogs: "restricted",
  rollNumber: "restricted",
  projects: "restricted",
  experience: "restricted",
  certifications: "restricted",
  linkedPlatforms: "restricted",
  placementStatus: "restricted",
  packageLpa: "restricted",

  // Confidential (owner or explicit authorized applicant workflow ONLY; NEVER public/peer)
  email: "confidential",
  phone: "confidential",
  location: "confidential",
  resumeFile: "confidential",
  resumeUrl: "confidential",
  password: "confidential",
  resetTokenHash: "confidential",
  emailVerificationTokenHash: "confidential",
  otpHash: "confidential",
  sessionSeq: "confidential",
}

export type ViewerRole = "public" | "peer" | "recruiter" | "college" | "self" | "admin"

export function isStudentPubliclyVisible(student: Record<string, any> | null | undefined): boolean {
  if (!student) return false
  if (student.accountStatus === "suspended" || student.accountStatus === "deleted" || student.verificationStatus === "suspended") {
    return false
  }
  // PRIVACY BY DEFAULT: missing, null, or non-boolean values evaluate to DENIED
  return student.privacySettings?.allowPublicProfile === true
}

export function isPeerComparisonAllowed(
  student: Record<string, any> | null | undefined,
  sameCollege: boolean,
): boolean {
  if (!student) return false
  if (student.accountStatus === "suspended" || student.accountStatus === "deleted" || student.verificationStatus === "suspended") {
    return false
  }
  const p = student.privacySettings
  if (!p || typeof p !== "object") return false
  // Explicit opt-in required (missing/null/invalid -> denied)
  if (p.allowPeerComparison !== true) return false
  if (student.showInCompare === false) return false
  if (!sameCollege && p.allowCrossCollegeComparison !== true) return false
  return true
}

/**
 * Serializes a student document strictly according to the viewer's role & consent state.
 * Never returns auth secrets, password hashes, OTPs, reset tokens, or raw email prefixes.
 */
export function serializeStudentForRole(
  student: Record<string, any>,
  viewerRole: ViewerRole,
  options: { canViewPrivateContact?: boolean; verifiedCollege?: boolean } = {},
): Record<string, any> | null {
  if (!student) return null

  if (viewerRole === "public") {
    if (!isStudentPubliclyVisible(student)) return null
    return {
      _id: student._id?.toString?.() ?? "",
      name: student.name || "Student",
      branch: student.branch ?? "",
      graduationYear: student.graduationYear ?? null,
      skills: Array.isArray(student.skills) ? student.skills.filter((s: unknown) => typeof s === "string").slice(0, 25) : [],
      isOpenToWork: Boolean(student.isOpenToWork),
      linkedinUrl: isSafeHttpUrl(student.linkedinUrl) ? (student.linkedinUrl || null) : null,
      stats: {
        totalProblems: Number(student.stats?.totalProblems ?? 0),
        githubContributions: Number(student.stats?.githubContributions ?? 0),
        contestsParticipated: Number(student.stats?.contestsParticipated ?? 0),
      },
    }
  }

  if (viewerRole === "peer") {
    if (!isPeerComparisonAllowed(student, options.verifiedCollege !== false)) return null
    return {
      id: student._id?.toString?.() ?? "",
      name: student.name || "Student",
      branch: student.branch ?? "",
      degree: student.degree ?? "",
      graduationYear: student.graduationYear ?? null,
      skills: Array.isArray(student.skills) ? student.skills.filter((s: unknown) => typeof s === "string").slice(0, 30) : [],
    }
  }

  if (viewerRole === "admin") {
    return {
      _id: student._id?.toString?.() ?? "",
      name: student.name || "",
      role: student.role || "student",
      collegeId: student.collegeId ?? null,
      collegeMembershipStatus: student.collegeMembershipStatus ?? null,
      accountStatus: student.accountStatus ?? "active",
      verificationStatus: student.verificationStatus ?? null,
      createdAt: student.createdAt ?? null,
    }
  }

  if (viewerRole === "recruiter") {
    const showContact = Boolean(options.canViewPrivateContact)
    return {
      _id: student._id?.toString?.() ?? "",
      name: student.name || "Candidate",
      college: student.collegeName ?? "",
      collegeVerified: Boolean(options.verifiedCollege ?? student.collegeMembershipStatus === "verified"),
      branch: student.branch ?? "",
      degree: student.degree ?? "",
      graduationYear: student.graduationYear ?? null,
      skills: Array.isArray(student.skills) ? student.skills : [],
      isOpenToWork: Boolean(student.isOpenToWork),
      email: showContact ? (student.email ?? null) : null,
      phone: showContact ? (student.phone ?? null) : null,
      resumeUrl: showContact && isSafeHttpUrl(student.resumeUrl) ? (student.resumeUrl || null) : null,
      projects: Array.isArray(student.projects) ? student.projects : [],
      experience: Array.isArray(student.experience) ? student.experience : [],
      certifications: Array.isArray(student.certifications) ? student.certifications : [],
    }
  }

  if (viewerRole === "college") {
    return {
      _id: student._id?.toString?.() ?? "",
      name: student.name || "",
      email: student.email || "",
      phone: student.phone || "",
      rollNumber: student.rollNumber || "",
      branch: student.branch || "",
      degree: student.degree || "",
      graduationYear: student.graduationYear ?? null,
      cgpa: typeof student.cgpa === "number" ? student.cgpa : null,
      backlogs: typeof student.backlogs === "number" ? student.backlogs : null,
      skills: Array.isArray(student.skills) ? student.skills : [],
      placementStatus: student.placementStatus || "searching",
      packageLpa: typeof student.packageLpa === "number" ? student.packageLpa : null,
      hasResume: Boolean(student.resumeFile?.fileName || student.resumeUrl),
    }
  }

  // self
  return {
    _id: student._id?.toString?.() ?? "",
    name: student.name || "",
    email: student.email || "",
    phone: student.phone || "",
    location: student.location || "",
    bio: student.bio || "",
    collegeId: student.collegeId ?? null,
    collegeCode: student.collegeCode ?? "",
    collegeName: student.collegeName ?? "",
    collegeMembershipStatus: student.collegeMembershipStatus ?? null,
    rollNumber: student.rollNumber || "",
    branch: student.branch || "",
    degree: student.degree || "",
    graduationYear: student.graduationYear ?? null,
    cgpa: typeof student.cgpa === "number" ? student.cgpa : null,
    skills: Array.isArray(student.skills) ? student.skills : [],
    isOpenToWork: Boolean(student.isOpenToWork),
    showInCompare: student.showInCompare !== false,
    privacySettings: student.privacySettings ?? {},
    linkedinUrl: isSafeHttpUrl(student.linkedinUrl) ? (student.linkedinUrl || null) : null,
    githubUrl: isSafeHttpUrl(student.githubUrl) ? (student.githubUrl || null) : null,
    portfolioUrl: isSafeHttpUrl(student.portfolioUrl) ? (student.portfolioUrl || null) : null,
    resumeUrl: isSafeHttpUrl(student.resumeUrl) ? (student.resumeUrl || null) : null,
  }
}
