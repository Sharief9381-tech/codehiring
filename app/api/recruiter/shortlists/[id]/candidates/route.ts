import { NextResponse } from "next/server"
import { isShortlistOwnerOrAdmin, requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { ObjectId } from "mongodb"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { ShortlistModel } from "@/backend/lib/models/shortlist"
import { NotificationModel } from "@/backend/lib/models/notification"
import { notifyCollegesByCodes } from "@/backend/lib/college-notify"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }
    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid shortlist ID" }, { status: 400 })
    const shortlist = await ShortlistModel.findById(id)
    if (!shortlist) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isShortlistOwnerOrAdmin(user, shortlist as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json()
    const { studentId, name, college, branch, year, matchScore } = body
    if (!studentId || !name) {
      return NextResponse.json({ error: "studentId and name are required" }, { status: 400 })
    }
    if (shortlist.candidates.some((c) => c.studentId === studentId)) {
      return NextResponse.json({ error: "Candidate already in shortlist" }, { status: 409 })
    }
    await ShortlistModel.addCandidate(id, {
      studentId, name,
      college: college ?? "",
      branch: branch ?? "",
      year: year ?? undefined,
      matchScore: matchScore ?? 0,
      stage: "Screening",
      addedAt: new Date(),
    })

    // Notify student & their college when shortlisted by a recruiter
    try {
      const company = (user as any).companyName || (user as any).name || "A recruiter"
      await NotificationModel.create({
        userId: String(studentId),
        type: "shortlist",
        title: `Shortlisted by ${company}`,
        message: `${company} added you to "${shortlist.name}".`,
        href: "/student/jobs",
      })
      if (college) {
        await notifyCollegesByCodes({
          collegeCodes: [String(college)],
          type: "shortlist",
          title: `Student shortlisted by ${company}`,
          message: `${name} was added to "${shortlist.name}" by ${company}.`,
          href: "/college/students",
        })
      }
    } catch (notifyErr) {
      console.error("Shortlist notification error:", notifyErr)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("POST /api/recruiter/shortlists/[id]/candidates error:", error)
    return NextResponse.json({ error: "Failed to add candidate" }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid shortlist ID" }, { status: 400 })
    const shortlist = await ShortlistModel.findById(id)
    if (!shortlist) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isShortlistOwnerOrAdmin(user, shortlist as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json()
    const { studentId } = body
    if (!studentId) {
      return NextResponse.json({ error: "studentId is required" }, { status: 400 })
    }
    await ShortlistModel.removeCandidate(id, studentId)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/recruiter/shortlists/[id]/candidates error:", error)
    return NextResponse.json({ error: "Failed to remove candidate" }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid shortlist ID" }, { status: 400 })
    const shortlist = await ShortlistModel.findById(id)
    if (!shortlist) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isShortlistOwnerOrAdmin(user, shortlist as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json()
    const { studentId, stage, scheduledDate } = body
    if (!studentId || !stage) {
      return NextResponse.json({ error: "studentId and stage are required" }, { status: 400 })
    }
    await ShortlistModel.updateCandidateStage(id, studentId, stage, scheduledDate)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/recruiter/shortlists/[id]/candidates error:", error)
    return NextResponse.json({ error: "Failed to update candidate stage" }, { status: 500 })
  }
}
