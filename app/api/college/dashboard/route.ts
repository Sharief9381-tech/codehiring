import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

function getStudentProblemCount(student: any): number {
  if (typeof student?.aggregatedStats?.totalProblems === "number") {
    return student.aggregatedStats.totalProblems
  }
  if (typeof student?.stats?.totalProblems === "number") {
    return student.stats.totalProblems
  }
  return 0
}

function getStudentPlatformCount(student: any): number {
  const lp = student?.linkedPlatforms
  if (!lp || typeof lp !== "object") return 0
  return Object.keys(lp).filter((k) => Boolean(lp[k])).length
}

function isProfileIncomplete(student: any): boolean {
  const hasPlatforms = getStudentPlatformCount(student) > 0
  const hasSkills = Array.isArray(student?.skills) && student.skills.length > 0
  const hasLinkedin = Boolean(student?.linkedinUrl)
  const hasBranch = Boolean(student?.branch)
  return !(hasPlatforms && hasSkills && hasLinkedin && hasBranch)
}

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    const college = user as any
    const collegeName = college.collegeName || college.name || "College"
    const collegeCode = college.collegeCode || ""

    let students: any[] = []
    let activeDrives: any[] = []
    let announcements: any[] = []

    if (isDatabaseAvailable() && collegeCode) {
      const db = await getDatabase()
      const [studentDocs, jobDocs, annDocs] = await Promise.all([
        UserModel.findAll({ role: "student", collegeCode }),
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
          .find({ collegeCode })
          .sort({ createdAt: -1 })
          .limit(6)
          .toArray(),
      ])

      students = studentDocs
      activeDrives = jobDocs.map((j: any) => ({
        _id: j._id?.toString(),
        title: j.title,
        companyName: j.companyName,
        type: j.type,
        location: j.location,
        deadline: j.deadline ?? null,
        applications: j.applications ?? 0,
        status: j.status,
      }))
      announcements = annDocs.map((a: any) => ({
        _id: a._id?.toString(),
        title: a.title,
        message: a.message,
        type: a.type ?? "general",
        createdAt: a.createdAt,
      }))
    }

    const totalStudents = students.length
    const activeStudents = students.filter((s) => getStudentPlatformCount(s) > 0).length
    const eligibleStudents = students.filter(
      (s) => s.isOpenToWork !== false && getStudentPlatformCount(s) > 0,
    ).length
    const incompleteProfileCount = students.filter(isProfileIncomplete).length
    const lowActivityCount = students.filter(
      (s) => getStudentPlatformCount(s) === 0 || getStudentProblemCount(s) < 50,
    ).length

    let totalProblems = 0
    let totalContributions = 0
    let totalContests = 0
    let totalRating = 0
    let studentsWithStats = 0

    // Genuine salary packages only if explicitly stored on placed students
    const recordedPackages: number[] = []
    const companyCounts = new Map<string, number>()

    const departmentStats: Record<string, any> = {}
    const batchStats: Record<string, any> = {}
    const topPerformers: any[] = []
    const needsSupport: any[] = []

    const placedStudents = students.filter((s) => s.placementStatus === "placed").length
    const interviewingStudents = students.filter((s) => s.placementStatus === "interviewing").length
    const searchingStudents = students.filter(
      (s) => !s.placementStatus || s.placementStatus === "searching",
    ).length

    for (const student of students) {
      const dept = student.branch || "Unknown"
      if (!departmentStats[dept]) {
        departmentStats[dept] = {
          name: dept,
          students: 0,
          totalProblems: 0,
          totalContributions: 0,
          totalRating: 0,
          placed: 0,
          interviewing: 0,
          searching: 0,
        }
      }
      departmentStats[dept].students++
      if (student.placementStatus === "placed") {
        departmentStats[dept].placed++
        if (typeof student.packageLpa === "number" && student.packageLpa > 0) {
          recordedPackages.push(student.packageLpa)
        }
        if (typeof student.placedCompany === "string" && student.placedCompany.trim()) {
          const name = student.placedCompany.trim()
          companyCounts.set(name, (companyCounts.get(name) ?? 0) + 1)
        }
      } else if (student.placementStatus === "interviewing") {
        departmentStats[dept].interviewing++
      } else {
        departmentStats[dept].searching++
      }

      const batchKey = student.graduationYear ? String(student.graduationYear) : "Unspecified"
      if (!batchStats[batchKey]) {
        batchStats[batchKey] = {
          batch: batchKey,
          students: 0,
          placed: 0,
          interviewing: 0,
          searching: 0,
          totalProblems: 0,
        }
      }
      batchStats[batchKey].students++
      if (student.placementStatus === "placed") batchStats[batchKey].placed++
      else if (student.placementStatus === "interviewing") batchStats[batchKey].interviewing++
      else batchStats[batchKey].searching++

      const probs = getStudentProblemCount(student)
      batchStats[batchKey].totalProblems += probs

      if (student.aggregatedStats) {
        const stats = student.aggregatedStats
        totalProblems += stats.totalProblems || 0
        totalContributions += stats.githubContributions || 0
        totalContests += stats.contestsAttended || 0
        totalRating += stats.currentRating || 0
        studentsWithStats++
        departmentStats[dept].totalProblems += stats.totalProblems || 0
        departmentStats[dept].totalContributions += stats.githubContributions || 0
        departmentStats[dept].totalRating += stats.currentRating || 0
        topPerformers.push({
          id: student._id?.toString(),
          name: student.name,
          rollNumber: student.rollNumber || "N/A",
          branch: student.branch || "Unknown",
          graduationYear: student.graduationYear ?? null,
          totalProblems: stats.totalProblems || 0,
          githubContributions: stats.githubContributions || 0,
          contestsAttended: stats.contestsAttended || 0,
          currentRating: stats.currentRating || 0,
          overallRank: stats.skillsAnalysis?.overallRank || "Beginner",
          activityLevel: stats.skillsAnalysis?.activityLevel || "Low",
          placementStatus: student.placementStatus || "searching",
        })
      }

      const incomplete = isProfileIncomplete(student)
      const lowActivity = getStudentPlatformCount(student) === 0 || probs < 50
      if ((student.placementStatus !== "placed") && (incomplete || lowActivity)) {
        const reasons: string[] = []
        if (getStudentPlatformCount(student) === 0) reasons.push("No platforms linked")
        else if (probs < 50) reasons.push("Low coding activity (<50 solved)")
        if (!Array.isArray(student.skills) || student.skills.length === 0) reasons.push("Missing skills")
        if (!student.linkedinUrl) reasons.push("Missing LinkedIn")

        needsSupport.push({
          id: student._id?.toString(),
          name: student.name,
          rollNumber: student.rollNumber || "N/A",
          branch: student.branch || "Unknown",
          totalProblems: probs,
          platforms: getStudentPlatformCount(student),
          reasons,
          placementStatus: student.placementStatus || "searching",
        })
      }
    }

    Object.keys(departmentStats).forEach((dept) => {
      const s = departmentStats[dept]
      s.avgProblems = s.students > 0 ? Math.round(s.totalProblems / s.students) : 0
      s.avgContributions = s.students > 0 ? Math.round(s.totalContributions / s.students) : 0
      s.avgRating = s.students > 0 ? Math.round(s.totalRating / s.students) : 0
      s.placementRate = s.students > 0 ? Math.round((s.placed / s.students) * 100) : 0
    })

    const batches = Object.values(batchStats)
      .map((b: any) => ({
        batch: b.batch,
        students: b.students,
        placed: b.placed,
        interviewing: b.interviewing,
        searching: b.searching,
        avgProblems: b.students > 0 ? Math.round(b.totalProblems / b.students) : 0,
        placementRate: b.students > 0 ? Math.round((b.placed / b.students) * 100) : 0,
      }))
      .sort((a, b) => a.batch.localeCompare(b.batch))

    topPerformers.sort((a, b) => {
      const scoreA = a.totalProblems * 2 + Math.floor(a.githubContributions / 10) + a.contestsAttended * 5
      const scoreB = b.totalProblems * 2 + Math.floor(b.githubContributions / 10) + b.contestsAttended * 5
      return scoreB - scoreA
    })

    const companyHiring = Array.from(companyCounts.entries())
      .map(([company, hired]) => ({ company, hired }))
      .sort((a, b) => b.hired - a.hired)
      .slice(0, 10)

    const avgPackageLpa =
      recordedPackages.length > 0
        ? Math.round((recordedPackages.reduce((sum, p) => sum + p, 0) / recordedPackages.length) * 10) / 10
        : null

    return NextResponse.json({
      college: { name: collegeName, code: collegeCode, location: college.location },
      overview: {
        totalStudents,
        activeStudents,
        eligibleStudents,
        incompleteProfiles: incompleteProfileCount,
        lowActivityStudents: lowActivityCount,
        registrationRate: totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 100) : 0,
        avgProblems: studentsWithStats > 0 ? Math.round(totalProblems / studentsWithStats) : 0,
        avgContributions: studentsWithStats > 0 ? Math.round(totalContributions / studentsWithStats) : 0,
        avgRating: studentsWithStats > 0 ? Math.round(totalRating / studentsWithStats) : 0,
        placementRate: totalStudents > 0 ? Math.round((placedStudents / totalStudents) * 100) : 0,
        avgPackageLpa,
        packageSampleSize: recordedPackages.length,
      },
      placement: {
        total: totalStudents,
        placed: placedStudents,
        interviewing: interviewingStudents,
        searching: searchingStudents,
        placementRate: totalStudents > 0 ? Math.round((placedStudents / totalStudents) * 100) : 0,
      },
      departments: Object.values(departmentStats),
      batches,
      companyHiring,
      topPerformers: topPerformers.slice(0, 10),
      needsSupport: needsSupport.slice(0, 15),
      activeDrives: activeDrives.slice(0, 6),
      announcements,
      recentActivity: [],
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Get college dashboard error:", error)
    return NextResponse.json({ error: "Failed to fetch dashboard data" }, { status: 500 })
  }
}
