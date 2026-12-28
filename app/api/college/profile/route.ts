import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { getMissingCollegeProfileFields } from "@/shared/college-profile-guard"

function getCurrentAcademicYear(now = new Date()): string {
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  return `${y}-${String((y + 1) % 100).padStart(2, "0")}`
}

function normalizeBranches(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    const val = String(item ?? "").trim().replace(/\s+/g, " ")
    if (!val || val.length > 80) continue
    const key = val.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(val)
  }
  return out
}

function normalizeWebsite(raw: unknown): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  if (/^https?:\/\//i.test(s)) return s
  return `https://${s}`
}

export async function GET() {
  try {
    const { user, response } = await requireRole(["college"])
    if (response) return response

    const c = user as any
    const missingFields = getMissingCollegeProfileFields(c)

    return NextResponse.json({
      profile: {
        id: c._id?.toString(),
        collegeName: c.collegeName || c.name || "",
        collegeCode: c.collegeCode || "",
        location: c.location || "",
        website: c.website || "",
        placementOfficerName: c.placementOfficerName || "",
        placementOfficerEmail: c.placementOfficerEmail || c.email || "",
        phone: c.phone || "",
        about: c.about || "",
        departments: Array.isArray(c.departments) ? c.departments : [],
        email: c.email || "",
      },
      missingFields,
      isComplete: missingFields.length === 0,
      academicYear: getCurrentAcademicYear(),
    })
  } catch (error) {
    console.error("GET /api/college/profile error:", error)
    return NextResponse.json({ error: "Failed to load college profile" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, userId, response } = await requireRole(["college"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json(
        { error: "Sign in with a registered college account to save your profile." },
        { status: 400 },
      )
    }

    const body = await request.json().catch(() => ({}))
    const existingCode = String((user as any).collegeCode ?? "").trim().toUpperCase()
    const requestedCode = body?.collegeCode !== undefined ? String(body.collegeCode).trim().toUpperCase() : existingCode

    // Prevent tenant takeover: once a college account is bound to a collegeCode,
    // it MUST NOT be overwritten via profile update.
    if (existingCode && requestedCode && requestedCode !== existingCode) {
      const { logAccessEvent } = await import("@/backend/lib/access-audit")
      void logAccessEvent({
        actorId: userId,
        actorRole: String((user as any).role ?? "college"),
        organizationId: (user as any).collegeId ?? existingCode,
        action: "college_code_change_blocked",
        entityType: "college",
        entityId: requestedCode,
        outcome: "denied",
        reason: "cannot_change_assigned_college_code",
      })
      return NextResponse.json(
        { error: "College code cannot be changed after registration. Contact an administrator for transfers." },
        { status: 403 },
      )
    }

    const collegeName = String(body?.collegeName ?? "").trim()
    const collegeCode = existingCode || requestedCode
    const location = String(body?.location ?? "").trim()
    const rawWebsite = normalizeWebsite(body?.website)
    const website = rawWebsite && /^https?:\/\//i.test(rawWebsite) ? rawWebsite : ""
    const placementOfficerName = String(body?.placementOfficerName ?? "").trim()
    const placementOfficerEmail = String(body?.placementOfficerEmail ?? (user as any).email ?? "").trim().toLowerCase()
    const phone = String(body?.phone ?? "").trim()
    const about = String(body?.about ?? "").trim()
    const departments = normalizeBranches(body?.departments)

    const updates = {
      name: collegeName || (user as any).name,
      collegeName,
      collegeCode,
      location,
      website,
      placementOfficerName,
      placementOfficerEmail,
      phone,
      about,
      departments,
      updatedAt: new Date(),
    }

    const missingFields = getMissingCollegeProfileFields(updates)
    await UserModel.update(userId, updates)

    // Keep current academic-year college_branches record synchronized
    if (collegeCode && departments.length > 0) {
      const db = await getDatabase()
      const academicYear = getCurrentAcademicYear()
      const now = new Date()
      await db.collection("college_branches").updateOne(
        { collegeCode, academicYear },
        {
          $set: {
            collegeCode,
            collegeName: collegeName || collegeCode,
            academicYear,
            branches: departments,
            updatedBy: userId,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      )
    }

    return NextResponse.json({
      success: true,
      profile: updates,
      missingFields,
      isComplete: missingFields.length === 0,
    })
  } catch (error) {
    console.error("PATCH /api/college/profile error:", error)
    return NextResponse.json({ error: "Failed to save college profile" }, { status: 500 })
  }
}
