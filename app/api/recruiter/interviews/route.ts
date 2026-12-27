import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

const VALID_STATUSES = new Set(["scheduled", "completed", "cancelled", "rescheduled"])

function safeLink(raw: unknown): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  return /^https?:\/\//i.test(s) ? s : ""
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
        candidateName: d.candidateName || "",
        candidateEmail: d.candidateEmail || "",
        jobTitle: d.jobTitle || "",
        mode: d.mode || "Video",
        interviewer: d.interviewer || "",
        meetingLink: d.meetingLink || "",
        scheduledAt: d.scheduledAt || "",
        durationMinutes: Number(d.durationMinutes ?? 60) || 60,
        status: VALID_STATUSES.has(d.status) ? d.status : "scheduled",
        notes: d.notes || "",
        feedback: d.feedback || "",
        createdAt: d.createdAt,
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

    const body = await request.json().catch(() => ({}))
    const candidateName = String(body?.candidateName ?? "").trim()
    const jobTitle = String(body?.jobTitle ?? "").trim()
    const scheduledAt = String(body?.scheduledAt ?? "").trim()
    if (!candidateName || !jobTitle || !scheduledAt) {
      return NextResponse.json({ error: "Candidate name, job role, and schedule time are required" }, { status: 400 })
    }

    const now = new Date()
    const doc = {
      recruiterId: userId,
      candidateName,
      candidateEmail: String(body?.candidateEmail ?? "").trim(),
      jobTitle,
      mode: String(body?.mode ?? "Video").trim(),
      interviewer: String(body?.interviewer ?? (user as any).name ?? "").trim(),
      meetingLink: safeLink(body?.meetingLink),
      scheduledAt,
      durationMinutes: Math.max(15, Number(body?.durationMinutes ?? 60) || 60),
      status: VALID_STATUSES.has(body?.status) ? body.status : "scheduled",
      notes: String(body?.notes ?? "").trim(),
      feedback: String(body?.feedback ?? "").trim(),
      createdAt: now,
      updatedAt: now,
    }

    const db = await getDatabase()
    const res = await db.collection("recruiter_interviews").insertOne(doc)
    return NextResponse.json({ success: true, interview: { ...doc, id: res.insertedId.toString() } }, { status: 201 })
  } catch (error) {
    console.error("POST /api/recruiter/interviews error:", error)
    return NextResponse.json({ error: "Failed to schedule interview" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const body = await request.json().catch(() => ({}))
    const id = String(body?.id ?? "")
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid interview identifier" }, { status: 400 })
    }

    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const k of ["candidateName", "candidateEmail", "jobTitle", "mode", "interviewer", "scheduledAt", "notes", "feedback"]) {
      if (typeof body[k] === "string") updates[k] = body[k].trim()
    }
    if (typeof body.meetingLink === "string") updates.meetingLink = safeLink(body.meetingLink)
    if (body.durationMinutes !== undefined) updates.durationMinutes = Math.max(15, Number(body.durationMinutes) || 60)
    if (VALID_STATUSES.has(body.status)) updates.status = body.status

    const db = await getDatabase()
    const res = await db.collection("recruiter_interviews").updateOne(
      { _id: new ObjectId(id), recruiterId: userId },
      { $set: updates },
    )
    if (res.matchedCount === 0) return NextResponse.json({ error: "Interview not found" }, { status: 404 })
    return NextResponse.json({ success: true })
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
    const res = await db.collection("recruiter_interviews").deleteOne({ _id: new ObjectId(id), recruiterId: userId })
    if (res.deletedCount === 0) return NextResponse.json({ error: "Interview not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/recruiter/interviews error:", error)
    return NextResponse.json({ error: "Failed to delete interview" }, { status: 500 })
  }
}
