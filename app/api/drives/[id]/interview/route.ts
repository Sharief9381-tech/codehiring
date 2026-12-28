/**
 * POST /api/drives/[id]/interview - Step 10: Schedule interview for a candidate
 * GET  - list all interviews for a drive
 * PATCH - update interview result/feedback
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth, requireRole } from "@/backend/lib/auth-guards"
import { DriveModel } from "@/backend/lib/models/drive"
import { NotificationModel } from "@/backend/lib/models/notification"
import { isDatabaseAvailable, getDatabase } from "@/backend/lib/database"
import { ObjectId } from "mongodb"

const COLLECTION = "interviews"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, userId, response } = await requireAuth()
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ interviews: [] })
    const { id } = await params
    const drive = await DriveModel.findById(id)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })

    const db = await getDatabase()
    if (isDriveOwnerOrAdmin(user, drive as any)) {
      const interviews = await db.collection(COLLECTION).find({ driveId: id }).sort({ scheduledAt: 1 }).toArray()
      return NextResponse.json({ interviews: interviews.map(d => ({ ...d, _id: d._id?.toString() })) })
    }
    if (user.role === "student") {
      // Students may only view their own scheduled interviews
      const interviews = await db
        .collection(COLLECTION)
        .find({ driveId: id, studentId: userId })
        .sort({ scheduledAt: 1 })
        .toArray()
      return NextResponse.json({ interviews: interviews.map(d => ({ ...d, _id: d._id?.toString() })) })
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

    const { id: driveId } = await params
    const drive = await DriveModel.findById(driveId)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const {
      studentId, studentName, studentEmail,
      scheduledAt, durationMinutes, type,
      interviewerName, meetLink, notes,
    } = await req.json()

    const db = await getDatabase()
    const now = new Date()

    const interview = {
      driveId,
      recruiterId: userId,
      studentId,
      studentName,
      studentEmail,
      scheduledAt: new Date(scheduledAt),
      durationMinutes: durationMinutes || 45,
      type: type || "Technical",   // Technical | HR | Panel
      status: "scheduled",          // scheduled | completed | cancelled | no_show
      interviewerName,
      meetLink,
      notes,
      result: null,                 // pass | fail | hold
      feedback: null,
      rating: null,                 // 1-5
      createdAt: now,
      updatedAt: now,
    }

    const res = await db.collection(COLLECTION).insertOne(interview)

    // Update applicant stage in drive
    await DriveModel.updateApplicantStatus(driveId, studentId, "applied", {
      interviewStage: type || "Technical",
    })

    // Send notification (non-blocking)
    if (studentId) {
      try {
        await NotificationModel.create({
          userId: String(studentId),
          type: "application",
          title: `Interview scheduled: ${drive.title}`,
          message: `${type || "Technical"} interview scheduled for ${new Date(scheduledAt).toLocaleString("en-US")}.`,
          href: "/student/jobs",
        })
      } catch (notifyErr) {
        console.error("Drive interview notification error:", notifyErr)
      }
    }

    return NextResponse.json({ success: true, interviewId: res.insertedId.toString() }, { status: 201 })
  } catch (err) {
    console.error("Interview schedule error:", err)
    return NextResponse.json({ error: "Failed to schedule interview" }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, response } = await requireRole(["recruiter", "admin"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const { id: driveId } = await params
    const drive = await DriveModel.findById(driveId)
    if (!drive) return NextResponse.json({ error: "Drive not found" }, { status: 404 })
    if (!isDriveOwnerOrAdmin(user, drive as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const { interviewId, status, result, feedback, rating } = await req.json()
    if (!interviewId || typeof interviewId !== "string" || !ObjectId.isValid(interviewId)) {
      return NextResponse.json({ error: "Valid interviewId required" }, { status: 400 })
    }
    const db = await getDatabase()

    const updateRes = await db.collection(COLLECTION).updateOne(
      { _id: new ObjectId(interviewId), driveId },
      { $set: { status, result, feedback, rating, updatedAt: new Date() } }
    )
    if (updateRes.matchedCount === 0) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}
