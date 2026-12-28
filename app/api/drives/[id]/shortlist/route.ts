/**
 * POST /api/drives/[id]/shortlist - Step 8: Generate shortlist from assessment scores
 * GET  - fetch current shortlist
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth } from "@/backend/lib/auth-guards"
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
    if (!drive) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const shortlisted = (drive.applicants || []).filter(a => a.status === "shortlisted")
      .sort((a, b) => (b.assessmentScore ?? 0) - (a.assessmentScore ?? 0))
    return NextResponse.json({ shortlisted, total: shortlisted.length })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireAuth()
    if (response) return response
    if (user.role !== "recruiter" && user.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id } = await params
    const { topN, minScore, studentIds } = await req.json()
    // topN: take top N candidates
    // minScore: minimum assessment score %
    // studentIds: manually selected

    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    let toShortlist: string[] = []

    if (studentIds?.length) {
      // Manual selection
      toShortlist = studentIds
    } else if (drive.assessmentId) {
      // Auto from assessment scores
      const attempts = await AssessmentModel.findAttemptsByAssessment(drive.assessmentId)
      const passed = attempts
        .filter(a => a.status === "evaluated" && (!minScore || a.percentage >= minScore))
        .sort((a, b) => (b.percentage - a.percentage) || (a.rank ?? 999) - (b.rank ?? 999))
        .slice(0, topN || drive.openPositions * 3)
      toShortlist = passed.map(a => a.studentId)
    } else {
      // No assessment - shortlist by CodeHiring score
      const sorted = (drive.applicants || [])
        .filter(a => a.status === "applied")
        .sort((a, b) => (b.codeHiringScore ?? 0) - (a.codeHiringScore ?? 0))
        .slice(0, topN || drive.openPositions * 3)
      toShortlist = sorted.map(a => a.studentId)
    }

    // Update all applicants
    const db_ops = toShortlist.map(studentId =>
      DriveModel.updateApplicantStatus(id, studentId, "shortlisted")
    )
    await Promise.all(db_ops)

    // Reject non-shortlisted applied candidates
    const allApplicants = drive.applicants || []
    const rejectOps = allApplicants
      .filter(a => a.status === "applied" && !toShortlist.includes(a.studentId))
      .map(a => DriveModel.updateApplicantStatus(id, a.studentId, "rejected"))
    await Promise.all(rejectOps)

    // Advance drive status
    await DriveModel.advanceStatus(id, "shortlisted", `Shortlisted ${toShortlist.length} candidates`)
    await DriveModel.update(id, { shortlistedCount: toShortlist.length })

    // Notify shortlisted and non-shortlisted candidates
    try {
      const rejectedIds = allApplicants
        .filter((a) => a.status === "applied" && !toShortlist.includes(a.studentId))
        .map((a) => a.studentId)
      const items = [
        ...toShortlist.map((sid) => ({
          userId: String(sid),
          type: "shortlist" as const,
          title: `Shortlisted: ${drive.title}`,
          message: `You have been shortlisted for ${drive.title}${drive.companyName ? ` at ${drive.companyName}` : ""}.`,
          href: "/student/jobs",
        })),
        ...rejectedIds.map((sid) => ({
          userId: String(sid),
          type: "application" as const,
          title: `Status update: ${drive.title}`,
          message: `Your application for ${drive.title} was not shortlisted for the next round.`,
          href: "/student/jobs",
        })),
      ]
      await NotificationModel.createMany(items)
    } catch (notifyErr) {
      console.error("Drive shortlist notification error:", notifyErr)
    }

    return NextResponse.json({
      success: true,
      shortlistedCount: toShortlist.length,
      message: `${toShortlist.length} candidates shortlisted`,
    })
  } catch (err) {
    console.error("Shortlist error:", err)
    return NextResponse.json({ error: "Failed to generate shortlist" }, { status: 500 })
  }
}
