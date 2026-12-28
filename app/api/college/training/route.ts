import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { notifyCollegeStudents } from "@/backend/lib/college-notify"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"

const VALID_STATUSES = new Set(["upcoming", "active", "completed", "cancelled"])

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ programs: [] })

    const db = await getDatabase()
    const docs = await db
      .collection("college_training_programs")
      .find({ collegeCode: (user as any).collegeCode })
      .sort({ startDate: -1, createdAt: -1 })
      .limit(200)
      .toArray()

    return NextResponse.json({
      programs: docs.map((d: any) => ({
        id: d._id?.toString(),
        title: d.title || "",
        provider: d.provider || "",
        category: d.category || "Workshop",
        eligibleGroups: d.eligibleGroups || "All Students",
        capacity: Number(d.capacity ?? 0) || 0,
        enrolled: Number(d.enrolled ?? 0) || 0,
        completedCount: Number(d.completedCount ?? 0) || 0,
        startDate: d.startDate || "",
        endDate: d.endDate || "",
        status: VALID_STATUSES.has(d.status) ? d.status : "upcoming",
        notes: d.notes || "",
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      })),
    })
  } catch (error) {
    console.error("GET /api/college/training error:", error)
    return NextResponse.json({ error: "Failed to load training programs" }, { status: 500 })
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
          error: `Complete your college profile before adding training programs. Missing: ${missingProfile.join(", ")}.`,
          code: "COLLEGE_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }

    const body = await req.json().catch(() => ({}))
    const title = String(body?.title ?? "").trim()
    if (!title) {
      return NextResponse.json({ error: "Program title is required" }, { status: 400 })
    }

    const now = new Date()
    const doc = {
      collegeCode: (user as any).collegeCode,
      title,
      provider: String(body?.provider ?? "").trim(),
      category: String(body?.category ?? "Workshop").trim(),
      eligibleGroups: String(body?.eligibleGroups ?? "All Students").trim(),
      capacity: Math.max(0, Number(body?.capacity ?? 0) || 0),
      enrolled: Math.max(0, Number(body?.enrolled ?? 0) || 0),
      completedCount: Math.max(0, Number(body?.completedCount ?? 0) || 0),
      startDate: String(body?.startDate ?? "").trim(),
      endDate: String(body?.endDate ?? "").trim(),
      status: VALID_STATUSES.has(body?.status) ? body.status : "upcoming",
      notes: String(body?.notes ?? "").trim(),
      createdBy: user._id?.toString(),
      createdAt: now,
      updatedAt: now,
    }

    const db = await getDatabase()
    const res = await db.collection("college_training_programs").insertOne(doc)

    // Notify college students when an upcoming/active training program is published
    if (doc.collegeCode && (doc.status === "upcoming" || doc.status === "active")) {
      try {
        await notifyCollegeStudents({
          collegeCode: doc.collegeCode,
          type: "announcement",
          title: `Training Program: ${doc.title}`,
          message: `${doc.category}${doc.provider ? ` by ${doc.provider}` : ""}${doc.startDate ? ` · Starts ${doc.startDate}` : ""} (${doc.eligibleGroups}).`,
          href: "/student/prep",
        })
      } catch (notifyErr) {
        console.error("Training notification error:", notifyErr)
      }
    }

    return NextResponse.json({ success: true, program: { ...doc, id: res.insertedId.toString() } }, { status: 201 })
  } catch (error) {
    console.error("POST /api/college/training error:", error)
    return NextResponse.json({ error: "Failed to create training program" }, { status: 500 })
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
      return NextResponse.json({ error: "Invalid program identifier" }, { status: 400 })
    }

    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const k of ["title", "provider", "category", "eligibleGroups", "startDate", "endDate", "notes"]) {
      if (typeof body[k] === "string") updates[k] = body[k].trim()
    }
    for (const k of ["capacity", "enrolled", "completedCount"]) {
      if (body[k] !== undefined && Number.isFinite(Number(body[k]))) {
        updates[k] = Math.max(0, Number(body[k]))
      }
    }
    if (VALID_STATUSES.has(body.status)) updates.status = body.status

    const db = await getDatabase()
    const existing = await db.collection("college_training_programs").findOne({
      _id: new ObjectId(id),
      collegeCode: (user as any).collegeCode,
    })
    if (!existing) return NextResponse.json({ error: "Program not found" }, { status: 404 })

    await db.collection("college_training_programs").updateOne(
      { _id: new ObjectId(id), collegeCode: (user as any).collegeCode },
      { $set: updates },
    )

    if (existing.collegeCode && (updates.status || updates.startDate || updates.title)) {
      try {
        const nextStatus = updates.status ?? existing.status
        await notifyCollegeStudents({
          collegeCode: existing.collegeCode,
          type: "announcement",
          title: `Training Update: ${updates.title ?? existing.title}`,
          message: `Status: ${nextStatus}${updates.startDate || existing.startDate ? ` · Start: ${updates.startDate ?? existing.startDate}` : ""}.`,
          href: "/student/prep",
        })
      } catch (notifyErr) {
        console.error("Training PATCH notification error:", notifyErr)
      }
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("PATCH /api/college/training error:", error)
    return NextResponse.json({ error: "Failed to update training program" }, { status: 500 })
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
      return NextResponse.json({ error: "Invalid program identifier" }, { status: 400 })
    }

    const db = await getDatabase()
    const res = await db.collection("college_training_programs").deleteOne({
      _id: new ObjectId(id),
      collegeCode: (user as any).collegeCode,
    })
    if (res.deletedCount === 0) return NextResponse.json({ error: "Program not found" }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("DELETE /api/college/training error:", error)
    return NextResponse.json({ error: "Failed to delete training program" }, { status: 500 })
  }
}
