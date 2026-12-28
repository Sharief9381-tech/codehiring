import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"

const VALID_STATUSES = new Set(["prospect", "active", "inactive", "pending"])

function safeUrl(raw: unknown): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  if (/^https?:\/\//i.test(s)) return s
  return `https://${s}`
}

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ companies: [] })

    const db = await getDatabase()
    const docs = await db
      .collection("college_companies")
      .find({ collegeCode: (user as any).collegeCode })
      .sort({ updatedAt: -1, name: 1 })
      .limit(200)
      .toArray()

    return NextResponse.json({
      companies: docs.map((d: any) => ({
        id: d._id?.toString(),
        name: d.name || "",
        industry: d.industry || "",
        website: d.website || "",
        location: d.location || "",
        contactName: d.contactName || "",
        contactEmail: d.contactEmail || "",
        contactPhone: d.contactPhone || "",
        relationshipManager: d.relationshipManager || "",
        status: VALID_STATUSES.has(d.status) ? d.status : "prospect",
        nextAction: d.nextAction || "",
        nextActionDate: d.nextActionDate || "",
        notes: d.notes || "",
        interactions: Array.isArray(d.interactions) ? d.interactions : [],
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      })),
    })
  } catch (error) {
    console.error("GET /api/college/companies error:", error)
    return NextResponse.json({ error: "Failed to load company records" }, { status: 500 })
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
          error: `Complete your college profile before adding companies. Missing: ${missingProfile.join(", ")}.`,
          code: "COLLEGE_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }

    const body = await req.json().catch(() => ({}))
    const name = String(body?.name ?? "").trim()
    if (!name) {
      return NextResponse.json({ error: "Company name is required" }, { status: 400 })
    }

    const now = new Date()
    const doc = {
      collegeCode: (user as any).collegeCode,
      name,
      industry: String(body?.industry ?? "").trim(),
      website: safeUrl(body?.website),
      location: String(body?.location ?? "").trim(),
      contactName: String(body?.contactName ?? "").trim(),
      contactEmail: String(body?.contactEmail ?? "").trim(),
      contactPhone: String(body?.contactPhone ?? "").trim(),
      relationshipManager: String(body?.relationshipManager ?? "").trim(),
      status: VALID_STATUSES.has(body?.status) ? body.status : "prospect",
      nextAction: String(body?.nextAction ?? "").trim(),
      nextActionDate: String(body?.nextActionDate ?? "").trim(),
      notes: String(body?.notes ?? "").trim(),
      interactions: [],
      createdBy: user._id?.toString(),
      createdAt: now,
      updatedAt: now,
    }

    const db = await getDatabase()
    const res = await db.collection("college_companies").insertOne(doc)
    return NextResponse.json({ success: true, company: { ...doc, id: res.insertedId.toString() } }, { status: 201 })
  } catch (error) {
    console.error("POST /api/college/companies error:", error)
    return NextResponse.json({ error: "Failed to register company" }, { status: 500 })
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
      return NextResponse.json({ error: "Invalid company identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const collegeCode = (user as any).collegeCode

    // Add CRM interaction log entry if supplied
    if (body?.interaction && typeof body.interaction === "object") {
      const summary = String(body.interaction.summary ?? "").trim()
      if (!summary) {
        return NextResponse.json({ error: "Interaction summary is required" }, { status: 400 })
      }
      const entry = {
        id: new ObjectId().toString(),
        type: String(body.interaction.type ?? "Note").trim(),
        summary,
        date: String(body.interaction.date || new Date().toISOString().slice(0, 10)),
        loggedBy: (user as any).name || "Administrator",
        createdAt: new Date().toISOString(),
      }
      const res = await db.collection("college_companies").updateOne(
        { _id: new ObjectId(id), collegeCode },
        { $push: { interactions: entry } as any, $set: { updatedAt: new Date() } },
      )
      if (res.matchedCount === 0) return NextResponse.json({ error: "Company not found" }, { status: 404 })
      return NextResponse.json({ success: true, interaction: entry })
    }

    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const k of ["name", "industry", "location", "contactName", "contactEmail", "contactPhone", "relationshipManager", "nextAction", "nextActionDate", "notes"]) {
      if (typeof body[k] === "string") updates[k] = body[k].trim()
    }
    if (typeof body.website === "string") updates.website = safeUrl(body.website)
    if (VALID_STATUSES.has(body.status)) updates.status = body.status

    const res = await db.collection("college_companies").updateOne(
      { _id: new ObjectId(id), collegeCode },
      { $set: updates },
    )
    if (res.matchedCount === 0) return NextResponse.json({ error: "Company not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/college/companies error:", error)
    return NextResponse.json({ error: "Failed to update company record" }, { status: 500 })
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
      return NextResponse.json({ error: "Invalid company identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const res = await db.collection("college_companies").deleteOne({
      _id: new ObjectId(id),
      collegeCode: (user as any).collegeCode,
    })
    if (res.deletedCount === 0) return NextResponse.json({ error: "Company not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/college/companies error:", error)
    return NextResponse.json({ error: "Failed to delete company record" }, { status: 500 })
  }
}
