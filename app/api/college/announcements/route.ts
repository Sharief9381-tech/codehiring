import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

const VALID_TYPES = new Set(["general", "drive", "training", "alert"])
const VALID_AUDIENCES = new Set(["all", "branch", "year"])
const VALID_STATUSES = new Set(["published", "draft", "archived"])

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ announcements: [] })

    const db = await getDatabase()
    const docs = await db
      .collection("announcements")
      .find({ collegeCode: (user as any).collegeCode })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(100)
      .toArray()

    return NextResponse.json({
      announcements: docs.map((d: any) => ({
        id: d._id?.toString(),
        title: d.title || "",
        message: d.message || "",
        type: VALID_TYPES.has(d.type) ? d.type : "general",
        audience: VALID_AUDIENCES.has(d.audience) ? d.audience : "all",
        branch: d.branch || null,
        year: d.year || null,
        status: VALID_STATUSES.has(d.status) ? d.status : "published",
        pinned: Boolean(d.pinned),
        scheduledFor: d.scheduledFor || null,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      })),
    })
  } catch (error) {
    console.error("GET /api/college/announcements error:", error)
    return NextResponse.json({ error: "Failed to load announcements" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
    }

    const body = await req.json().catch(() => ({}))
    const title = String(body?.title ?? "").trim()
    const message = String(body?.message ?? "").trim()
    if (!title || !message) {
      return NextResponse.json({ error: "Title and message are required" }, { status: 400 })
    }

    const type = VALID_TYPES.has(body?.type) ? body.type : "general"
    const audience = VALID_AUDIENCES.has(body?.audience) ? body.audience : "all"
    const status = VALID_STATUSES.has(body?.status) ? body.status : "published"
    const branch = audience === "branch" && body?.branch ? String(body.branch).trim() : null
    const year = audience === "year" && body?.year ? String(body.year).trim() : null
    const scheduledFor = body?.scheduledFor ? String(body.scheduledFor) : null
    const now = new Date()

    const doc = {
      title,
      message,
      type,
      audience,
      branch,
      year,
      status,
      pinned: Boolean(body?.pinned),
      scheduledFor,
      collegeCode: (user as any).collegeCode,
      collegeName: (user as any).collegeName || (user as any).name,
      createdBy: user._id?.toString(),
      createdAt: now,
      updatedAt: now,
    }

    const db = await getDatabase()
    const result = await db.collection("announcements").insertOne(doc)
    return NextResponse.json(
      { success: true, announcement: { ...doc, id: result.insertedId.toString() } },
      { status: 201 },
    )
  } catch (error) {
    console.error("POST /api/college/announcements error:", error)
    return NextResponse.json({ error: "Failed to publish announcement" }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
    }

    const body = await req.json().catch(() => ({}))
    const id = String(body?.id ?? "")
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid announcement identifier" }, { status: 400 })
    }

    const updates: Record<string, any> = { updatedAt: new Date() }
    if (typeof body.pinned === "boolean") updates.pinned = body.pinned
    if (VALID_STATUSES.has(body.status)) updates.status = body.status
    if (typeof body.title === "string" && body.title.trim()) updates.title = body.title.trim()
    if (typeof body.message === "string" && body.message.trim()) updates.message = body.message.trim()
    if (VALID_TYPES.has(body.type)) updates.type = body.type
    if (VALID_AUDIENCES.has(body.audience)) updates.audience = body.audience
    if (typeof body.branch === "string") updates.branch = body.branch.trim() || null
    if (typeof body.year === "string") updates.year = body.year.trim() || null
    if (typeof body.scheduledFor === "string") updates.scheduledFor = body.scheduledFor.trim() || null

    const db = await getDatabase()
    const res = await db.collection("announcements").updateOne(
      { _id: new ObjectId(id), collegeCode: (user as any).collegeCode },
      { $set: updates },
    )
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Announcement not found" }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/college/announcements error:", error)
    return NextResponse.json({ error: "Failed to update announcement" }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
    }

    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id") || ""
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid announcement identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const res = await db.collection("announcements").deleteOne({
      _id: new ObjectId(id),
      collegeCode: (user as any).collegeCode,
    })
    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "Announcement not found" }, { status: 404 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/college/announcements error:", error)
    return NextResponse.json({ error: "Failed to delete announcement" }, { status: 500 })
  }
}
