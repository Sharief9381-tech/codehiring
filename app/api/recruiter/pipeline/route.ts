import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { NotificationModel } from "@/backend/lib/models/notification"
import { notifyCollegesByCodes } from "@/backend/lib/college-notify"
import { ATS_STAGES, normalizeAtsStage } from "@/shared/recruiter-utils"

const VALID_STAGES = new Set<string>(ATS_STAGES)

export async function GET(request: Request) {
  try {
    const { userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ items: [], jobs: [] })

    const { searchParams } = new URL(request.url)
    const jobFilter = searchParams.get("jobId") || "all"

    const db = await getDatabase()
    const jobs = await db
      .collection("jobs")
      .find({ recruiterId: userId })
      .project({ title: 1, companyName: 1, status: 1, applicants: 1, deadline: 1 })
      .sort({ createdAt: -1 })
      .toArray()

    const items: any[] = []
    for (const job of jobs) {
      const jid = job._id?.toString()
      if (jobFilter !== "all" && jid !== jobFilter) continue
      const applicants = Array.isArray(job.applicants) ? job.applicants : []
      for (const app of applicants) {
        items.push({
          id: `${jid}:${app.studentId}`,
          jobId: jid,
          jobTitle: job.title,
          studentId: app.studentId,
          candidateName: app.name || "Unnamed Candidate",
          email: app.email || "",
          college: app.college || "Unspecified",
          branch: app.branch || "Unspecified",
          stage: normalizeAtsStage(app.status),
          appliedAt: app.appliedAt || new Date().toISOString(),
          assignedTo: app.assignedTo || "Unassigned",
          notes: app.notes || "",
          history: Array.isArray(app.history) ? app.history : [],
        })
      }
    }

    return NextResponse.json({
      items,
      jobs: jobs.map((j: any) => ({
        id: j._id?.toString(),
        title: j.title,
        status: j.status,
      })),
    })
  } catch (error) {
    console.error("GET /api/recruiter/pipeline error:", error)
    return NextResponse.json({ error: "Failed to load applicant pipeline" }, { status: 500 })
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
    const jobId = String(body?.jobId ?? "")
    const studentId = String(body?.studentId ?? "")
    const stage = String(body?.stage ?? "")
    const note = typeof body?.note === "string" ? body.note.trim() : ""

    if (!ObjectId.isValid(jobId) || !studentId || !VALID_STAGES.has(stage)) {
      return NextResponse.json({ error: "Valid jobId, studentId, and stage are required" }, { status: 400 })
    }

    const db = await getDatabase()
    const historyEntry = {
      stage,
      note,
      changedBy: (user as any).name || "Recruiter",
      changedAt: new Date().toISOString(),
    }

    const updateSet: Record<string, any> = {
      "applicants.$.status": stage,
      updatedAt: new Date(),
    }
    if (note) updateSet["applicants.$.notes"] = note
    if (typeof body?.assignedTo === "string") updateSet["applicants.$.assignedTo"] = body.assignedTo.trim()

    const res = await db.collection("jobs").updateOne(
      { _id: new ObjectId(jobId), recruiterId: userId, "applicants.studentId": studentId },
      {
        $set: updateSet,
        $push: { "applicants.$.history": historyEntry } as any,
      },
    )

    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 })
    }

    // Notify student (and their college on shortlist/offer/hire milestones) about the updated stage
    try {
      const jobDoc = await db.collection("jobs").findOne(
        { _id: new ObjectId(jobId) },
        { projection: { title: 1, companyName: 1, applicants: 1 } },
      )
      const prettyStage = stage.replace(/_/g, " ")
      await NotificationModel.create({
        userId: studentId,
        type: stage === "shortlisted" ? "shortlist" : "application",
        title: `Application update: ${jobDoc?.title || "Job"}`,
        message: `${jobDoc?.companyName || "Recruiter"} moved your application to ${prettyStage}.`,
        href: "/student/jobs",
      })
      const applicant = (jobDoc?.applicants ?? []).find((a: any) => a.studentId === studentId)
      if (applicant?.college && ["shortlisted", "offer_issued", "offer_accepted", "hired"].includes(stage)) {
        await notifyCollegesByCodes({
          collegeCodes: [String(applicant.college)],
          type: stage === "shortlisted" ? "shortlist" : "application",
          title: `Student ${prettyStage}: ${jobDoc?.title || "Job"}`,
          message: `${applicant.name || "A student"} from your college moved to ${prettyStage} at ${jobDoc?.companyName || "a recruiter"}.`,
          href: "/college/students",
        })
      }
    } catch (notifyErr) {
      console.error("Pipeline notification error:", notifyErr)
    }

    return NextResponse.json({ success: true, historyEntry })
  } catch (error) {
    console.error("PATCH /api/recruiter/pipeline error:", error)
    return NextResponse.json({ error: "Failed to update application stage" }, { status: 500 })
  }
}
