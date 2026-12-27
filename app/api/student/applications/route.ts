/**
 * GET /api/student/applications
 * Returns the authenticated student's own applications across both jobs and drives.
 * Never exposes other applicants' data.
 */
import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

export const dynamic = "force-dynamic"

export interface StudentApplicationItem {
  id: string
  source: "job" | "drive"
  title: string
  companyName: string
  location: string
  type: string
  salary: string
  status: string
  appliedAt: string | null
  deadline: string | null
  assessmentId?: string | null
  assessmentScore?: number | null
  assessmentRank?: number | null
}

export async function GET() {
  try {
    const { userId, response } = await requireRole(["student"])
    if (response) return response

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ applications: [], guestMode: !ObjectId.isValid(userId) })
    }

    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ applications: [], guestMode: true })
    }

    const db = await getDatabase()

    const [jobDocs, driveDocs] = await Promise.all([
      db
        .collection("jobs")
        .find(
          { "applicants.studentId": userId },
          {
            projection: {
              title: 1,
              companyName: 1,
              location: 1,
              type: 1,
              salary: 1,
              deadline: 1,
              "applicants.$": 1,
            },
          },
        )
        .toArray(),
      db
        .collection("drives")
        .find(
          { "applicants.studentId": userId },
          {
            projection: {
              title: 1,
              companyName: 1,
              location: 1,
              type: 1,
              salary: 1,
              applicationDeadline: 1,
              assessmentId: 1,
              "applicants.$": 1,
            },
          },
        )
        .toArray(),
    ])

    const applications: StudentApplicationItem[] = []

    for (const j of jobDocs) {
      const mine = j.applicants?.[0]
      applications.push({
        id: j._id.toString(),
        source: "job",
        title: String(j.title ?? "Untitled role"),
        companyName: String(j.companyName ?? "Company"),
        location: String(j.location ?? ""),
        type: String(j.type ?? "Full-time"),
        salary: String(j.salary ?? ""),
        status: String(mine?.status ?? "applied"),
        appliedAt: mine?.appliedAt ? new Date(mine.appliedAt).toISOString() : null,
        deadline: j.deadline ? String(j.deadline) : null,
      })
    }

    for (const d of driveDocs) {
      const mine = d.applicants?.[0]
      applications.push({
        id: d._id.toString(),
        source: "drive",
        title: String(d.title ?? "Campus Drive"),
        companyName: String(d.companyName ?? "Company"),
        location: String(d.location ?? ""),
        type: String(d.type ?? "Campus Drive"),
        salary: String(d.salary ?? ""),
        status: String(mine?.status ?? "applied"),
        appliedAt: mine?.appliedAt ? new Date(mine.appliedAt).toISOString() : null,
        deadline: d.applicationDeadline ? String(d.applicationDeadline) : null,
        assessmentId: d.assessmentId ? String(d.assessmentId) : null,
        assessmentScore: typeof mine?.assessmentScore === "number" ? mine.assessmentScore : null,
        assessmentRank: typeof mine?.assessmentRank === "number" ? mine.assessmentRank : null,
      })
    }

    applications.sort((a, b) => {
      const ta = a.appliedAt ? new Date(a.appliedAt).getTime() : 0
      const tb = b.appliedAt ? new Date(b.appliedAt).getTime() : 0
      return tb - ta
    })

    return NextResponse.json({ applications, guestMode: false })
  } catch (error) {
    console.error("GET /api/student/applications error:", error)
    return NextResponse.json({ error: "Failed to load applications" }, { status: 500 })
  }
}
