import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { notifyCollegeStudents, resolveAnnouncementHref } from "@/backend/lib/college-notify"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"

const VALID_TYPES = new Set(["general", "drive", "training", "alert"])
const VALID_AUDIENCES = new Set(["all", "branch", "branches", "year"])
const VALID_STATUSES = new Set(["published", "draft", "archived"])

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    const val = String(item ?? "").trim()
    if (!val) continue
    const key = val.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(val)
  }
  return out
}

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ announcements: [], availableBranches: [], availableYears: [] })

    const db = await getDatabase()
    const collegeCode = String((user as any).collegeCode || "").trim().toUpperCase()
    const [docs, studentRows, branchDocs, collegeDoc] = await Promise.all([
      db
        .collection("announcements")
        .find({ collegeCode: (user as any).collegeCode })
        .sort({ pinned: -1, createdAt: -1 })
        .limit(100)
        .toArray(),
      collegeCode
        ? db
            .collection("users")
            .find({ role: "student", collegeCode }, { projection: { branch: 1, graduationYear: 1 } })
            .toArray()
        : Promise.resolve([]),
      collegeCode
        ? db.collection("college_branches").find({ collegeCode }).sort({ academicYear: -1 }).limit(1).toArray()
        : Promise.resolve([]),
      collegeCode
        ? db.collection("users").findOne({ role: "college", collegeCode }, { projection: { departments: 1 } })
        : Promise.resolve(null),
    ])

    const configuredList = normalizeStringList(
      (branchDocs[0] as any)?.branches ?? (collegeDoc as any)?.departments ?? [],
    )
    const branchSet = new Set<string>(configuredList)
    const yearSet = new Set<string>()
    for (const s of studentRows as any[]) {
      const b = String(s?.branch ?? "").trim()
      if (b && !Array.from(branchSet).some((x) => x.toLowerCase() === b.toLowerCase())) {
        branchSet.add(b)
      }
      if (s?.graduationYear) yearSet.add(String(s.graduationYear).trim())
    }

    return NextResponse.json({
      announcements: docs.map((d: any) => ({
        id: d._id?.toString(),
        title: d.title || "",
        message: d.message || "",
        type: VALID_TYPES.has(d.type) ? d.type : "general",
        audience: VALID_AUDIENCES.has(d.audience) ? d.audience : "all",
        branch: d.branch || null,
        branches: Array.isArray(d.branches) ? d.branches : d.branch ? [d.branch] : [],
        year: d.year || null,
        years: Array.isArray(d.years) ? d.years : d.year ? [d.year] : [],
        status: VALID_STATUSES.has(d.status) ? d.status : "published",
        pinned: Boolean(d.pinned),
        scheduledFor: d.scheduledFor || null,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt || d.createdAt,
      })),
      availableBranches: Array.from(branchSet).sort((a, b) => a.localeCompare(b)),
      branchesConfigured: configuredList.length > 0,
      availableYears: Array.from(yearSet).sort(),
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
    const missingProfile = getMissingCollegeProfileFields(user as any)
    if (missingProfile.length > 0) {
      return NextResponse.json(
        {
          error: `Complete your college profile before posting. Missing: ${missingProfile.join(", ")}.`,
          code: "COLLEGE_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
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
    const branches = normalizeStringList(
      audience === "branches" ? body?.branches : audience === "branch" && body?.branch ? [body.branch] : [],
    )
    const years = normalizeStringList(
      Array.isArray(body?.years) && body.years.length > 0
        ? body.years
        : body?.year
          ? [body.year]
          : [],
    )
    const branch = audience === "branch" ? (branches[0] ?? null) : null
    const year = audience === "year" ? (years[0] ?? null) : null
    const scheduledFor = body?.scheduledFor ? String(body.scheduledFor) : null
    const now = new Date()

    if (audience === "branch" && !branch) {
      return NextResponse.json({ error: "Please select a branch." }, { status: 400 })
    }
    if (audience === "branches" && branches.length === 0) {
      return NextResponse.json({ error: "Please select at least one branch." }, { status: 400 })
    }
    if (audience === "year" && years.length === 0) {
      return NextResponse.json({ error: "Please select at least one graduation year." }, { status: 400 })
    }

    const doc = {
      title,
      message,
      type,
      audience,
      branch,
      branches,
      year,
      years,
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

    // Notify targeted students in this college when an announcement is published
    if (status === "published" && doc.collegeCode) {
      try {
        await notifyCollegeStudents({
          collegeCode: doc.collegeCode,
          type: type === "drive" ? "job_match" : "announcement",
          title: `${doc.collegeName}: ${title}`,
          message,
          href: resolveAnnouncementHref(type),
          branches: audience === "branch" || audience === "branches" ? branches : [],
          years: audience === "year" || ((audience === "branch" || audience === "branches") && years.length > 0) ? years : [],
        })
      } catch (notifyErr) {
        console.error("Announcement notification fan-out error:", notifyErr)
      }
    }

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
    if (Array.isArray(body.branches)) updates.branches = normalizeStringList(body.branches)
    if (typeof body.year === "string") updates.year = body.year.trim() || null
    if (Array.isArray(body.years)) updates.years = normalizeStringList(body.years)
    if (typeof body.scheduledFor === "string") updates.scheduledFor = body.scheduledFor.trim() || null

    const db = await getDatabase()
    const existing = await db.collection("announcements").findOne({
      _id: new ObjectId(id),
      collegeCode: (user as any).collegeCode,
    })
    if (!existing) {
      return NextResponse.json({ error: "Announcement not found" }, { status: 404 })
    }

    await db.collection("announcements").updateOne(
      { _id: new ObjectId(id), collegeCode: (user as any).collegeCode },
      { $set: updates },
    )

    // Notify targeted students when a draft announcement transitions to published or content is updated while published
    const mergedStatus = updates.status ?? existing.status
    const transitionedToPublished = existing.status !== "published" && mergedStatus === "published"
    const contentEditedWhilePublished =
      mergedStatus === "published" &&
      (updates.title !== undefined || updates.message !== undefined)
    if ((transitionedToPublished || contentEditedWhilePublished) && existing.collegeCode) {
      try {
        const mergedType = updates.type ?? existing.type ?? "general"
        const mergedAudience = updates.audience ?? existing.audience ?? "all"
        const mergedBranches =
          updates.branches ?? (Array.isArray(existing.branches) ? existing.branches : existing.branch ? [existing.branch] : [])
        const mergedYears =
          updates.years ?? (Array.isArray(existing.years) ? existing.years : existing.year ? [existing.year] : [])
        const mergedTitle = updates.title ?? existing.title ?? "Announcement"
        const mergedMsg = updates.message ?? existing.message ?? ""
        await notifyCollegeStudents({
          collegeCode: existing.collegeCode,
          type: mergedType === "drive" ? "job_match" : "announcement",
          title: `${existing.collegeName || (user as any).collegeName || "College"}: ${transitionedToPublished ? mergedTitle : `Updated — ${mergedTitle}`}`,
          message: mergedMsg,
          href: resolveAnnouncementHref(mergedType),
          branches: mergedAudience === "branch" || mergedAudience === "branches" ? mergedBranches : [],
          years: mergedAudience === "year" || ((mergedAudience === "branch" || mergedAudience === "branches") && mergedYears.length > 0) ? mergedYears : [],
        })
      } catch (notifyErr) {
        console.error("Announcement PATCH notification error:", notifyErr)
      }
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
