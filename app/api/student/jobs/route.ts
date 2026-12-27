/**
 * Student jobs API
 * GET /api/student/jobs?skills=Python,Java&problems=150&rating=1400&platforms=3&openToWork=true
 *
 * Returns ONLY jobs the student is eligible for (meets ALL recruiter requirements).
 * Sorted by match score descending.
 */
import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { JobModel } from "@/backend/lib/models/job"
import { matchJobsToStudent } from "@/backend/lib/services/job-matcher"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { computeSolvedMetrics, isOpportunityExpired } from "@/shared/student-metrics"

function getStudentStats(student: any) {
  const solved = computeSolvedMetrics(student?.linkedPlatforms)
  let rating = 0
  Object.entries(student.linkedPlatforms || {}).forEach(([pid, data]: [string, any]) => {
    if (!data?.stats || pid === "github") return
    const s = data.stats
    const r = Math.max(s.rating || 0, s.currentRating || 0, s.highestRating || 0, s.contestRating || 0)
    if (r > rating) rating = r
  })
  return { totalProblems: solved.totalReportedProblems ?? 0, rating }
}

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const { user, userId, response } = await requireRole(["student"])
  if (response) return response
  try {
    const { searchParams } = new URL(request.url)

    let totalProblems = Number(searchParams.get("problems") || 0)
    let rating = Number(searchParams.get("rating") || 0)
    let skills: string[] = []
    let platformCount = Number(searchParams.get("platforms") || 0)
    let isOpenToWork = searchParams.get("openToWork") !== "false"
    let minCGPA = 0
    let student: any = null

    try {
      if (ObjectId.isValid(userId)) {
        student = await UserModel.findById(userId)
      }
      if (student) {
        const realStats = getStudentStats(student)
        totalProblems = realStats.totalProblems
        rating = realStats.rating
        skills = (student as any).skills || []
        platformCount = Object.keys((student as any).linkedPlatforms || {}).filter(
          k => (student as any).linkedPlatforms[k]
        ).length
        isOpenToWork = (student as any).isOpenToWork ?? true
        minCGPA = (student as any).cgpa || 0
      } else {
        const skillsParam = searchParams.get("skills") || ""
        skills = skillsParam ? skillsParam.split(",").map(s => s.trim()).filter(Boolean) : []
      }
    } catch {
      const skillsParam = searchParams.get("skills") || ""
      skills = skillsParam ? skillsParam.split(",").map(s => s.trim()).filter(Boolean) : []
    }
    void user

    const studentProfile = { skills, totalProblems, rating, platformCount, isOpenToWork }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ jobs: [], matchProfile: studentProfile })
    }

    const allJobs = await JobModel.findAll({ status: "active" })

    // -- Eligibility filter: enforce college scoping + recruiter/college criteria ------
    const isRealUser = Boolean(student)
    const studentCollegeCode = String(
      isRealUser
        ? (student as any)?.collegeCode ?? ""
        : searchParams.get("collegeCode") ?? (user as any)?.collegeCode ?? "",
    ).trim().toUpperCase()
    const studentBranch = String(
      isRealUser
        ? (student as any)?.branch ?? ""
        : searchParams.get("branch") ?? (user as any)?.branch ?? "",
    ).trim().toUpperCase()
    const studentGradYear = Number(
      isRealUser
        ? (student as any)?.graduationYear
        : searchParams.get("graduationYear") ?? (user as any)?.graduationYear,
    ) || 0
    const studentDegree = String(
      isRealUser
        ? (student as any)?.degree ?? ""
        : searchParams.get("degree") ?? (user as any)?.degree ?? "",
    ).trim()

    const eligibleJobs = allJobs.filter((job: any) => {
      // College-posted jobs: ONLY visible to students of that exact college
      const jobCollegeCode = String(job.collegeCode ?? "").trim().toUpperCase()
      if (job.postedByRole === "college" && jobCollegeCode) {
        if (!studentCollegeCode || studentCollegeCode !== jobCollegeCode) return false
      }
      // Recruiter-posted jobs with target college restriction
      const allowedColleges: string[] = Array.isArray(job.allowedCollegeCodes)
        ? job.allowedCollegeCodes.map((c: string) => String(c).trim().toUpperCase()).filter(Boolean)
        : []
      if (allowedColleges.length > 0) {
        if (!studentCollegeCode || !allowedColleges.includes(studentCollegeCode)) return false
      }
      // Minimum problems check
      if ((job.minProblems ?? 0) > 0 && totalProblems < (job.minProblems ?? 0)) return false
      // Minimum rating check
      if ((job.minRating ?? 0) > 0 && rating < (job.minRating ?? 0)) return false
      // Minimum CGPA check
      if ((job.minCGPA ?? 0) > 0 && minCGPA < (job.minCGPA ?? 0)) return false
      // Graduation year check
      if ((job.allowedGradYears ?? []).length > 0 && studentGradYear > 0) {
        if (!job.allowedGradYears.includes(studentGradYear)) return false
      }
      // Branch check
      if ((job.allowedBranches ?? []).length > 0 && studentBranch) {
        const allowed = job.allowedBranches.map((b: string) => b.toUpperCase())
        if (!allowed.includes(studentBranch)) return false
      }
      // Degree check
      if ((job.allowedDegrees ?? []).length > 0 && studentDegree) {
        const allowed = job.allowedDegrees.map((d: string) => d.toLowerCase())
        if (!allowed.includes(studentDegree.toLowerCase())) return false
      }
      return true
    })
    // Separate active open opportunities from expired/closed ones (preserving historical records)
    const nowMs = Date.now()
    const openEligibleJobs = eligibleJobs.filter(
      (job: any) => !isOpportunityExpired(job.deadline, job.status, nowMs),
    )
    const closedEligibleJobs = eligibleJobs.filter(
      (job: any) => isOpportunityExpired(job.deadline, job.status, nowMs),
    )

    const sanitizeMatched = (jobList: any[]) =>
      matchJobsToStudent(studentProfile, jobList).map((job: any) => {
        const list = Array.isArray(job.applicants) ? job.applicants : []
        const mine = list.find((a: any) => String(a?.studentId ?? "") === userId)
        const { applicants: _removed, ...safeJob } = job
        return {
          ...safeJob,
          isExpired: isOpportunityExpired(job.deadline, job.status, nowMs),
          hasApplied: Boolean(mine),
          myStatus: mine?.status ?? null,
          myAppliedAt: mine?.appliedAt ?? null,
        }
      })

    const matchedOpen = sanitizeMatched(openEligibleJobs)
    const matchedClosed = sanitizeMatched(closedEligibleJobs)

    return NextResponse.json({
      jobs: matchedOpen,
      closedJobs: matchedClosed,
      matchProfile: studentProfile,
      totalJobs: allJobs.filter((j: any) => !isOpportunityExpired(j.deadline, j.status, nowMs)).length,
      eligibleJobs: openEligibleJobs.length,
      closedCount: closedEligibleJobs.length,
    })
  } catch (error) {
    console.error("GET /api/student/jobs error:", error)
    return NextResponse.json({ jobs: [], error: "Failed to fetch jobs" })
  }
}
