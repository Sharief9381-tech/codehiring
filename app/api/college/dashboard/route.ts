import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import {
  computeStudentProfileCompletion,
  getStudentCodingTotals,
  getStudentPlatformIds,
  normalizeDepartment,
} from "@/shared/college-utils"

function buildSalaryBuckets(packages: number[]): Array<{ range: string; count: number }> {
  if (packages.length === 0) return []
  const buckets = [
    { range: "< 4 LPA", min: 0, max: 4, count: 0 },
    { range: "4–8 LPA", min: 4, max: 8, count: 0 },
    { range: "8–12 LPA", min: 8, max: 12, count: 0 },
    { range: "12–20 LPA", min: 12, max: 20, count: 0 },
    { range: "20+ LPA", min: 20, max: Infinity, count: 0 },
  ]
  for (const pkg of packages) {
    const b = buckets.find((x) => pkg >= x.min && pkg < x.max)
    if (b) b.count++
  }
  return buckets.map(({ range, count }) => ({ range, count }))
}

export async function GET(request: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    const college = user as any
    const collegeName = college.collegeName || college.name || "College"
    const collegeCode = college.collegeCode || ""

    const { searchParams } = new URL(request.url)
    const deptFilter = searchParams.get("department") || "all"
    const batchFilter = searchParams.get("batch") || "all"

    let allStudents: any[] = []
    let activeDrives: any[] = []
    let allDrivesCount = 0
    let announcements: any[] = []

    if (isDatabaseAvailable() && collegeCode) {
      const db = await getDatabase()
      const [studentDocs, driveDocs, jobDocs, annDocs] = await Promise.all([
        UserModel.findAll({ role: "student", collegeCode }),
        db
          .collection("drives")
          .find({
            status: { $ne: "cancelled" },
            $or: [
              { recruiterId: college._id?.toString() },
              { "eligibility.collegeCodes": collegeCode },
            ],
          })
          .sort({ createdAt: -1 })
          .limit(30)
          .toArray(),
        db
          .collection("jobs")
          .find({
            status: "active",
            $or: [{ collegeCode }, { postedByRole: "college", collegeCode }],
          })
          .sort({ createdAt: -1 })
          .limit(20)
          .toArray(),
        db
          .collection("announcements")
          .find({ collegeCode, status: { $ne: "draft" } })
          .sort({ pinned: -1, createdAt: -1 })
          .limit(6)
          .toArray(),
      ])

      allStudents = studentDocs
      allDrivesCount = driveDocs.length + jobDocs.length

      const normalizedDrives = [
        ...driveDocs.map((d: any) => ({
          _id: d._id?.toString(),
          title: d.title,
          companyName: d.companyName || collegeName,
          type: d.type || "Full-time",
          location: d.location || college.location || "On Campus",
          deadline: d.applicationDeadline ?? d.deadline ?? null,
          applications: Array.isArray(d.applicants) ? d.applicants.length : Number(d.applicationCount ?? 0),
          status: d.status || "active",
          source: "drive",
        })),
        ...jobDocs.map((j: any) => ({
          _id: j._id?.toString(),
          title: j.title,
          companyName: j.companyName || collegeName,
          type: j.type || "Full-time",
          location: j.location || college.location || "On Campus",
          deadline: j.deadline ?? null,
          applications: Number(j.applications ?? 0),
          status: j.status || "active",
          source: "job",
        })),
      ]
      activeDrives = normalizedDrives.filter((d) => d.status !== "completed")

      announcements = annDocs.map((a: any) => ({
        _id: a._id?.toString(),
        title: a.title,
        message: a.message,
        type: a.type ?? "general",
        audience: a.audience ?? "all",
        pinned: Boolean(a.pinned),
        createdAt: a.createdAt,
      }))
    }

    // Available filter options (always computed from ALL students in this college)
    const deptSet = new Set<string>()
    const batchSet = new Set<string>()
    for (const s of allStudents) {
      deptSet.add(normalizeDepartment(s.branch))
      if (s.graduationYear) batchSet.add(String(s.graduationYear))
    }
    const availableDepartments = Array.from(deptSet).sort((a, b) => a.localeCompare(b))
    const availableBatches = Array.from(batchSet).sort((a, b) => b.localeCompare(a))

    // Apply institutional filters
    const students = allStudents.filter((s) => {
      if (deptFilter !== "all" && normalizeDepartment(s.branch) !== deptFilter) return false
      if (batchFilter !== "all" && String(s.graduationYear ?? "Unspecified") !== batchFilter) return false
      return true
    })

    const totalStudents = students.length
    const activeStudents = students.filter((s) => getStudentPlatformIds(s).length > 0).length
    const eligibleStudents = students.filter(
      (s) => s.isOpenToWork !== false && s.placementStatus !== "not_eligible",
    ).length

    let placedStudents = 0
    let interviewingStudents = 0
    let searchingStudents = 0
    let incompleteProfileCount = 0
    let lowActivityCount = 0
    let totalProfilePct = 0

    let totalProblems = 0
    let totalContributions = 0
    let totalRating = 0
    let ratedStudentsCount = 0
    let codingStudentsCount = 0

    const recordedPackages: number[] = []
    const companyCounts = new Map<string, number>()
    const departmentStats: Record<string, any> = {}
    const batchStats: Record<string, any> = {}
    const topPerformers: any[] = []
    const needsSupport: any[] = []

    for (const student of students) {
      const dept = normalizeDepartment(student.branch)
      const batchKey = student.graduationYear ? String(student.graduationYear) : "Unspecified"
      const platforms = getStudentPlatformIds(student)
      const coding = getStudentCodingTotals(student)
      const completion = computeStudentProfileCompletion(student)
      totalProfilePct += completion.pct

      const status = student.placementStatus || "searching"
      if (status === "placed") placedStudents++
      else if (status === "interviewing") interviewingStudents++
      else searchingStudents++

      if (!departmentStats[dept]) {
        departmentStats[dept] = {
          name: dept,
          students: 0,
          eligible: 0,
          totalProblems: 0,
          totalContributions: 0,
          totalRating: 0,
          ratedCount: 0,
          placed: 0,
          interviewing: 0,
          searching: 0,
          profilePctSum: 0,
        }
      }
      departmentStats[dept].students++
      departmentStats[dept].profilePctSum += completion.pct
      if (student.isOpenToWork !== false && status !== "not_eligible") {
        departmentStats[dept].eligible++
      }

      if (status === "placed") {
        departmentStats[dept].placed++
        if (typeof student.packageLpa === "number" && student.packageLpa > 0) {
          recordedPackages.push(student.packageLpa)
        }
        if (typeof student.placedCompany === "string" && student.placedCompany.trim()) {
          const name = student.placedCompany.trim()
          companyCounts.set(name, (companyCounts.get(name) ?? 0) + 1)
        }
      } else if (status === "interviewing") {
        departmentStats[dept].interviewing++
      } else {
        departmentStats[dept].searching++
      }

      if (!batchStats[batchKey]) {
        batchStats[batchKey] = {
          batch: batchKey,
          students: 0,
          eligible: 0,
          placed: 0,
          interviewing: 0,
          searching: 0,
          totalProblems: 0,
        }
      }
      batchStats[batchKey].students++
      if (student.isOpenToWork !== false && status !== "not_eligible") batchStats[batchKey].eligible++
      if (status === "placed") batchStats[batchKey].placed++
      else if (status === "interviewing") batchStats[batchKey].interviewing++
      else batchStats[batchKey].searching++
      batchStats[batchKey].totalProblems += coding.totalProblems

      if (platforms.length > 0 || coding.totalProblems > 0) {
        codingStudentsCount++
        totalProblems += coding.totalProblems
        totalContributions += coding.githubContributions
        departmentStats[dept].totalProblems += coding.totalProblems
        departmentStats[dept].totalContributions += coding.githubContributions
        if (coding.currentRating > 0) {
          totalRating += coding.currentRating
          ratedStudentsCount++
          departmentStats[dept].totalRating += coding.currentRating
          departmentStats[dept].ratedCount++
        }
        topPerformers.push({
          id: student._id?.toString(),
          name: student.name,
          rollNumber: student.rollNumber || "Not recorded",
          branch: dept,
          graduationYear: student.graduationYear ?? null,
          totalProblems: coding.totalProblems,
          githubContributions: coding.githubContributions,
          contestsAttended: coding.contestsAttended,
          currentRating: coding.currentRating,
          overallRank: coding.overallRank,
          activityLevel: coding.activityLevel,
          profileCompletionPct: completion.pct,
          placementStatus: status,
        })
      }

      const isIncomplete = completion.pct < 70
      const isLowActivity = platforms.length === 0 || coding.totalProblems < 50
      if (isIncomplete) incompleteProfileCount++
      if (isLowActivity) lowActivityCount++

      if (status !== "placed" && (isIncomplete || isLowActivity)) {
        const reasons: string[] = []
        if (platforms.length === 0) reasons.push("No coding profile linked")
        else if (coding.totalProblems < 50) reasons.push("May benefit from guided practice (<50 solved)")
        if (completion.missing.length > 0) {
          reasons.push(`Missing: ${completion.missing.slice(0, 2).join(", ")}`)
        }
        needsSupport.push({
          id: student._id?.toString(),
          name: student.name,
          rollNumber: student.rollNumber || "Not recorded",
          branch: dept,
          graduationYear: student.graduationYear ?? null,
          totalProblems: coding.totalProblems,
          platforms: platforms.length,
          profileCompletionPct: completion.pct,
          reasons,
          placementStatus: status,
        })
      }
    }

    const departments = Object.values(departmentStats)
      .map((s: any) => ({
        name: s.name,
        students: s.students,
        eligible: s.eligible,
        placed: s.placed,
        interviewing: s.interviewing,
        searching: s.searching,
        avgProblems: s.students > 0 ? Math.round(s.totalProblems / s.students) : 0,
        avgContributions: s.students > 0 ? Math.round(s.totalContributions / s.students) : 0,
        avgRating: s.ratedCount > 0 ? Math.round(s.totalRating / s.ratedCount) : null,
        avgProfileCompletion: s.students > 0 ? Math.round(s.profilePctSum / s.students) : 0,
        placementRate: s.eligible > 0 ? Math.round((s.placed / s.eligible) * 100) : 0,
        placementRateOfTotal: s.students > 0 ? Math.round((s.placed / s.students) * 100) : 0,
      }))
      .sort((a, b) => b.students - a.students)

    const batches = Object.values(batchStats)
      .map((b: any) => ({
        batch: b.batch,
        students: b.students,
        eligible: b.eligible,
        placed: b.placed,
        interviewing: b.interviewing,
        searching: b.searching,
        avgProblems: b.students > 0 ? Math.round(b.totalProblems / b.students) : 0,
        placementRate: b.eligible > 0 ? Math.round((b.placed / b.eligible) * 100) : 0,
      }))
      .sort((a, b) => b.batch.localeCompare(a.batch))

    topPerformers.sort((a, b) => {
      const scoreA = a.totalProblems * 2 + Math.floor(a.githubContributions / 10) + a.contestsAttended * 5
      const scoreB = b.totalProblems * 2 + Math.floor(b.githubContributions / 10) + b.contestsAttended * 5
      return scoreB - scoreA
    })

    const companyHiring = Array.from(companyCounts.entries())
      .map(([company, hired]) => ({ company, hired }))
      .sort((a, b) => b.hired - a.hired)
      .slice(0, 12)

    const avgPackageLpa =
      recordedPackages.length > 0
        ? Math.round((recordedPackages.reduce((sum, p) => sum + p, 0) / recordedPackages.length) * 10) / 10
        : null
    const highestPackageLpa = recordedPackages.length > 0 ? Math.max(...recordedPackages) : null

    const placementRateOfEligible = eligibleStudents > 0 ? Math.round((placedStudents / eligibleStudents) * 100) : null
    const placementRateOfTotal = totalStudents > 0 ? Math.round((placedStudents / totalStudents) * 100) : null

    const pipeline = [
      { stage: "Registered", count: totalStudents },
      { stage: "Eligible", count: eligibleStudents },
      { stage: "Interviewing", count: interviewingStudents },
      { stage: "Placed", count: placedStudents },
    ]

    return NextResponse.json({
      college: {
        name: collegeName,
        code: collegeCode,
        location: college.location || "",
      },
      filters: {
        department: deptFilter,
        batch: batchFilter,
        availableDepartments,
        availableBatches,
      },
      overview: {
        totalStudents,
        activeStudents,
        eligibleStudents,
        incompleteProfiles: incompleteProfileCount,
        lowActivityStudents: lowActivityCount,
        registrationRate: totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 100) : 0,
        avgProfileCompletion: totalStudents > 0 ? Math.round(totalProfilePct / totalStudents) : 0,
        avgProblems: codingStudentsCount > 0 ? Math.round(totalProblems / codingStudentsCount) : null,
        avgContributions: codingStudentsCount > 0 ? Math.round(totalContributions / codingStudentsCount) : null,
        avgRating: ratedStudentsCount > 0 ? Math.round(totalRating / ratedStudentsCount) : null,
        placementRate: placementRateOfEligible,
        placementRateOfTotal,
        avgPackageLpa,
        highestPackageLpa,
        packageSampleSize: recordedPackages.length,
        activeDrivesCount: activeDrives.length,
        totalDrivesCount: allDrivesCount,
      },
      placement: {
        total: totalStudents,
        eligible: eligibleStudents,
        placed: placedStudents,
        interviewing: interviewingStudents,
        searching: searchingStudents,
        placementRate: placementRateOfEligible,
        placementRateOfTotal,
      },
      pipeline,
      salaryDistribution: buildSalaryBuckets(recordedPackages),
      departments,
      batches,
      companyHiring,
      topPerformers: topPerformers.slice(0, 10),
      needsSupport: needsSupport.slice(0, 20),
      activeDrives: activeDrives.slice(0, 8),
      announcements,
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Get college dashboard error:", error)
    return NextResponse.json({ error: "Failed to load college dashboard data" }, { status: 500 })
  }
}
