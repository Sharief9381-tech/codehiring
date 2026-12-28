import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"

const VALID_STATUSES = new Set(["draft", "active", "expiring", "expired", "archived"])

function safeDocUrl(raw: unknown): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  return /^https?:\/\//i.test(s) ? s : ""
}

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ mous: [] })

    const db = await getDatabase()
    const docs = await db
      .collection("college_mous")
      .find({ collegeCode: (user as any).collegeCode })
      .sort({ expiryDate: 1, createdAt: -1 })
      .limit(200)
      .toArray()

    return NextResponse.json({
      mous: docs.map((d: any) => ({
        id: d._id?.toString(),
        companyName: d.companyName || "",
        title: d.title || "",
        purpose: d.purpose || "",
        effectiveDate: d.effectiveDate || "",
        expiryDate: d.expiryDate || "",
        documentUrl: d.documentUrl || "",
        status: VALID_STATUSES.has(d.status) ? d.status : "active",
        renewalNotes: d.renewalNotes || "",
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      })),
    })
  } catch (error) {
    console.error("GET /api/college/mous error:", error)
    return NextResponse.json({ error: "Failed to load MoU records" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
    }
    const missingProfile = getMissingCollegeProfileFields(user as any)
    if (missingProfile.length > 0) {
      return NextResponse.json(
        {
          error: `Complete your college profile before adding MoUs. Missing: ${missingProfile.join(", ")}.`,
          code: "COLLEGE_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }

    const body = await req.json().catch(() => ({}))
    const companyName = String(body?.companyName ?? "").trim()
    const title = String(body?.title ?? "").trim()
    if (!companyName || !title) {
      return NextResponse.json({ error: "Company name and agreement title are required" }, { status: 400 })
    }

    const now = new Date()
    const doc = {
      collegeCode: (user as any).collegeCode,
      companyName,
      title,
      purpose: String(body?.purpose ?? "").trim(),
      effectiveDate: String(body?.effectiveDate ?? "").trim(),
      expiryDate: String(body?.expiryDate ?? "").trim(),
      documentUrl: safeDocUrl(body?.documentUrl),
      status: VALID_STATUSES.has(body?.status) ? body.status : "draft",
      renewalNotes: String(body?.renewalNotes ?? "").trim(),
      createdBy: user._id?.toString(),
      createdAt: now,
      updatedAt: now,
    }

    const db = await getDatabase()
    const res = await db.collection("college_mous").insertOne(doc)
    return NextResponse.json({ success: true, mou: { ...doc, id: res.insertedId.toString() } }, { status: 201 })
  } catch (error) {
    console.error("POST /api/college/mous error:", error)
    return NextResponse.json({ error: "Failed to create MoU record" }, { status: 500 })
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
      return NextResponse.json({ error: "Invalid MoU identifier" }, { status: 400 })
    }

    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const k of ["companyName", "title", "purpose", "effectiveDate", "expiryDate", "renewalNotes"]) {
      if (typeof body[k] === "string") updates[k] = body[k].trim()
    }
    if (typeof body.documentUrl === "string") updates.documentUrl = safeDocUrl(body.documentUrl)
    if (VALID_STATUSES.has(body.status)) updates.status = body.status

    const db = await getDatabase()
    const res = await db.collection("college_mous").updateOne(
      { _id: new ObjectId(id), collegeCode: (user as any).collegeCode },
      { $set: updates },
    )
    if (res.matchedCount === 0) return NextResponse.json({ error: "MoU record not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/college/mous error:", error)
    return NextResponse.json({ error: "Failed to update MoU record" }, { status: 500 })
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
      return NextResponse.json({ error: "Invalid MoU identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const res = await db.collection("college_mous").deleteOne({
      _id: new ObjectId(id),
      collegeCode: (user as any).collegeCode,
    })
    if (res.deletedCount === 0) return NextResponse.json({ error: "MoU record not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/college/mous error:", error)
    return NextResponse.json({ error: "Failed to delete MoU record" }, { status: 500 })
  }
}
