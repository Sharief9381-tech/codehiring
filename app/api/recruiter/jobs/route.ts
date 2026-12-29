/**
 * Recruiter jobs API
 * GET  /api/recruiter/jobs  - list jobs posted by the logged-in recruiter
 * POST /api/recruiter/jobs  - create a new job posting
 */
import { NextResponse } from "next/server"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { enforceResourceBudget } from "@/backend/lib/api-security-policy"
import { sanitizeIdempotencyKey, beginIdempotentOperation, completeIdempotentOperation } from "@/backend/lib/idempotency"
import { JobModel } from "@/backend/lib/models/job"
import { NotificationModel } from "@/backend/lib/models/notification"
import { notifyCollegesByCodes } from "@/backend/lib/college-notify"
import { getMissingRecruiterProfileFields } from "@/shared/recruiter-profile-guard"
import { evaluateRecruitmentSafety } from "@/backend/lib/recruitment-safety"
import { recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["recruiter"])
    if (_authRes) return _authRes

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ jobs: [] })
    }

    const jobs = await JobModel.findAll({ recruiterId: user._id?.toString() })
    return NextResponse.json({ jobs })
  } catch (error) {
    console.error("GET /api/recruiter/jobs error:", error)
    return NextResponse.json({ jobs: [] })
  }
}

export async function POST(request: Request) {
  const flagRes = requireFeatureEnabled("job_publishing")
  if (flagRes) return flagRes
  try {
    const { user: user, userId, response: _authRes } = await requireRole(["recruiter"])
    if (_authRes) return _authRes

    const recruiter = user as any
    const orgCheck = await requireVerifiedOrganization(recruiter, "company")
    if (orgCheck) return orgCheck
    const budget = await enforceResourceBudget({
      action: "recruiter-job-create",
      category: "job_or_drive_create",
      userId,
      userRole: String(recruiter.role ?? "recruiter"),
      orgId: recruiter.companyId ?? null,
      dailyOrgLimit: 50,
    })
    if (!budget.allowed && budget.response) return budget.response
    const missingProfile = getMissingRecruiterProfileFields(recruiter)
    if (missingProfile.length > 0) {
      return NextResponse.json(
        {
          error: `Complete your company profile before posting jobs. Missing: ${missingProfile.join(", ")}.`,
          code: "RECRUITER_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }
    const body = await request.json()
    const idemKey = sanitizeIdempotencyKey(request.headers.get("idempotency-key"))
    let idemRecordId: string | undefined
    if (idemKey) {
      const idem = await beginIdempotentOperation({
        actorId: userId,
        operation: "recruiter_job_create",
        key: idemKey,
        payload: { title: body?.title, type: body?.type, location: body?.location },
      })
      if (idem.conflict) return NextResponse.json({ error: "Idempotency key conflict." }, { status: 409 })
      if (!idem.proceed) return NextResponse.json(idem.cachedBody ?? { success: true }, { status: idem.cachedStatus ?? 201 })
      idemRecordId = idem.recordId
    }
    const {
      title, type, location, salary, description,
      skills, deadline, minProblems, minRating, minCGPA,
      status = "active",
      allowedBranches, allowedGradYears, allowedDegrees,
      allowedCollegeCodes,
    } = body

    if (!title || !type || !location || !description) {
      return NextResponse.json(
        { error: "title, type, location, and description are required" },
        { status: 400 }
      )
    }

    const normalizedCollegeCodes = allowedCollegeCodes
      ? (Array.isArray(allowedCollegeCodes)
          ? allowedCollegeCodes
          : String(allowedCollegeCodes).split(","))
          .map((s: string) => String(s).trim().toUpperCase())
          .filter(Boolean)
      : []

    const safetyCheck = evaluateRecruitmentSafety(`${title}\n${description}`)
    const effectiveStatus = safetyCheck.requiresManualReview ? "pending_review" : status

    const jobData = {
      recruiterId: recruiter._id?.toString() ?? "",
      companyId: recruiter.companyId || null,
      recruiterName: recruiter.name,
      companyName: body.companyName || recruiter.companyName || "",
      companyWebsite: recruiter.companyWebsite ?? "",
      postedByRole: "recruiter" as const,
      allowedCollegeCodes: normalizedCollegeCodes,
      title,
      type,
      location,
      salary: salary || "Not specified",
      description,
      skills: Array.isArray(skills)
        ? skills
        : (skills as string || "").split(",").map((s: string) => s.trim()).filter(Boolean),
      deadline: deadline || undefined,
      minProblems: minProblems ? Number(minProblems) : 0,
      minRating: minRating ? Number(minRating) : 0,
      minCGPA: minCGPA ? Number(minCGPA) : 0,
      allowedBranches: allowedBranches
        ? (Array.isArray(allowedBranches) ? allowedBranches : String(allowedBranches).split(",").map((s: string) => s.trim()).filter(Boolean))
        : [],
      allowedGradYears: allowedGradYears
        ? (Array.isArray(allowedGradYears) ? allowedGradYears : String(allowedGradYears).split(",").map((s: string) => Number(s.trim())).filter(Boolean))
        : [],
      allowedDegrees: allowedDegrees
        ? (Array.isArray(allowedDegrees) ? allowedDegrees : String(allowedDegrees).split(",").map((s: string) => s.trim()).filter(Boolean))
        : [],
      status: effectiveStatus,
      moderationOutcome: safetyCheck.outcome,
      safetyWarning: safetyCheck.warningText,
    }

    if (safetyCheck.requiresManualReview) {
      await recordSecurityEvent({
        userId,
        actorRole: String(recruiter.role ?? "recruiter"),
        eventType: "job_flagged_manual_review",
        severity: "high",
        summary: `Job "${String(title).slice(0, 80)}" held for recruitment safety review.`,
        createAlert: true,
      })
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const job = await JobModel.create(jobData)

    // Notify eligible students when a job is published as active
    if (jobData.status === "active") {
      try {
        const db = await getDatabase()
        const studentQuery: Record<string, any> = { role: "student" }
        if (jobData.allowedCollegeCodes.length > 0) {
          studentQuery.collegeCode = { $in: jobData.allowedCollegeCodes }
        }
        const students = await db
          .collection("users")
          .find(studentQuery, { projection: { _id: 1, branch: 1, graduationYear: 1 } })
          .limit(500)
          .toArray()

        const branchSet = new Set(jobData.allowedBranches.map((b: string) => b.toLowerCase()))
        const yearSet = new Set(jobData.allowedGradYears.map((y: number) => Number(y)))

        const eligible = students.filter((s: any) => {
          if (branchSet.size > 0 && !branchSet.has(String(s?.branch ?? "").trim().toLowerCase())) return false
          if (yearSet.size > 0 && !yearSet.has(Number(s?.graduationYear ?? 0))) return false
          return true
        })

        if (eligible.length > 0) {
          await NotificationModel.createMany(
            eligible.map((s: any) => ({
              userId: String(s._id),
              type: "job_match" as const,
              title: `New role: ${jobData.title}`,
              message: `${jobData.companyName || "A recruiter"} posted a ${jobData.type} opportunity${jobData.location ? ` in ${jobData.location}` : ""}.`,
              href: "/student/jobs",
            })),
          )
        }

        // Notify targeted colleges (when partner college codes are specified)
        if (jobData.allowedCollegeCodes.length > 0) {
          await notifyCollegesByCodes({
            collegeCodes: jobData.allowedCollegeCodes,
            type: "job_match",
            title: `Recruiter Job Posted: ${jobData.title}`,
            message: `${jobData.companyName || "A recruiter"} opened a ${jobData.type} role targeting your college.`,
            href: "/college/drives",
          })
        }
      } catch (notifyErr) {
        console.error("Job notification fan-out error:", notifyErr)
      }
    }

    const resBody = { success: true, job }
    await completeIdempotentOperation(idemRecordId, 201, resBody)
    return NextResponse.json(resBody, { status: 201 })
  } catch (error) {
    console.error("POST /api/recruiter/jobs error:", error)
    return NextResponse.json({ error: "Failed to create job posting" }, { status: 500 })
  }
}
