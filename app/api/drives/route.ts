/**
 * /api/drives
 * POST creates a drive — goes live immediately (status=active, no review needed)
 * GET - list drives (admin: all, recruiter: own, student: eligible)
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth, requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { enforceResourceBudget } from "@/backend/lib/api-security-policy"
import { sanitizeIdempotencyKey, beginIdempotentOperation, completeIdempotentOperation } from "@/backend/lib/idempotency"
import { getCanonicalRoleFamily, isAdminRole } from "@/backend/lib/access-control"
import { DriveModel } from "@/backend/lib/models/drive"
import { notifyCollegeStudents, notifyCollegesByCodes } from "@/backend/lib/college-notify"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"
import { getMissingRecruiterProfileFields } from "@/shared/recruiter-profile-guard"
import { isDatabaseAvailable } from "@/backend/lib/database"

export async function GET(req: Request) {
  try {
    const { user, userId, response } = await requireAuth()
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ drives: [] })

    let drives: any[]
    const family = getCanonicalRoleFamily(user.role)
    if (isAdminRole(user.role)) {
      drives = await DriveModel.findAll()
    } else if (family === "recruiter") {
      const companyId = (user as any).companyId
      drives = await DriveModel.findAll(
        companyId ? { $or: [{ recruiterId: userId }, { companyId }] } : { recruiterId: userId },
      )
    } else if (family === "student") {
      const u = user as any
      drives = await DriveModel.findEligibleFor({
        graduationYear: u.graduationYear,
        degree: u.degree,
        branch: u.branch,
        skills: u.skills,
        collegeCode: u.collegeCode,
      })
    } else if (family === "college") {
      const u = user as any
      const collegeOr: any[] = [{ recruiterId: userId }]
      if (u.collegeId) collegeOr.push({ collegeId: u.collegeId })
      if (u.collegeCode) collegeOr.push({ "eligibility.collegeCodes": u.collegeCode })
      drives = await DriveModel.findAll({
        $or: collegeOr,
        status: { $ne: "cancelled" },
      })
    } else {
      drives = []
    }

    // Strip embedded applicants list from drives the caller does not own
    const safeDrives = drives.map((d) => {
      if (isDriveOwnerOrAdmin(user, d)) return d
      const { applicants, ...rest } = d
      return rest
    })

    return NextResponse.json({ drives: safeDrives })
  } catch (error) {
    console.error("Drives GET error:", error)
    return NextResponse.json({ error: "Failed to fetch drives" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const flagRes = requireFeatureEnabled("job_publishing")
  if (flagRes) return flagRes
  try {
    const { user, userId, response } = await requireRole(["recruiter", "college"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const driveBudget = await enforceResourceBudget({
      action: "drive-create",
      category: "job_or_drive_create",
      userId,
      userRole: String(user.role ?? "recruiter"),
      orgId: (user as any).companyId ?? (user as any).collegeId ?? null,
      dailyOrgLimit: 50,
    })
    if (!driveBudget.allowed && driveBudget.response) return driveBudget.response

    if (getCanonicalRoleFamily(user.role) === "college") {
      const orgCheck = await requireVerifiedOrganization(user, "college")
      if (orgCheck) return orgCheck
      const missingProfile = getMissingCollegeProfileFields(user as any)
      if (missingProfile.length > 0) {
        return NextResponse.json(
          {
            error: `Complete your college profile before creating a campus drive. Missing: ${missingProfile.join(", ")}.`,
            code: "COLLEGE_PROFILE_INCOMPLETE",
            missingFields: missingProfile,
          },
          { status: 403 },
        )
      }
    } else if (getCanonicalRoleFamily(user.role) === "recruiter") {
      const orgCheck = await requireVerifiedOrganization(user, "company")
      if (orgCheck) return orgCheck
      const missingProfile = getMissingRecruiterProfileFields(user as any)
      if (missingProfile.length > 0) {
        return NextResponse.json(
          {
            error: `Complete your company profile before creating a hiring drive. Missing: ${missingProfile.join(", ")}.`,
            code: "RECRUITER_PROFILE_INCOMPLETE",
            missingFields: missingProfile,
          },
          { status: 403 },
        )
      }
    }

    const body = await req.json()
    const idemKey = sanitizeIdempotencyKey(req.headers.get("idempotency-key"))
    let idemRecordId: string | undefined
    if (idemKey) {
      const idem = await beginIdempotentOperation({
        actorId: userId,
        operation: "drive_create",
        key: idemKey,
        payload: { title: body?.title, type: body?.type, location: body?.location },
      })
      if (idem.conflict) return NextResponse.json({ error: "Idempotency key conflict." }, { status: 409 })
      if (!idem.proceed) return NextResponse.json(idem.cachedBody ?? { success: true }, { status: idem.cachedStatus ?? 201 })
      idemRecordId = idem.recordId
    }
    const {
      title, type, description, location, salary, openPositions,
      hiringTimeline, applicationDeadline, assessmentDate, resultDate,
      joiningDate, selectionProcess, eligibility, status: requestedStatus,
    } = body

    if (!title || !type || !description || !location) {
      return NextResponse.json({ error: "title, type, description and location are required" }, { status: 400 })
    }

    const ALLOWED_INITIAL_STATUSES = new Set(["draft", "scheduled", "applications_open", "active"])
    const initialStatus = ALLOWED_INITIAL_STATUSES.has(String(requestedStatus ?? ""))
      ? String(requestedStatus)
      : "applications_open"
    const normalizedStatus = initialStatus === "applications_open" ? "active" : initialStatus

    const u = user as any
    const normalizedEligibility = { ...(eligibility || {}) }
    if (
      user.role === "college" &&
      u.collegeCode &&
      (!Array.isArray(normalizedEligibility.collegeCodes) || normalizedEligibility.collegeCodes.length === 0)
    ) {
      normalizedEligibility.collegeCodes = [u.collegeCode]
    }

    const drive = await DriveModel.create({
      recruiterId: userId,
      companyId: getCanonicalRoleFamily(user.role) === "recruiter" ? (u.companyId || null) : null,
      collegeId: getCanonicalRoleFamily(user.role) === "college" ? (u.collegeId || null) : null,
      recruiterName: u.name,
      companyName: body.companyName || u.companyName || u.name,
      companyWebsite: u.companyWebsite,
      postedByRole: user.role,
      title,
      type: type || "Full-time",
      description,
      location,
      salary: salary || "Not disclosed",
      openPositions: Number(openPositions) || 1,
      hiringTimeline: hiringTimeline || "",
      applicationDeadline: applicationDeadline || "",
      assessmentDate,
      resultDate,
      joiningDate,
      selectionProcess: Array.isArray(selectionProcess) && selectionProcess.length > 0
        ? selectionProcess
        : ["Online Assessment", "Technical Interview", "HR Interview"],
      eligibility: normalizedEligibility,
      status: normalizedStatus as any,
      statusHistory: [
        {
          status: normalizedStatus as any,
          at: new Date(),
          note: normalizedStatus === "draft" ? "Drive saved as draft" : "Drive created and published",
        },
      ],
    })

    // Notify targeted colleges & eligible students when a drive is published (active or scheduled)
    if (normalizedStatus === "active" || normalizedStatus === "scheduled") {
      try {
        const targetCodes: string[] = Array.isArray(normalizedEligibility.collegeCodes)
          ? normalizedEligibility.collegeCodes.map((c: any) => String(c).trim().toUpperCase()).filter(Boolean)
          : []
        if (targetCodes.length > 0) {
          if (user.role === "recruiter") {
            await notifyCollegesByCodes({
              collegeCodes: targetCodes,
              type: "job_match",
              title: `New Campus Drive: ${title}`,
              message: `${drive.companyName} created a ${type} drive targeting your college (${openPositions || 1} opening${Number(openPositions) === 1 ? "" : "s"}).`,
              href: "/college/drives",
            })
          }
          for (const cc of targetCodes) {
            await notifyCollegeStudents({
              collegeCode: cc,
              type: "job_match",
              title: `Hiring Drive: ${title}`,
              message: `${drive.companyName} posted a ${type} drive (${location})${applicationDeadline ? ` · Apply before ${applicationDeadline}` : ""}.`,
              href: "/student/jobs",
              branches: Array.isArray(normalizedEligibility.branches) ? normalizedEligibility.branches : [],
              years: Array.isArray(normalizedEligibility.graduationYears) ? normalizedEligibility.graduationYears : [],
              minCGPA: Number(normalizedEligibility.minCGPA ?? 0),
            })
          }
        }
      } catch (notifyErr) {
        console.error("Drive POST notification error:", notifyErr)
      }
    }

    const driveResBody = { drive }
    await completeIdempotentOperation(idemRecordId, 201, driveResBody)
    return NextResponse.json(driveResBody, { status: 201 })
  } catch (error) {
    console.error("Drives POST error:", error)
    return NextResponse.json({ error: "Failed to create drive" }, { status: 500 })
  }
}
