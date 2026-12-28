import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"
import { isDatabaseAvailable } from "@/backend/lib/database"
import {
  computeStudentProfileCompletion,
  getStudentCodingTotals,
  getStudentPlatformIds,
  normalizeDepartment,
} from "@/shared/college-utils"

export async function GET(request: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    const college = user as any
    const collegeName = college.collegeName || college.name || "College"
    const collegeCode = college.collegeCode || ""

    const { searchParams } = new URL(request.url)
    const department = searchParams.get("department") || "all"
    const year = searchParams.get("year") || "all"
    const status = searchParams.get("status") || "all"
    const connectivity = searchParams.get("connectivity") || "all"
    const search = (searchParams.get("search") || "").trim().toLowerCase()

    let allStudents: any[] = []
    if (isDatabaseAvailable() && collegeCode) {
      allStudents = await UserModel.findAll({ role: "student", collegeCode })
    }

    // Always expose unfiltered options so dropdowns stay complete after filtering
    const availableDepartments = Array.from(
      new Set(allStudents.map((s) => normalizeDepartment(s.branch))),
    ).sort((a, b) => a.localeCompare(b))
    const availableYears = Array.from(
      new Set(allStudents.filter((s) => s.graduationYear).map((s) => Number(s.graduationYear))),
    ).sort((a, b) => b - a)

    const transformed = allStudents.map((student: any) => {
      const dept = normalizeDepartment(student.branch)
      const linkedPlatforms = getStudentPlatformIds(student)
      const coding = getStudentCodingTotals(student)
      const completion = computeStudentProfileCompletion(student)

      return {
        id: student._id?.toString(),
        name: student.name || "Unnamed Student",
        email: student.email || "",
        rollNumber: student.rollNumber || "",
        department: dept,
        year: student.graduationYear ? Number(student.graduationYear) : null,
        collegeCode: student.collegeCode,
        cgpa: typeof student.cgpa === "number" ? student.cgpa : null,
        skills: Array.isArray(student.skills) ? student.skills.filter(Boolean) : [],
        totalProblems: coding.totalProblems,
        githubContributions: coding.githubContributions,
        githubRepos:
          typeof (student as any)?.linkedPlatforms?.github?.stats?.publicRepos === "number"
            ? (student as any).linkedPlatforms.github.stats.publicRepos
            : null,
        contestsAttended: coding.contestsAttended,
        currentRating: coding.currentRating,
        activityLevel: coding.activityLevel,
        overallRank: coding.overallRank,
        primaryLanguages: coding.primaryLanguages,
        linkedPlatforms,
        platformCount: linkedPlatforms.length,
        profileCompletionPct: completion.pct,
        missingItems: completion.missing,
        hasResume: Boolean(student.resumeFile || student.resumeUrl),
        hasLinkedin: Boolean(student.linkedinUrl),
        isOpenToWork: student.isOpenToWork !== false,
        placementStatus: student.placementStatus || "searching",
        placedCompany: student.placedCompany || null,
        packageLpa: typeof student.packageLpa === "number" ? student.packageLpa : null,
        lastStatsUpdate: student.lastStatsUpdate || null,
        createdAt: student.createdAt,
      }
    })

    const filtered = transformed.filter((s) => {
      if (department !== "all" && s.department !== department) return false
      if (year !== "all" && String(s.year ?? "") !== year) return false
      if (status !== "all" && s.placementStatus !== status) return false
      if (connectivity === "connected" && s.platformCount === 0) return false
      if (connectivity === "unconnected" && s.platformCount > 0) return false
      if (search) {
        const hit =
          s.name.toLowerCase().includes(search) ||
          s.email.toLowerCase().includes(search) ||
          s.rollNumber.toLowerCase().includes(search) ||
          s.department.toLowerCase().includes(search) ||
          s.skills.some((sk: string) => sk.toLowerCase().includes(search))
        if (!hit) return false
      }
      return true
    })

    filtered.sort((a, b) => {
      if (b.totalProblems !== a.totalProblems) return b.totalProblems - a.totalProblems
      return a.name.localeCompare(b.name)
    })

    return NextResponse.json({
      students: filtered,
      total: filtered.length,
      unfilteredTotal: transformed.length,
      availableDepartments,
      availableYears,
      college: { name: collegeName, code: collegeCode },
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Get college students error:", error)
    return NextResponse.json({ error: "Failed to load student directory" }, { status: 500 })
  }
}
