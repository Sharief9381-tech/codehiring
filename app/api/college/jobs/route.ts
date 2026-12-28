/**
 * College jobs API
 * GET  /api/college/jobs  - list jobs posted by the logged-in college
 * POST /api/college/jobs  - create a new on-campus job/drive
 */
import { NextResponse } from "next/server"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { JobModel } from "@/backend/lib/models/job"
import { notifyCollegeStudents } from "@/backend/lib/college-notify"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"
import { isDatabaseAvailable } from "@/backend/lib/database"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ jobs: [] })
    }

    const jobs = await JobModel.findAll({ recruiterId: user._id?.toString() })
    return NextResponse.json({ jobs })
  } catch (error) {
    console.error("GET /api/college/jobs error:", error)
    return NextResponse.json({ jobs: [] })
  }
}

export async function POST(request: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    const college = user as any
    const orgCheck = await requireVerifiedOrganization(college, "college", { allowLegacyUnset: true })
    if (orgCheck) return orgCheck
    const missingProfile = getMissingCollegeProfileFields(college)
    if (missingProfile.length > 0) {
      return NextResponse.json(
        {
          error: `Complete your college profile before posting jobs. Missing: ${missingProfile.join(", ")}.`,
          code: "COLLEGE_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }
    const body = await request.json()
    const {
      title, type, location, salary, description,
      skills, deadline, minProblems, minRating, minCGPA,
      status = "active",
      applyUrl = "",
      allowedBranches, allowedGradYears, allowedDegrees,
    } = body

    if (!title || !type || !description) {
      return NextResponse.json(
        { error: "title, type, and description are required" },
        { status: 400 }
      )
    }

    const collegeCode = String(college.collegeCode ?? "").trim().toUpperCase()

    const jobData = {
      recruiterId: college._id?.toString() ?? "",
      collegeId: college.collegeId || null,
      recruiterName: college.name,
      companyName: college.collegeName ?? college.name,
      companyWebsite: college.website ?? "",
      applyUrl: applyUrl || undefined,
      postedByRole: "college" as const,
      collegeCode,
      title,
      type,
      location: location || college.location || "On Campus",
      salary: salary || "Not disclosed",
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
      status,
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const job = await JobModel.create(jobData)

    // Notify eligible college students when an on-campus job/drive is published
    if (jobData.status === "active" && collegeCode) {
      try {
        await notifyCollegeStudents({
          collegeCode,
          type: "job_match",
          title: `Campus Opportunity: ${jobData.title}`,
          message: `${jobData.companyName} posted a ${jobData.type} role${jobData.location ? ` (${jobData.location})` : ""}${jobData.deadline ? ` · Apply before ${jobData.deadline}` : ""}.`,
          href: "/student/jobs",
          branches: jobData.allowedBranches,
          years: jobData.allowedGradYears,
          minCGPA: jobData.minCGPA,
        })
      } catch (notifyErr) {
        console.error("College job notification error:", notifyErr)
      }
    }

    return NextResponse.json({ success: true, job }, { status: 201 })
  } catch (error) {
    console.error("POST /api/college/jobs error:", error)
    return NextResponse.json({ error: "Failed to create job posting" }, { status: 500 })
  }
}
