/**
 * /api/drives/[id] - GET, PATCH, DELETE a specific drive
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth } from "@/backend/lib/auth-guards"
import { DriveModel, DriveStatus } from "@/backend/lib/models/drive"
import { isDatabaseAvailable } from "@/backend/lib/database"

const ALLOWED_PATCH_FIELDS = new Set([
  "title",
  "type",
  "description",
  "location",
  "salary",
  "openPositions",
  "hiringTimeline",
  "applicationDeadline",
  "assessmentDate",
  "resultDate",
  "joiningDate",
  "selectionProcess",
  "eligibility",
])

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireAuth()
    if (response) return response
    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Not found" }, { status: 404 })

    // Only drive owner or admin receives the embedded applicants list
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      const { applicants, ...publicDrive } = drive as any
      return NextResponse.json({ drive: publicDrive })
    }
    return NextResponse.json({ drive })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireAuth()
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Not found" }, { status: 404 })

    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await req.json()
    if (body.applicantUpdate && body.applicantUpdate.studentId && body.applicantUpdate.status) {
      const { studentId, status: appStatus, notes, offerStatus } = body.applicantUpdate
      const ALLOWED_APP_STATUSES = new Set(["applied", "shortlisted", "rejected", "hired", "offer_sent"])
      if (!ALLOWED_APP_STATUSES.has(String(appStatus))) {
        return NextResponse.json({ error: "Invalid applicant status" }, { status: 400 })
      }
      const extra: Record<string, any> = {}
      if (typeof notes === "string") extra.notes = notes.trim()
      if (typeof offerStatus === "string") extra.offerStatus = offerStatus.trim()
      await DriveModel.updateApplicantStatus(id, String(studentId), String(appStatus), extra)

      // Recalculate drive summary counts from embedded applicants array
      const refreshed = await DriveModel.findById(id)
      const list = refreshed?.applicants ?? []
      await DriveModel.update(id, {
        shortlistedCount: list.filter((a: any) => a.status === "shortlisted").length,
        hiredCount: list.filter((a: any) => a.status === "hired").length,
      })
      return NextResponse.json({ success: true })
    }

    if (body.status) {
      await DriveModel.advanceStatus(id, body.status as DriveStatus, body.note)
    } else {
      const safeUpdates: Record<string, any> = {}
      for (const [key, value] of Object.entries(body ?? {})) {
        if (ALLOWED_PATCH_FIELDS.has(key)) safeUpdates[key] = value
      }
      if (Object.keys(safeUpdates).length === 0) {
        return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
      }
      await DriveModel.update(id, safeUpdates)
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireAuth()
    if (response) return response
    if (user.role !== "recruiter" && user.role !== "admin" && user.role !== "college") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    await DriveModel.delete(id)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}
