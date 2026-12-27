/**
 * /api/drives
 * POST creates a drive — goes live immediately (status=active, no review needed)
 * GET - list drives (admin: all, recruiter: own, student: eligible)
 */
import { NextResponse } from "next/server"
import { isDriveOwnerOrAdmin, requireAuth, requireRole } from "@/backend/lib/auth-guards"
import { DriveModel } from "@/backend/lib/models/drive"
import { isDatabaseAvailable } from "@/backend/lib/database"

export async function GET(req: Request) {
  try {
    const { user, userId, response } = await requireAuth()
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ drives: [] })

    let drives: any[]
    if (user.role === "admin") {
      drives = await DriveModel.findAll()
    } else if (user.role === "recruiter") {
      drives = await DriveModel.findByRecruiter(userId)
    } else if (user.role === "student") {
      const u = user as any
      drives = await DriveModel.findEligibleFor({
        graduationYear: u.graduationYear,
        degree: u.degree,
        branch: u.branch,
        skills: u.skills,
        collegeCode: u.collegeCode,
      })
    } else if (user.role === "college") {
      const u = user as any
      drives = await DriveModel.findAll({
        $or: [
          { recruiterId: userId },
          { "eligibility.collegeCodes": u.collegeCode },
          { "eligibility.collegeCodes": { $size: 0 } },
        ],
        status: { $ne: "cancelled" },
      })
    } else {
      drives = []
    }

    // Strip embedded applicants list from drives the caller does not own
    const safeDrives = drives.map((d) => {
      if (isDriveOwnerOrAdmin(user, d)) return d
      const { applicants, ...rest } = d
      return rest
    })

    return NextResponse.json({ drives: safeDrives })
  } catch (error) {
    console.error("Drives GET error:", error)
    return NextResponse.json({ error: "Failed to fetch drives" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const { user, userId, response } = await requireRole(["recruiter", "college"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })

    const body = await req.json()
    const {
      title, type, description, location, salary, openPositions,
      hiringTimeline, applicationDeadline, assessmentDate, resultDate,
      joiningDate, selectionProcess, eligibility, status: requestedStatus,
    } = body

    if (!title || !type || !description || !location) {
      return NextResponse.json({ error: "title, type, description and location are required" }, { status: 400 })
    }

    const ALLOWED_INITIAL_STATUSES = new Set(["draft", "scheduled", "applications_open", "active"])
    const initialStatus = ALLOWED_INITIAL_STATUSES.has(String(requestedStatus ?? ""))
      ? String(requestedStatus)
      : "applications_open"
    const normalizedStatus = initialStatus === "applications_open" ? "active" : initialStatus

    const u = user as any
    const normalizedEligibility = { ...(eligibility || {}) }
    if (
      user.role === "college" &&
      u.collegeCode &&
      (!Array.isArray(normalizedEligibility.collegeCodes) || normalizedEligibility.collegeCodes.length === 0)
    ) {
      normalizedEligibility.collegeCodes = [u.collegeCode]
    }

    const drive = await DriveModel.create({
      recruiterId: userId,
      recruiterName: u.name,
      companyName: body.companyName || u.companyName || u.name,
      companyWebsite: u.companyWebsite,
      postedByRole: user.role,
      title,
      type: type || "Full-time",
      description,
      location,
      salary: salary || "Not disclosed",
      openPositions: Number(openPositions) || 1,
      hiringTimeline: hiringTimeline || "",
      applicationDeadline: applicationDeadline || "",
      assessmentDate,
      resultDate,
      joiningDate,
      selectionProcess: Array.isArray(selectionProcess) && selectionProcess.length > 0
        ? selectionProcess
        : ["Online Assessment", "Technical Interview", "HR Interview"],
      eligibility: normalizedEligibility,
      status: normalizedStatus as any,
      statusHistory: [
        {
          status: normalizedStatus as any,
          at: new Date(),
          note: normalizedStatus === "draft" ? "Drive saved as draft" : "Drive created and published",
        },
      ],
    })

    return NextResponse.json({ drive }, { status: 201 })
  } catch (error) {
    console.error("Drives POST error:", error)
    return NextResponse.json({ error: "Failed to create drive" }, { status: 500 })
  }
}
