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
    let totalContests = 0
    let ratingSum = 0
    let ratedCount = 0
    let placedCount = 0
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
        eligible: number
        placed: number
        totalProblems: number
        totalContributions: number
        ratingSum: number
        ratedCount: number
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
    const topPerformers: any[] = []

    for (const s of students) {
      const dept = normalizeDepartment(s.branch)
      const batch = s.graduationYear ? String(s.graduationYear) : "Unspecified"
      const platforms = getStudentPlatformIds(s)
      const coding = getStudentCodingTotals(s)
      const completion = computeStudentProfileCompletion(s)
      const status = s.placementStatus || "searching"
      const isEligible = s.isOpenToWork !== false && status !== "not_eligible"

      if (platforms.length > 0) activeStudents++
      if (isEligible) eligibleCount++
      if (status === "placed") {
        placedCount++
        if (typeof s.packageLpa === "number" && s.packageLpa > 0) recordedPackages.push(s.packageLpa)
      }

      totalProblems += coding.totalProblems
      totalContributions += coding.githubContributions
      totalContests += coding.contestsAttended
      if (coding.currentRating > 0) {
        ratingSum += coding.currentRating
        ratedCount++
      }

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
          eligible: 0,
          placed: 0,
          totalProblems: 0,
          totalContributions: 0,
          ratingSum: 0,
          ratedCount: 0,
          languages: new Map(),
        })
      }
      const dRow = deptMap.get(dept)!
      dRow.students++
      if (isEligible) dRow.eligible++
      if (status === "placed") dRow.placed++
      dRow.totalProblems += coding.totalProblems
      dRow.totalContributions += coding.githubContributions
      if (coding.currentRating > 0) {
        dRow.ratingSum += coding.currentRating
        dRow.ratedCount++
      }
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

      if (platforms.length > 0 || coding.totalProblems > 0) {
        topPerformers.push({
          id: s._id?.toString(),
          name: s.name,
          rollNumber: s.rollNumber || "Not recorded",
          department: dept,
          totalProblems: coding.totalProblems,
          githubContributions: coding.githubContributions,
          contestsAttended: coding.contestsAttended,
          currentRating: coding.currentRating,
          placementStatus: status,
        })
      }
    }

    const departmentStats = Array.from(deptMap.values())
      .map((d) => ({
        department: d.department,
        students: d.students,
        eligible: d.eligible,
        placed: d.placed,
        placementRate: d.eligible > 0 ? Math.round((d.placed / d.eligible) * 100) : 0,
        avgProblems: d.students > 0 ? Math.round(d.totalProblems / d.students) : 0,
        avgContributions: d.students > 0 ? Math.round(d.totalContributions / d.students) : 0,
        avgRating: d.ratedCount > 0 ? Math.round(d.ratingSum / d.ratedCount) : null,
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
      .slice(0, 10)

    const salaryDistribution =
      recordedPackages.length > 0
        ? [
            { range: "< 4 LPA", count: recordedPackages.filter((p) => p < 4).length },
            { range: "4–8 LPA", count: recordedPackages.filter((p) => p >= 4 && p < 8).length },
            { range: "8–12 LPA", count: recordedPackages.filter((p) => p >= 8 && p < 12).length },
            { range: "12–20 LPA", count: recordedPackages.filter((p) => p >= 12 && p < 20).length },
            { range: "20+ LPA", count: recordedPackages.filter((p) => p >= 20).length },
          ]
        : []

    topPerformers.sort((a, b) => b.totalProblems - a.totalProblems)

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
        placedStudents: placedCount,
        placementRate: eligibleCount > 0 ? Math.round((placedCount / eligibleCount) * 100) : null,
        totalProblems,
        avgProblems: activeStudents > 0 ? Math.round(totalProblems / activeStudents) : null,
        totalContributions,
        avgContributions: activeStudents > 0 ? Math.round(totalContributions / activeStudents) : null,
        totalContests,
        averageRating: ratedCount > 0 ? Math.round(ratingSum / ratedCount) : null,
        ratedStudentsCount: ratedCount,
        avgPackageLpa:
          recordedPackages.length > 0
            ? Math.round((recordedPackages.reduce((s, p) => s + p, 0) / recordedPackages.length) * 10) / 10
            : null,
        highestPackageLpa: recordedPackages.length > 0 ? Math.max(...recordedPackages) : null,
        packageSampleSize: recordedPackages.length,
      },
      departmentStats,
      batchComparison,
      activityLevels: Object.entries(activityLevels).map(([name, value]) => ({ name, value })),
      difficultyDistribution,
      platformAdoption,
      skillDistribution,
      profileCompletionBands: completionBands.map(({ band, count }) => ({ band, count })),
      salaryDistribution,
      topPerformers: topPerformers.slice(0, 8),
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Get college analytics error:", error)
    return NextResponse.json({ error: "Failed to load college analytics" }, { status: 500 })
  }
}
