import { NextResponse } from "next/server"
import { JobModel } from "@/backend/lib/models/job"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { isJobOwnerOrAdmin, requireRole } from "@/backend/lib/auth-guards"
import { ObjectId } from "mongodb"

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid job ID" }, { status: 400 })
    const job = await JobModel.findById(id)
    if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isJobOwnerOrAdmin(user, job as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json()
    await JobModel.update(id, body)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/recruiter/jobs/[id] error:", error)
    return NextResponse.json({ error: "Failed to update job" }, { status: 500 })
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid job ID" }, { status: 400 })
    const job = await JobModel.findById(id)
    if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isJobOwnerOrAdmin(user, job as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    await JobModel.delete(id)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/recruiter/jobs/[id] error:", error)
    return NextResponse.json({ error: "Failed to delete job" }, { status: 500 })
  }
}
