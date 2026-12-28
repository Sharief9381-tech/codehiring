import { NextResponse } from "next/server"
import { JobModel } from "@/backend/lib/models/job"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { isJobOwnerOrAdmin, requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { sanitizeClientUpdate } from "@/backend/lib/rbac"
import { ObjectId } from "mongodb"

const ALLOWED_JOB_PATCH_FIELDS = [
  "title",
  "type",
  "location",
  "salary",
  "description",
  "skills",
  "deadline",
  "minProblems",
  "minRating",
  "minCGPA",
  "status",
  "allowedBranches",
  "allowedGradYears",
  "allowedDegrees",
  "allowedCollegeCodes",
  "companyName",
  "applyUrl",
]

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company", { allowLegacyUnset: true })
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid job ID" }, { status: 400 })
    const job = await JobModel.findById(id)
    if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isJobOwnerOrAdmin(user, job as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json().catch(() => ({}))
    const { updates } = sanitizeClientUpdate(body, ALLOWED_JOB_PATCH_FIELDS)
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
    }
    await JobModel.update(id, updates)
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
