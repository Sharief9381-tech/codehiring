/**
 * GET  /api/recruiter/shortlists  - list all shortlists for the recruiter
 * POST /api/recruiter/shortlists  - create a new shortlist
 */
import { NextResponse } from "next/server"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { ShortlistModel } from "@/backend/lib/models/shortlist"
import { getMissingRecruiterProfileFields } from "@/shared/recruiter-profile-guard"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["recruiter"])
    if (_authRes) return _authRes
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ shortlists: [] })
    }

    const companyId = String((user as any).companyId ?? "").trim()
    const shortlists = await ShortlistModel.findByRecruiter(user._id?.toString() ?? "")
    const scoped = companyId
      ? shortlists.filter((s: any) => !s.companyId || String(s.companyId) === companyId)
      : shortlists
    return NextResponse.json({ shortlists: scoped })
  } catch (error) {
    console.error("GET /api/recruiter/shortlists error:", error)
    return NextResponse.json({ error: "Failed to load shortlists" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["recruiter"])
    if (_authRes) return _authRes
    const orgCheck = await requireVerifiedOrganization(user, "company")
    if (orgCheck) return orgCheck

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }
    const missingProfile = getMissingRecruiterProfileFields(user as any)
    if (missingProfile.length > 0) {
      return NextResponse.json(
        {
          error: `Complete your company profile before creating talent pools. Missing: ${missingProfile.join(", ")}.`,
          code: "RECRUITER_PROFILE_INCOMPLETE",
          missingFields: missingProfile,
        },
        { status: 403 },
      )
    }

    const body = await request.json()
    const { name, description } = body

    if (!name?.trim()) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 })
    }

    const shortlist = await ShortlistModel.create({
      recruiterId: user._id?.toString() ?? "",
      companyId: (user as any).companyId ?? null,
      name: name.trim(),
      description: description?.trim() ?? "",
      status: "active",
      candidates: [],
    })

    return NextResponse.json({ success: true, shortlist }, { status: 201 })
  } catch (error) {
    console.error("POST /api/recruiter/shortlists error:", error)
    return NextResponse.json({ error: "Failed to create shortlist" }, { status: 500 })
  }
}
