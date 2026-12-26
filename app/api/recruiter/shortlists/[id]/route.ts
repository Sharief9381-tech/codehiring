import { NextResponse } from "next/server"
import { isShortlistOwnerOrAdmin, requireRole } from "@/backend/lib/auth-guards"
import { ObjectId } from "mongodb"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { ShortlistModel } from "@/backend/lib/models/shortlist"

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database unavailable" }, { status: 503 })

    const { id } = await params
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid shortlist ID" }, { status: 400 })
    const shortlist = await ShortlistModel.findById(id)
    if (!shortlist) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!isShortlistOwnerOrAdmin(user, shortlist as any)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const body = await request.json()
    await ShortlistModel.update(id, body)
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
