import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { NotificationModel } from "@/backend/lib/models/notification"
import { getMissingRecruiterProfileFields } from "@/shared/recruiter-profile-guard"
import { INTERVIEW_ROUND_TYPES } from "@/shared/recruiter-utils"

const VALID_STATUSES = new Set(["scheduled", "completed", "cancelled", "rescheduled"])
const VALID_ROUNDS = new Set<string>(INTERVIEW_ROUND_TYPES)

function safeLink(raw: unknown): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  return /^https?:\/\//i.test(s) ? s : ""
}

function overlaps(aStart: number, aDurMin: number, bStart: number, bDurMin: number): boolean {
  const aEnd = aStart + aDurMin * 60_000
  const bEnd = bStart + bDurMin * 60_000
  return aStart < bEnd && bStart < aEnd
}

export async function GET() {
  try {
    const { userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ interviews: [] })

    const db = await getDatabase()
    const docs = await db
      .collection("recruiter_interviews")
      .find({ recruiterId: userId })
      .sort({ scheduledAt: 1 })
      .limit(200)
      .toArray()

    return NextResponse.json({
      interviews: docs.map((d: any) => ({
        id: d._id?.toString(),
        candidateId: d.candidateId || "",
        jobId: d.jobId || "",
        applicationId: d.applicationId || "",
        candidateName: d.candidateName || "",
        candidateEmail: d.candidateEmail || "",
        jobTitle: d.jobTitle || "",
        roundType: d.roundType || "Technical interview",
        mode: d.mode || "Video",
        interviewer: d.interviewer || "",
        meetingLink: d.meetingLink || "",
        venue: d.venue || "",
        timezone: d.timezone || "Asia/Kolkata",
        scheduledAt: d.scheduledAt || "",
        durationMinutes: Number(d.durationMinutes ?? 60) || 60,
        status: VALID_STATUSES.has(d.status) ? d.status : "scheduled",
        instructions: d.instructions || "",
        notes: d.notes || "",
        feedback: d.feedback || "",
        statusHistory: Array.isArray(d.statusHistory) ? d.statusHistory : [],
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      })),
    })
  } catch (error) {
    console.error("GET /api/recruiter/interviews error:", error)
    return NextResponse.json({ error: "Failed to load interviews" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }
    const missingProfile = getMissingRecruiterProfileFields(user as any)
    if (missingProfile.length > 0) {
      return NextResponse.json(
        {
          error: `Complete your company profile before scheduling interviews. Missing: ${missingProfile.join(", ")}.`,
          code: "RECRUITER_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }

    const body = await request.json().catch(() => ({}))
    const candidateId = String(body?.candidateId ?? "").trim()
    const jobId = String(body?.jobId ?? "").trim()
    const applicationId = String(body?.applicationId ?? "").trim()
    const candidateName = String(body?.candidateName ?? "").trim()
    const jobTitle = String(body?.jobTitle ?? "").trim()
    const scheduledAt = String(body?.scheduledAt ?? "").trim()
    const roundType = VALID_ROUNDS.has(String(body?.roundType ?? ""))
      ? String(body.roundType)
      : "Technical interview"
    const interviewer = String(body?.interviewer ?? (user as any).name ?? "").trim()
    const durationMinutes = Math.max(15, Math.min(480, Number(body?.durationMinutes ?? 60) || 60))

    if (!candidateName || !jobTitle || !scheduledAt) {
      return NextResponse.json(
        { error: "Select a job posting, a candidate, and a schedule date/time." },
        { status: 400 },
      )
    }

    const startMs = new Date(scheduledAt).getTime()
    if (Number.isNaN(startMs)) {
      return NextResponse.json({ error: "Invalid schedule date and time." }, { status: 400 })
    }

    const db = await getDatabase()
    const activeExisting = await db
      .collection("recruiter_interviews")
      .find({
        recruiterId: userId,
        status: { $in: ["scheduled", "rescheduled"] },
      })
      .toArray()

    // Prevent duplicate interview for same candidate + job + round
    if (candidateId && jobId) {
      const duplicate = activeExisting.find(
        (ex: any) =>
          ex.candidateId === candidateId &&
          ex.jobId === jobId &&
          (ex.roundType || "Technical interview") === roundType,
      )
      if (duplicate) {
        return NextResponse.json(
          {
            error: `A ${roundType} interview is already scheduled for ${candidateName} on this job. Reschedule or cancel the existing round instead.`,
            conflictType: "duplicate",
          },
          { status: 409 },
        )
      }
    }

    // Check time overlap conflicts for same interviewer or same candidate
    const conflict = activeExisting.find((ex: any) => {
      const exMs = new Date(ex.scheduledAt).getTime()
      if (Number.isNaN(exMs)) return false
      if (!overlaps(startMs, durationMinutes, exMs, Number(ex.durationMinutes ?? 60) || 60)) return false
      const sameInterviewer =
        interviewer && ex.interviewer && ex.interviewer.toLowerCase() === interviewer.toLowerCase()
      const sameCandidate =
        (candidateId && ex.candidateId === candidateId) ||
        ex.candidateName?.toLowerCase() === candidateName.toLowerCase()
      return sameInterviewer || sameCandidate
    })

    if (conflict && !body?.allowConflict) {
      return NextResponse.json(
        {
          error: `Scheduling conflict detected with ${conflict.candidateName} (${conflict.roundType || "Interview"}) assigned to ${conflict.interviewer || "interviewer"} at ${new Date(conflict.scheduledAt).toLocaleString("en-US")}. Choose another time or reschedule the conflicting round.`,
          conflictType: "overlap",
        },
        { status: 409 },
      )
    }

    const now = new Date()
    const historyEntry = {
      status: "scheduled",
      at: now.toISOString(),
      by: (user as any).name || "Recruiter",
      note: `${roundType} scheduled for ${new Date(scheduledAt).toLocaleString("en-US")}`,
    }

    const doc = {
      recruiterId: userId,
      candidateId,
      jobId,
      applicationId,
      candidateName,
      candidateEmail: String(body?.candidateEmail ?? "").trim(),
      jobTitle,
      roundType,
      mode: String(body?.mode ?? "Video").trim(),
      interviewer,
      meetingLink: safeLink(body?.meetingLink),
      venue: String(body?.venue ?? "").trim(),
      timezone: String(body?.timezone ?? "Asia/Kolkata").trim(),
      scheduledAt,
      durationMinutes,
      status: "scheduled",
      instructions: String(body?.instructions ?? "").trim(),
      notes: String(body?.notes ?? "").trim(),
      feedback: "",
      statusHistory: [historyEntry],
      createdAt: now,
      updatedAt: now,
    }

    const res = await db.collection("recruiter_interviews").insertOne(doc)

    // Synchronize audit entry with applicant pipeline (never auto-reject or auto-hire)
    if (jobId && candidateId && ObjectId.isValid(jobId)) {
      await db.collection("jobs").updateOne(
        { _id: new ObjectId(jobId), recruiterId: userId, "applicants.studentId": candidateId },
        {
          $push: {
            "applicants.$.history": {
              stage: `${roundType} Scheduled`,
              note: `Scheduled for ${new Date(scheduledAt).toLocaleString("en-US")} (${doc.timezone}) with ${interviewer || "assigned panel"}`,
              changedBy: (user as any).name || "Recruiter",
              changedAt: now.toISOString(),
            },
          } as any,
          $set: { updatedAt: now },
        },
      )
    }

    // Notify student that an interview has been scheduled
    if (candidateId) {
      try {
        await NotificationModel.create({
          userId: candidateId,
          type: "application",
          title: `Interview scheduled: ${jobTitle}`,
          message: `${roundType} scheduled for ${new Date(scheduledAt).toLocaleString("en-US")} (${doc.timezone}).`,
          href: "/student/jobs",
        })
      } catch (notifyErr) {
        console.error("Interview notification error:", notifyErr)
      }
    }

    return NextResponse.json(
      { success: true, interview: { ...doc, id: res.insertedId.toString() } },
      { status: 201 },
    )
  } catch (error) {
    console.error("POST /api/recruiter/interviews error:", error)
    return NextResponse.json({ error: "Failed to schedule interview" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const body = await request.json().catch(() => ({}))
    const id = String(body?.id ?? "")
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid interview identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const existing = await db
      .collection("recruiter_interviews")
      .findOne({ _id: new ObjectId(id), recruiterId: userId })
    if (!existing) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 })
    }

    const now = new Date()
    const updates: Record<string, any> = { updatedAt: now }
    for (const k of [
      "mode",
      "interviewer",
      "venue",
      "timezone",
      "scheduledAt",
      "instructions",
      "notes",
      "feedback",
    ]) {
      if (typeof body[k] === "string") updates[k] = body[k].trim()
    }
    if (typeof body.roundType === "string" && VALID_ROUNDS.has(body.roundType)) {
      updates.roundType = body.roundType
    }
    if (typeof body.meetingLink === "string") updates.meetingLink = safeLink(body.meetingLink)
    if (body.durationMinutes !== undefined) {
      updates.durationMinutes = Math.max(15, Math.min(480, Number(body.durationMinutes) || 60))
    }

    const newStatus = VALID_STATUSES.has(body.status) ? String(body.status) : existing.status
    updates.status = newStatus

    // Check overlap when rescheduling time
    const nextStart = updates.scheduledAt ?? existing.scheduledAt
    const nextDur = updates.durationMinutes ?? existing.durationMinutes ?? 60
    const nextInterviewer = updates.interviewer ?? existing.interviewer ?? ""
    if (updates.scheduledAt && (newStatus === "scheduled" || newStatus === "rescheduled")) {
      const startMs = new Date(nextStart).getTime()
      if (Number.isNaN(startMs)) {
        return NextResponse.json({ error: "Invalid rescheduled date/time." }, { status: 400 })
      }
      const others = await db
        .collection("recruiter_interviews")
        .find({
          recruiterId: userId,
          _id: { $ne: new ObjectId(id) },
          status: { $in: ["scheduled", "rescheduled"] },
        })
        .toArray()
      const conflict = others.find((ex: any) => {
        const exMs = new Date(ex.scheduledAt).getTime()
        if (Number.isNaN(exMs)) return false
        if (!overlaps(startMs, nextDur, exMs, Number(ex.durationMinutes ?? 60) || 60)) return false
        const sameInterviewer =
          nextInterviewer &&
          ex.interviewer &&
          ex.interviewer.toLowerCase() === nextInterviewer.toLowerCase()
        const sameCandidate =
          (existing.candidateId && ex.candidateId === existing.candidateId) ||
          ex.candidateName?.toLowerCase() === existing.candidateName?.toLowerCase()
        return sameInterviewer || sameCandidate
      })
      if (conflict) {
        return NextResponse.json(
          {
            error: `Reschedule conflict with ${conflict.candidateName} at ${new Date(conflict.scheduledAt).toLocaleString("en-US")}.`,
          },
          { status: 409 },
        )
      }
    }

    const historyNote =
      typeof body?.statusNote === "string" && body.statusNote.trim()
        ? body.statusNote.trim()
        : body.status === "rescheduled" && updates.scheduledAt
          ? `Rescheduled to ${new Date(updates.scheduledAt).toLocaleString("en-US")}`
          : body.status === "cancelled"
            ? "Interview cancelled"
            : typeof body.feedback === "string" && body.feedback.trim()
              ? "Evaluation feedback recorded"
              : `Status updated to ${newStatus}`

    const historyEntry = {
      status: newStatus,
      at: now.toISOString(),
      by: (user as any).name || "Recruiter",
      note: historyNote,
    }

    await db.collection("recruiter_interviews").updateOne(
      { _id: new ObjectId(id), recruiterId: userId },
      {
        $set: updates,
        $push: { statusHistory: historyEntry } as any,
      },
    )

    // Sync status history entry back to job applicant pipeline record if linked
    if (existing.jobId && existing.candidateId && ObjectId.isValid(existing.jobId)) {
      await db.collection("jobs").updateOne(
        {
          _id: new ObjectId(existing.jobId),
          recruiterId: userId,
          "applicants.studentId": existing.candidateId,
        },
        {
          $push: {
            "applicants.$.history": {
              stage: `${existing.roundType || "Interview"}: ${newStatus}`,
              note: historyNote,
              changedBy: (user as any).name || "Recruiter",
              changedAt: now.toISOString(),
            },
          } as any,
          $set: { updatedAt: now },
        },
      )
    }

    // Notify student when an interview is rescheduled, cancelled, completed, or updated
    if (existing.candidateId) {
      try {
        await NotificationModel.create({
          userId: String(existing.candidateId),
          type: "application",
          title: `Interview ${newStatus}: ${existing.jobTitle || "Interview"}`,
          message: `${existing.roundType || "Interview"} — ${historyNote}.`,
          href: "/student/jobs",
        })
      } catch (notifyErr) {
        console.error("Interview PATCH notification error:", notifyErr)
      }
    }

    return NextResponse.json({ success: true, historyEntry })
  } catch (error) {
    console.error("PATCH /api/recruiter/interviews error:", error)
    return NextResponse.json({ error: "Failed to update interview" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id") || ""
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid interview identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const res = await db
      .collection("recruiter_interviews")
      .deleteOne({ _id: new ObjectId(id), recruiterId: userId })
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/recruiter/interviews error:", error)
    return NextResponse.json({ error: "Failed to delete interview" }, { status: 500 })
  }
}
