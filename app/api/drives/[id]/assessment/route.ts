/**
 * POST /api/drives/[id]/assessment - Step 6: Create/attach assessment to drive
 * GET  - fetch assessment config for a drive
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth, requireRole } from "@/backend/lib/auth-guards"
import { DriveModel } from "@/backend/lib/models/drive"
import { AssessmentModel } from "@/backend/lib/models/assessment"
import { NotificationModel } from "@/backend/lib/models/notification"
import { isDatabaseAvailable } from "@/backend/lib/database"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireAuth()
    if (response) return response
    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    const assessment = await AssessmentModel.findByDrive(id)
    if (!assessment) return NextResponse.json({ error: "No assessment found" }, { status: 404 })
    // Full assessment (with solutions/hidden tests) only for drive owner or admin
    if (isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ assessment })
    }
    // Hide correct answers from students
    if (user.role === "student") {
      const safe = {
        ...assessment,
        sections: assessment.sections.map(s => ({
          ...s,
          questions: s.questions.map(q => ({
            ...q,
            correctOptionId: undefined,
            solutionCode: undefined,
            testCases: q.testCases?.map(tc => ({ ...tc, expectedOutput: tc.isHidden ? "hidden" : tc.expectedOutput })),
          })),
        })),
      }
      return NextResponse.json({ assessment: safe })
    }
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, userId, response } = await requireRole(["recruiter", "admin"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await req.json()
    const { title, description, totalTime, passingScore, sections, instructions, shuffleQuestions, showResultsAfter } = body

    // Calculate totalPoints from sections
    const totalPoints = (sections || []).reduce((sum: number, s: any) =>
      sum + (s.questions || []).reduce((qs: number, q: any) => qs + (q.points || 1), 0), 0)

    const assessment = await AssessmentModel.create({
      driveId: id,
      recruiterId: userId,
      title: title || `${drive.title} - Assessment`,
      description,
      totalTime: totalTime || 90,
      totalPoints,
      passingScore: passingScore || 60,
      sections: sections || [],
      status: "draft",
      instructions,
      allowedAttempts: 1,
      shuffleQuestions: shuffleQuestions ?? true,
      showResultsAfter: showResultsAfter ?? false,
    })

    // Link to drive
    await DriveModel.update(id, { assessmentId: assessment._id as string })

    // Notify drive applicants with direct assessment link
    try {
      const applicants = Array.isArray(drive.applicants) ? drive.applicants : []
      if (applicants.length > 0) {
        await NotificationModel.createMany(
          applicants.map((a) => ({
            userId: String(a.studentId),
            type: "application" as const,
            title: `Assessment ready: ${drive.title}`,
            message: `${assessment.title} (${assessment.totalTime} min) is now attached to ${drive.title}.`,
            href: `/student/assessment/${id}`,
          })),
        )
      }
    } catch (notifyErr) {
      console.error("Drive assessment notification error:", notifyErr)
    }

    return NextResponse.json({ assessment }, { status: 201 })
  } catch (err) {
    console.error("Assessment create error:", err)
    return NextResponse.json({ error: "Failed to create assessment" }, { status: 500 })
  }
}
