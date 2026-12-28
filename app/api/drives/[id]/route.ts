/**
 * /api/drives/[id] - GET, PATCH, DELETE a specific drive
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth } from "@/backend/lib/auth-guards"
import { getCanonicalRoleFamily } from "@/backend/lib/access-control"
import { hasPermission, isValidDriveStatus } from "@/backend/lib/rbac"
import { logAccessEvent } from "@/backend/lib/access-audit"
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

    const isOwner = isDriveOwnerOrAdmin(user, drive as any)
    if (!isOwner) {
      const family = getCanonicalRoleFamily(user.role)
      const targetedCodes: string[] = Array.isArray((drive as any)?.eligibility?.collegeCodes)
        ? (drive as any).eligibility.collegeCodes.map((c: any) => String(c).trim().toUpperCase()).filter(Boolean)
        : []
      const userCollegeCode = String((user as any).collegeCode ?? "").trim().toUpperCase()
      const studentAllowed =
        family === "student" &&
        drive.status !== "draft" &&
        drive.status !== "cancelled" &&
        (targetedCodes.length === 0 || (Boolean(userCollegeCode) && targetedCodes.includes(userCollegeCode)))
      const collegeAllowed =
        family === "college" &&
        drive.status !== "draft" &&
        targetedCodes.length > 0 &&
        Boolean(userCollegeCode) &&
        targetedCodes.includes(userCollegeCode)

      if (!studentAllowed && !collegeAllowed) {
        void logAccessEvent({
          actorId: String((user as any)._id ?? ""),
          actorRole: String(user.role ?? "unknown"),
          organizationId: (user as any).collegeId ?? (user as any).companyId ?? null,
          action: "drive_read_denied",
          entityType: "drive",
          entityId: id,
          outcome: "denied",
          reason: "not_owner_or_eligible",
        })
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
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
      if (!isValidDriveStatus(String(body.status))) {
        return NextResponse.json({ error: "Invalid drive status" }, { status: 400 })
      }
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
    const { user, userId, response } = await requireAuth()
    if (response) return response
    if (!hasPermission(user.role, "drive:delete")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      void logAccessEvent({
        actorId: userId,
        actorRole: String(user.role ?? "unknown"),
        organizationId: (user as any).collegeId ?? (user as any).companyId ?? null,
        action: "drive_delete_denied",
        entityType: "drive",
        entityId: id,
        outcome: "denied",
        reason: "not_drive_owner",
      })
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    await DriveModel.delete(id)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}
