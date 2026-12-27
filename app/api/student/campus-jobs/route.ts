/**
 * GET /api/student/campus-jobs
 * Returns active jobs split into:
 *   - onCampus:  posted by colleges (postedByRole === "college")
 *   - offCampus: posted by recruiters (postedByRole === "recruiter")
 * Filtered to only jobs the student is eligible for.
 */
import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { JobModel } from "@/backend/lib/models/job"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { isOpportunityExpired } from "@/shared/student-metrics"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ onCampus: [], offCampus: [] })
    }

    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const student = ObjectId.isValid(String(user._id ?? ""))
      ? await UserModel.findById(user._id as string)
      : user
    if (!student) return NextResponse.json({ onCampus: [], offCampus: [] })

    const collegeCode = String((student as any).collegeCode || "").trim().toUpperCase()
    const rawJobs = await JobModel.findAll({ status: "active" })
    const nowMs = Date.now()
    const allJobs = rawJobs.filter((j: any) => !isOpportunityExpired(j.deadline, j.status, nowMs))

    // On-campus: posted by a college, matching the student's exact college code
    const onCampus = allJobs
      .filter((j: any) => {
        if (j.postedByRole !== "college") return false
        const jobCollegeCode = String(j.collegeCode || "").trim().toUpperCase()
        if (!jobCollegeCode) return true
        return Boolean(collegeCode) && jobCollegeCode === collegeCode
      })
      .map(({ applicants: _removed, ...safe }: any) => safe)

    // Off-campus: posted by recruiters (respecting optional allowedCollegeCodes targeting)
    const offCampus = allJobs
      .filter((j: any) => {
        const isRecruiter = j.postedByRole === "recruiter" || (!j.postedByRole && j.recruiterId)
        if (!isRecruiter) return false
        const allowedColleges: string[] = Array.isArray(j.allowedCollegeCodes)
          ? j.allowedCollegeCodes.map((c: string) => String(c).trim().toUpperCase()).filter(Boolean)
          : []
        if (allowedColleges.length > 0) {
          return Boolean(collegeCode) && allowedColleges.includes(collegeCode)
        }
        return true
      })
      .map(({ applicants: _removed, ...safe }: any) => safe)

    // Fetch college info + announcements for the student
    let collegeInfo: any = null
    let announcements: any[] = []
    if (collegeCode) {
      try {
        const db = await import("@/backend/lib/database").then(m => m.getDatabase())
        const college = await db.collection("users").findOne(
          { role: "college", collegeCode },
          {
            projection: {
              collegeName: 1,
              name: 1,
              collegeCode: 1,
              location: 1,
              placementOfficerName: 1,
              placementOfficerEmail: 1,
            },
          },
        )
        if (college) {
          collegeInfo = {
            name: college.collegeName ?? college.name,
            code: college.collegeCode,
            location: college.location,
            tpoName: college.placementOfficerName,
            tpoEmail: college.placementOfficerEmail,
          }
          // Fetch recent announcements from the college's announcement collection
          const annDocs = await db.collection("announcements")
            .find({ collegeCode, $or: [{ audience: "all" }, { branch: (student as any).branch }] })
            .sort({ createdAt: -1 })
            .limit(5)
            .toArray()
          announcements = annDocs.map((a: any) => ({
            id: a._id?.toString(),
            title: a.title,
            message: a.message,
            type: a.type ?? "general",
            createdAt: a.createdAt,
          }))
        }
      } catch { /* non-fatal */ }
    }

    return NextResponse.json({ onCampus, offCampus, collegeInfo, announcements })
  } catch (error) {
    console.error("GET /api/student/campus-jobs error:", error)
    return NextResponse.json({ onCampus: [], offCampus: [] })
  }
}
