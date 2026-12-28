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

const PLATFORM_LABELS: Record<string, string> = {
  leetcode: "LeetCode",
  github: "GitHub",
  codechef: "CodeChef",
  codeforces: "Codeforces",
  hackerrank: "HackerRank",
  geeksforgeeks: "GeeksforGeeks",
  hackerearth: "HackerEarth",
  atcoder: "AtCoder",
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
    if (isDatabaseAvailable() && collegeCode) {
      allStudents = await UserModel.findAll({ role: "student", collegeCode })
    }

    const availableDepartments = Array.from(
      new Set(allStudents.map((s) => normalizeDepartment(s.branch))),
    ).sort((a, b) => a.localeCompare(b))
    const availableBatches = Array.from(
      new Set(allStudents.filter((s) => s.graduationYear).map((s) => String(s.graduationYear))),
    ).sort((a, b) => b.localeCompare(a))

    const students = allStudents.filter((s) => {
      if (deptFilter !== "all" && normalizeDepartment(s.branch) !== deptFilter) return false
      if (batchFilter !== "all" && String(s.graduationYear ?? "Unspecified") !== batchFilter) return false
      return true
    })

    const totalStudents = students.length
    let activeStudents = 0
    let totalProblems = 0
    let totalContributions = 0
    let totalRepos = 0
    let totalContests = 0
    let placedCount = 0
    let interviewingCount = 0
    let eligibleCount = 0

    const activityLevels: Record<string, number> = {
      "Very High": 0,
      High: 0,
      Medium: 0,
      Low: 0,
    }
    const difficultyDistribution = { easy: 0, medium: 0, hard: 0 }
    const platformCounts = new Map<string, number>()
    const skillCounts = new Map<string, number>()
    const deptMap = new Map<
      string,
      {
        department: string
        students: number
        linked: number
        eligible: number
        placed: number
        interviewing: number
        totalProblems: number
        totalContributions: number
        totalRepos: number
        totalContests: number
        easy: number
        medium: number
        hard: number
        languages: Map<string, number>
      }
    >()
    const batchMap = new Map<
      string,
      { batch: string; students: number; eligible: number; placed: number; totalProblems: number }
    >()
    const completionBands = [
      { band: "0–39%", min: 0, max: 40, count: 0 },
      { band: "40–69%", min: 40, max: 70, count: 0 },
      { band: "70–99%", min: 70, max: 100, count: 0 },
      { band: "Complete (100%)", min: 100, max: 101, count: 0 },
    ]
    const recordedPackages: number[] = []
    const scatterPoints: Array<{
      name: string
      department: string
      problems: number
      contributions: number
      repos: number
      platforms: number
      status: string
    }> = []

    for (const s of students) {
      const dept = normalizeDepartment(s.branch)
      const batch = s.graduationYear ? String(s.graduationYear) : "Unspecified"
      const platforms = getStudentPlatformIds(s)
      const coding = getStudentCodingTotals(s)
      const completion = computeStudentProfileCompletion(s)
      const status = s.placementStatus || "searching"
      const isEligible = s.isOpenToWork !== false && status !== "not_eligible"
      const ghRepos =
        typeof (s as any)?.linkedPlatforms?.github?.stats?.publicRepos === "number"
          ? (s as any).linkedPlatforms.github.stats.publicRepos
          : 0

      if (platforms.length > 0) activeStudents++
      if (isEligible) eligibleCount++
      if (status === "interviewing") interviewingCount++
      if (status === "placed") {
        placedCount++
        if (typeof s.packageLpa === "number" && s.packageLpa > 0) recordedPackages.push(s.packageLpa)
      }

      totalProblems += coding.totalProblems
      totalContributions += coding.githubContributions
      totalRepos += ghRepos
      totalContests += coding.contestsAttended

      activityLevels[coding.activityLevel] = (activityLevels[coding.activityLevel] ?? 0) + 1
      difficultyDistribution.easy += coding.easySolved
      difficultyDistribution.medium += coding.mediumSolved
      difficultyDistribution.hard += coding.hardSolved

      for (const pid of platforms) {
        platformCounts.set(pid, (platformCounts.get(pid) ?? 0) + 1)
      }

      const studentSkills = Array.isArray(s.skills) ? s.skills : []
      for (const rawSkill of studentSkills) {
        const clean = String(rawSkill ?? "").trim()
        if (clean) skillCounts.set(clean, (skillCounts.get(clean) ?? 0) + 1)
      }

      const band = completionBands.find((b) => completion.pct >= b.min && completion.pct < b.max)
      if (band) band.count++

      if (!deptMap.has(dept)) {
        deptMap.set(dept, {
          department: dept,
          students: 0,
          linked: 0,
          eligible: 0,
          placed: 0,
          interviewing: 0,
          totalProblems: 0,
          totalContributions: 0,
          totalRepos: 0,
          totalContests: 0,
          easy: 0,
          medium: 0,
          hard: 0,
          languages: new Map(),
        })
      }
      const dRow = deptMap.get(dept)!
      dRow.students++
      if (platforms.length > 0) dRow.linked++
      if (isEligible) dRow.eligible++
      if (status === "placed") dRow.placed++
      if (status === "interviewing") dRow.interviewing++
      dRow.totalProblems += coding.totalProblems
      dRow.totalContributions += coding.githubContributions
      dRow.totalRepos += ghRepos
      dRow.totalContests += coding.contestsAttended
      dRow.easy += coding.easySolved
      dRow.medium += coding.mediumSolved
      dRow.hard += coding.hardSolved
      for (const lang of coding.primaryLanguages) {
        dRow.languages.set(lang, (dRow.languages.get(lang) ?? 0) + 1)
      }

      if (!batchMap.has(batch)) {
        batchMap.set(batch, { batch, students: 0, eligible: 0, placed: 0, totalProblems: 0 })
      }
      const bRow = batchMap.get(batch)!
      bRow.students++
      if (isEligible) bRow.eligible++
      if (status === "placed") bRow.placed++
      bRow.totalProblems += coding.totalProblems

      if (scatterPoints.length < 150) {
        scatterPoints.push({
          name: s.name || "Student",
          department: dept,
          problems: coding.totalProblems,
          contributions: coding.githubContributions,
          repos: ghRepos,
          platforms: platforms.length,
          status,
        })
      }
    }

    const departmentStats = Array.from(deptMap.values())
      .map((d) => ({
        department: d.department,
        students: d.students,
        linked: d.linked,
        platformCoveragePct: d.students > 0 ? Math.round((d.linked / d.students) * 100) : 0,
        eligible: d.eligible,
        placed: d.placed,
        interviewing: d.interviewing,
        placementRate: d.eligible > 0 ? Math.round((d.placed / d.eligible) * 100) : null,
        avgProblems: d.linked > 0 ? Math.round(d.totalProblems / d.linked) : null,
        avgContributions: d.linked > 0 ? Math.round(d.totalContributions / d.linked) : null,
        avgRepos: d.linked > 0 ? Math.round((d.totalRepos / d.linked) * 10) / 10 : null,
        contests: d.totalContests,
        easy: d.easy,
        medium: d.medium,
        hard: d.hard,
        topLanguages: Array.from(d.languages.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([lang]) => lang),
      }))
      .sort((a, b) => b.students - a.students)

    const batchComparison = Array.from(batchMap.values())
      .map((b) => ({
        batch: b.batch,
        students: b.students,
        eligible: b.eligible,
        placed: b.placed,
        placementRate: b.eligible > 0 ? Math.round((b.placed / b.eligible) * 100) : 0,
        avgProblems: b.students > 0 ? Math.round(b.totalProblems / b.students) : 0,
      }))
      .sort((a, b) => a.batch.localeCompare(b.batch))

    const platformAdoption = Array.from(platformCounts.entries())
      .map(([id, count]) => ({
        platform: PLATFORM_LABELS[id] ?? id.charAt(0).toUpperCase() + id.slice(1),
        students: count,
        adoptionPct: totalStudents > 0 ? Math.round((count / totalStudents) * 100) : 0,
      }))
      .sort((a, b) => b.students - a.students)

    const skillDistribution = Array.from(skillCounts.entries())
      .map(([skill, count]) => ({ skill, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 14)

    const sortedPkgs = [...recordedPackages].sort((a, b) => a - b)
    const medianPkg =
      sortedPkgs.length === 0
        ? null
        : sortedPkgs.length % 2 === 1
          ? sortedPkgs[Math.floor(sortedPkgs.length / 2)]
          : Math.round(((sortedPkgs[sortedPkgs.length / 2 - 1] + sortedPkgs[sortedPkgs.length / 2]) / 2) * 10) / 10

    const packageStats =
      sortedPkgs.length > 0
        ? {
            min: sortedPkgs[0],
            median: medianPkg,
            max: sortedPkgs[sortedPkgs.length - 1],
            avg: Math.round((sortedPkgs.reduce((s, p) => s + p, 0) / sortedPkgs.length) * 10) / 10,
            sampleSize: sortedPkgs.length,
          }
        : null

    return NextResponse.json({
      college: { name: collegeName, code: collegeCode },
      filters: {
        department: deptFilter,
        batch: batchFilter,
        availableDepartments,
        availableBatches,
      },
      summary: {
        totalStudents,
        activeStudents,
        eligibleStudents: eligibleCount,
        interviewingStudents: interviewingCount,
        placedStudents: placedCount,
        placementRate: eligibleCount > 0 ? Math.round((placedCount / eligibleCount) * 100) : null,
        totalProblems,
        avgProblems: activeStudents > 0 ? Math.round(totalProblems / activeStudents) : null,
        totalContributions,
        avgContributions: activeStudents > 0 ? Math.round(totalContributions / activeStudents) : null,
        totalRepos,
        avgRepos: activeStudents > 0 ? Math.round((totalRepos / activeStudents) * 10) / 10 : null,
        totalContests,
        avgPackageLpa: packageStats?.avg ?? null,
        highestPackageLpa: packageStats?.max ?? null,
        packageSampleSize: recordedPackages.length,
      },
      pipelineFunnel: [
        { stage: "Registered", count: totalStudents },
        { stage: "Eligible", count: eligibleCount },
        { stage: "Linked Profiles", count: activeStudents },
        { stage: "Interviewing", count: interviewingCount },
        { stage: "Placed", count: placedCount },
      ],
      departmentStats,
      batchComparison,
      scatterPoints,
      activityLevels: Object.entries(activityLevels).map(([name, value]) => ({ name, value })),
      difficultyDistribution,
      platformAdoption,
      skillDistribution,
      profileCompletionBands: completionBands.map(({ band, count }) => ({ band, count })),
      packageStats,
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Get college analytics error:", error)
    return NextResponse.json({ error: "Failed to load college analytics" }, { status: 500 })
  }
}
