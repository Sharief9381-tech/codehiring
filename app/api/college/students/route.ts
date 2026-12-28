import { NextResponse } from "next/server"
import { getVerifiedCollegeStudentIds, requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { canCollegeAccessStudent } from "@/backend/lib/rbac"
import { ObjectId } from "mongodb"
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
    const orgCheck = await requireVerifiedOrganization(user, "college")
    if (orgCheck) return orgCheck

    const college = user as any
    const collegeName = college.collegeName || college.name || "College"
    const collegeCode = String(college.collegeCode || "").trim().toUpperCase()
    const collegeId = String(college.collegeId || "").trim()

    const { searchParams } = new URL(request.url)
    const department = searchParams.get("department") || "all"
    const year = searchParams.get("year") || "all"
    const status = searchParams.get("status") || "all"
    const connectivity = searchParams.get("connectivity") || "all"
    const search = (searchParams.get("search") || "").trim().toLowerCase()

    let allStudents: any[] = []
    if (isDatabaseAvailable() && collegeId) {
      // Authoritative source: ONLY students with a verified membership in student_college_memberships
      const verifiedIds = await getVerifiedCollegeStudentIds(collegeId)
      const validObjectIds = verifiedIds.filter((sid) => ObjectId.isValid(sid)).map((sid) => new ObjectId(sid))
      if (validObjectIds.length > 0) {
        const raw = await UserModel.findAll({ role: "student", _id: { $in: validObjectIds } })
        allStudents = raw.filter((s: any) => canCollegeAccessStudent(college, s, collegeId))
      }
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

      const rawLp = (student?.linkedPlatforms && typeof student.linkedPlatforms === "object"
        ? student.linkedPlatforms
        : {}) as Record<string, any>
      const platformDetails = Object.entries(rawLp)
        .filter(([, v]) => v && typeof v === "object" && (v.username || v.stats))
        .map(([pid, v]) => {
          const s = (v?.stats ?? {}) as Record<string, any>
          const solved =
            pid === "github" || pid === "hackerrank"
              ? null
              : typeof s.totalSolved === "number"
                ? s.totalSolved
                : typeof s.problemsSolved === "number"
                  ? s.problemsSolved
                  : null
          const rating =
            pid === "leetcode"
              ? typeof s.contestRating === "number" && s.contestRating > 0
                ? Math.round(s.contestRating)
                : null
              : pid === "codechef" || pid === "codeforces" || pid === "atcoder"
                ? Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0)) > 0
                  ? Math.round(Math.max(Number(s.currentRating ?? 0), Number(s.rating ?? 0)))
                  : null
                : null
          return {
            id: pid,
            username: String(v?.username || ""),
            solved,
            rating,
            contests:
              Array.isArray(s.contests) && s.contests.length > 0
                ? s.contests.length
                : typeof s.contestsParticipated === "number"
                  ? s.contestsParticipated
                  : typeof s.attendedContestsCount === "number"
                    ? s.attendedContestsCount
                    : null,
            contributions: pid === "github" && typeof s.totalContributions === "number" ? s.totalContributions : null,
            repos: pid === "github" && typeof s.publicRepos === "number" ? s.publicRepos : null,
            lastSync: v?.lastSync || null,
          }
        })

      const ghReposRaw = Array.isArray(rawLp.github?.stats?.repositories)
        ? rawLp.github.stats.repositories
        : []

      return {
        id: student._id?.toString(),
        name: student.name || "Unnamed Student",
        email: student.email || "",
        phone: student.phone || "",
        location: student.location || "",
        bio: student.bio || "",
        rollNumber: student.rollNumber || "",
        degree: student.degree || "",
        department: dept,
        year: student.graduationYear ? Number(student.graduationYear) : null,
        backlogs: typeof student.backlogs === "number" ? student.backlogs : null,
        collegeCode: student.collegeCode,
        cgpa: typeof student.cgpa === "number" ? student.cgpa : null,
        skills: Array.isArray(student.skills) ? student.skills.filter(Boolean) : [],
        projects: Array.isArray(student.projects) ? student.projects : [],
        experience: Array.isArray(student.experience) ? student.experience : [],
        certifications: Array.isArray(student.certifications) ? student.certifications : [],
        achievements: Array.isArray(student.achievements) ? student.achievements : [],
        totalProblems: coding.totalProblems,
        githubContributions: coding.githubContributions,
        githubRepos:
          typeof rawLp.github?.stats?.publicRepos === "number"
            ? rawLp.github.stats.publicRepos
            : null,
        githubRepositories: ghReposRaw.slice(0, 10).map((r: any) => ({
          name: String(r?.name || ""),
          description: String(r?.description || ""),
          language: String(r?.language || ""),
          stars: Number(r?.stars ?? 0),
          forks: Number(r?.forks ?? 0),
          url: typeof r?.url === "string" && /^https?:\/\//i.test(r.url) ? r.url : "",
        })),
        contestsAttended: coding.contestsAttended,
        currentRating: coding.currentRating,
        activityLevel: coding.activityLevel,
        overallRank: coding.overallRank,
        primaryLanguages: coding.primaryLanguages,
        linkedPlatforms,
        platformDetails,
        platformCount: linkedPlatforms.length,
        profileCompletionPct: completion.pct,
        missingItems: completion.missing,
        hasResume: Boolean(student.resumeFile || student.resumeUrl),
        resumeUrl: typeof student.resumeUrl === "string" && /^https?:\/\//i.test(student.resumeUrl) ? student.resumeUrl : null,
        resumeFileName: student.resumeFile?.fileName || null,
        hasResumeFile: Boolean(student.resumeFile?.dataUri),
        hasLinkedin: Boolean(student.linkedinUrl),
        linkedinUrl: student.linkedinUrl || null,
        githubUrl: student.githubUrl || null,
        portfolioUrl: student.portfolioUrl || null,
        twitterUrl: student.twitterUrl || null,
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
