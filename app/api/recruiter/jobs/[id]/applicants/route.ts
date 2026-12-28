/**
 * GET /api/recruiter/jobs/[id]/applicants
 * Returns all applicants for a specific job (recruiter only).
 * PATCH - update applicant status (shortlist/reject/hire)
 */
import { NextResponse } from "next/server"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { isValidJobApplicationStatus } from "@/backend/lib/rbac"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { NotificationModel } from "@/backend/lib/models/notification"
import { notifyCollegesByCodes } from "@/backend/lib/college-notify"
import { ObjectId } from "mongodb"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, userId, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck

    if (!isDatabaseAvailable()) return NextResponse.json({ applicants: [] })

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid job ID" }, { status: 400 })
    }
    const db = await getDatabase()
    const job = await db.collection("jobs").findOne(
      { _id: new ObjectId(id), recruiterId: userId },
      { projection: { applicants: 1, title: 1, companyName: 1, applications: 1 } }
    )

    if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 })

    return NextResponse.json({
      jobTitle: job.title,
      companyName: job.companyName,
      applicants: job.applicants ?? [],
      total: job.applications ?? 0,
    })
  } catch (error) {
    console.error("Applicants GET error:", error)
    return NextResponse.json({ error: "Failed to fetch applicants" }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, userId, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid job ID" }, { status: 400 })
    }
    const { studentId, status } = await request.json()

    if (!studentId || !status) {
      return NextResponse.json({ error: "studentId and status required" }, { status: 400 })
    }
    if (!isValidJobApplicationStatus(String(status))) {
      return NextResponse.json({ error: "Invalid applicant status" }, { status: 400 })
    }

    const db = await getDatabase()
    const updateRes = await db.collection("jobs").updateOne(
      { _id: new ObjectId(id), recruiterId: userId, "applicants.studentId": studentId },
      { $set: { "applicants.$.status": status, updatedAt: new Date() } }
    )
    if (updateRes.matchedCount === 0) {
      return NextResponse.json({ error: "Job or applicant not found" }, { status: 404 })
    }

    // Notify student AND student's college on meaningful status updates
    try {
      const jobDoc = await db.collection("jobs").findOne(
        { _id: new ObjectId(id) },
        { projection: { title: 1, companyName: 1, applicants: 1 } },
      )
      const applicant = (jobDoc?.applicants ?? []).find((a: any) => a.studentId === studentId)
      const prettyStatus = String(status).replace(/_/g, " ")
      await NotificationModel.create({
        userId: String(studentId),
        type: status === "shortlisted" ? "shortlist" : "application",
        title: `Application update: ${jobDoc?.title || "Job"}`,
        message: `${jobDoc?.companyName || "Recruiter"} updated your status to ${prettyStatus}.`,
        href: "/student/jobs",
      })
      if (applicant?.college && ["shortlisted", "offer_sent", "offer_issued", "hired"].includes(String(status))) {
        await notifyCollegesByCodes({
          collegeCodes: [String(applicant.college)],
          type: "application",
          title: `Student update (${prettyStatus}): ${jobDoc?.title || "Job"}`,
          message: `${applicant.name || "A student"} from your college was marked ${prettyStatus} by ${jobDoc?.companyName || "a recruiter"}.`,
          href: "/college/students",
        })
      }
    } catch (notifyErr) {
      console.error("Applicants PATCH notification error:", notifyErr)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Applicants PATCH error:", error)
    return NextResponse.json({ error: "Failed to update status" }, { status: 500 })
  }
}
