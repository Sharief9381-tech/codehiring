import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

const COLLECTION = "college_branches"

export function getCurrentAcademicYear(now = new Date()): string {
  // Indian academic year cycle typically starts around April–July;
  // Jan–Mar belong to the previous start year (e.g., Feb 2027 -> "2026-27").
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  const nextShort = String((y + 1) % 100).padStart(2, "0")
  return `${y}-${nextShort}`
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

function isValidAcademicYear(val: string): boolean {
  return /^\d{4}-\d{2}$/.test(val)
}

export async function GET(req: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes

    const college = user as any
    const collegeCode = String(college.collegeCode || "").trim().toUpperCase()
    const collegeName = String(college.collegeName || college.name || "College")
    const currentAcademicYear = getCurrentAcademicYear()
    const { searchParams } = new URL(req.url)
    const requested = (searchParams.get("year") || "").trim()
    const academicYear = isValidAcademicYear(requested) ? requested : currentAcademicYear

    if (!isDatabaseAvailable() || !collegeCode) {
      return NextResponse.json({
        collegeCode,
        collegeName,
        academicYear,
        currentAcademicYear,
        branches: [],
        configured: false,
        isSuggestedFromPrevious: false,
        previousYear: null,
        years: [],
        studentDerivedBranches: [],
      })
    }

    const db = await getDatabase()
    const [allYearDocs, studentRows, collegeDoc] = await Promise.all([
      db.collection(COLLECTION).find({ collegeCode }).sort({ academicYear: -1 }).toArray(),
      db
        .collection("users")
        .find({ role: "student", collegeCode }, { projection: { branch: 1 } })
        .toArray(),
      db.collection("users").findOne({ role: "college", collegeCode }, { projection: { departments: 1 } }),
    ])

    const studentSet = new Set<string>()
    for (const s of studentRows as any[]) {
      const b = String(s?.branch ?? "").trim()
      if (b) studentSet.add(b)
    }
    const studentDerivedBranches = Array.from(studentSet).sort((a, b) => a.localeCompare(b))

    const exact = allYearDocs.find((d: any) => d.academicYear === academicYear) as any
    const latestPrev = allYearDocs.find((d: any) => d.academicYear !== academicYear) as any
    const signupDepts = normalizeBranches(collegeDoc?.departments)

    let branches: string[] = []
    let configured = false
    let isSuggestedFromPrevious = false
    let previousYear: string | null = null

    if (exact && Array.isArray(exact.branches)) {
      branches = normalizeBranches(exact.branches)
      configured = true
    } else if (latestPrev && Array.isArray(latestPrev.branches) && latestPrev.branches.length > 0) {
      branches = normalizeBranches(latestPrev.branches)
      isSuggestedFromPrevious = true
      previousYear = String(latestPrev.academicYear)
    } else if (signupDepts.length > 0) {
      branches = signupDepts
      configured = true
    }

    return NextResponse.json({
      collegeCode,
      collegeName,
      academicYear,
      currentAcademicYear,
      branches,
      configured,
      isSuggestedFromPrevious,
      previousYear,
      years: allYearDocs.map((d: any) => String(d.academicYear)),
      studentDerivedBranches,
      updatedAt: exact?.updatedAt ?? null,
    })
  } catch (error) {
    console.error("GET /api/college/branches error:", error)
    return NextResponse.json({ error: "Failed to load college branches" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
    }

    const college = user as any
    const collegeCode = String(college.collegeCode || "").trim().toUpperCase()
    if (!collegeCode) {
      return NextResponse.json(
        { error: "Sign in with a registered college account to save academic-year branches." },
        { status: 400 },
      )
    }

    const body = await req.json().catch(() => ({}))
    const academicYear = String(body?.academicYear ?? getCurrentAcademicYear()).trim()
    if (!isValidAcademicYear(academicYear)) {
      return NextResponse.json({ error: "Academic year must follow YYYY-YY format (e.g., 2026-27)." }, { status: 400 })
    }

    const branches = normalizeBranches(body?.branches)
    if (branches.length === 0) {
      return NextResponse.json({ error: "Please add at least one branch for this academic year." }, { status: 400 })
    }

    const db = await getDatabase()
    const now = new Date()
    await db.collection(COLLECTION).updateOne(
      { collegeCode, academicYear },
      {
        $set: {
          collegeCode,
          collegeName: String(college.collegeName || college.name || collegeCode),
          academicYear,
          branches,
          updatedBy: college._id?.toString() ?? "",
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    )

    // Keep users.departments synced when updating the current academic year
    if (academicYear === getCurrentAcademicYear()) {
      await db.collection("users").updateOne(
        { role: "college", collegeCode },
        { $set: { departments: branches, updatedAt: now } },
      )
    }

    return NextResponse.json({
      success: true,
      collegeCode,
      academicYear,
      branches,
      updatedAt: now,
    })
  } catch (error) {
    console.error("PUT /api/college/branches error:", error)
    return NextResponse.json({ error: "Failed to save college branches" }, { status: 500 })
  }
}
