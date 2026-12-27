/**
 * POST /api/drives/[id]/apply - Step 5: Candidate applies to drive
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { DriveModel } from "@/backend/lib/models/drive"
import { UserModel } from "@/backend/lib/models/user"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { computeSolvedMetrics, isOpportunityExpired } from "@/shared/student-metrics"

function getStats(student: any) {
  const solved = computeSolvedMetrics(student?.linkedPlatforms)
  let highestRating = 0
  Object.entries(student.linkedPlatforms || {}).forEach(([pid, data]: [string, any]) => {
    if (!data?.stats || pid === "github") return
    const s = data.stats
    const r = Math.max(s.rating || 0, s.currentRating || 0, s.highestRating || 0)
    if (r > highestRating) highestRating = r
  })
  return { totalProblems: solved.totalReportedProblems ?? 0, highestRating }
}

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, userId, response } = await requireRole(["student"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (!["active", "assessment", "applications_open"].includes(drive.status)) {
      return NextResponse.json({ error: "Application closed for this drive.", closed: true }, { status: 400 })
    }

    // Timezone-safe end-of-day deadline check
    if (isOpportunityExpired(drive.applicationDeadline, drive.status)) {
      return NextResponse.json(
        { error: "Application closed — the application deadline has passed.", closed: true },
        { status: 400 },
      )
    }

    // Check already applied
    const alreadyApplied = drive.applicants?.some(a => a.studentId === userId)
    if (alreadyApplied) return NextResponse.json({ error: "Already applied", alreadyApplied: true }, { status: 400 })

    const student = await UserModel.findById(userId) as any
    if (!student) return NextResponse.json({ error: "Student not found" }, { status: 404 })

    const { totalProblems, highestRating } = getStats(student)

    await DriveModel.addApplicant(id, {
      studentId: userId,
      name: student.name,
      email: student.email,
      college: student.collegeCode || student.collegeName || "",
      branch: student.branch,
      graduationYear: student.graduationYear,
      skills: student.skills || [],
      totalProblems,
      highestRating,
      appliedAt: new Date(),
      status: "applied",
    })

    return NextResponse.json({ success: true, message: "Application submitted successfully" })
  } catch (err) {
    console.error("Drive apply error:", err)
    return NextResponse.json({ error: "Failed to apply" }, { status: 500 })
  }
}
