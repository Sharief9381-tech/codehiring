import { NextResponse } from "next/server"
import { isShortlistOwnerOrAdmin, requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { sanitizeClientUpdate } from "@/backend/lib/rbac"
import { ObjectId } from "mongodb"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { ShortlistModel } from "@/backend/lib/models/shortlist"

const ALLOWED_SHORTLIST_FIELDS = ["name", "description", "status"]

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid shortlist ID" }, { status: 400 })
    const shortlist = await ShortlistModel.findById(id)
    if (!shortlist) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isShortlistOwnerOrAdmin(user, shortlist as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json().catch(() => ({}))
    const { updates } = sanitizeClientUpdate(body, ALLOWED_SHORTLIST_FIELDS)
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
    }
    await ShortlistModel.update(id, updates)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/recruiter/shortlists/[id] error:", error)
    return NextResponse.json({ error: "Failed to update shortlist" }, { status: 500 })
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid shortlist ID" }, { status: 400 })
    const shortlist = await ShortlistModel.findById(id)
    if (!shortlist) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isShortlistOwnerOrAdmin(user, shortlist as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    await ShortlistModel.delete(id)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/recruiter/shortlists/[id] error:", error)
    return NextResponse.json({ error: "Failed to delete shortlist" }, { status: 500 })
  }
}
