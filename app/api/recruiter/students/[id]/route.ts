import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { sanitizeUser } from "@/backend/lib/auth"
import { requireRole } from "@/backend/lib/auth-guards"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { extractAllPlatformSnapshots } from "@/shared/recruiter-utils"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { response } = await requireRole(["recruiter", "admin"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid student ID" }, { status: 400 })
    }

    const student = await UserModel.findById(id)
    if (!student || student.role !== "student") {
      return NextResponse.json({ error: "Student not found" }, { status: 404 })
    }

    const safe = sanitizeUser(student as any)
    const linkedPlatforms = (safe.linkedPlatforms ?? {}) as Record<string, any>
    const platformSnapshots = extractAllPlatformSnapshots(linkedPlatforms)

    const connectedKeys = Object.keys(linkedPlatforms).filter(
      (k) => linkedPlatforms[k]?.isActive !== false,
    )
    const lastSyncTimes = connectedKeys
      .map((k) => linkedPlatforms[k]?.lastSync)
      .filter(Boolean)
      .map((t) => new Date(t).getTime())
      .filter((ms) => !Number.isNaN(ms))
    const latestSync =
      lastSyncTimes.length > 0 ? new Date(Math.max(...lastSyncTimes)).toISOString() : null

    return NextResponse.json({
      student: {
        ...safe,
        college: safe.collegeName ?? safe.collegeCode ?? "",
        resumeUrl:
          safe.resumeUrl ||
          safe.resume?.url ||
          safe.resumes?.find?.((r: any) => r?.isPrimary)?.url ||
          null,
        resumeFilename:
          safe.resumeFilename ||
          safe.resume?.filename ||
          safe.resumes?.find?.((r: any) => r?.isPrimary)?.filename ||
          null,
        projects: Array.isArray(safe.projects) ? safe.projects : [],
        experience: Array.isArray(safe.experience)
          ? safe.experience
          : Array.isArray(safe.internships)
            ? safe.internships
            : [],
        certifications: Array.isArray(safe.certifications) ? safe.certifications : [],
        portfolioUrl: safe.portfolioUrl || safe.website || null,
        githubUrl: safe.githubUrl || null,
        latestSync,
        platformSnapshots,
      },
    })
  } catch (error) {
    console.error("GET /api/recruiter/students/[id] error:", error)
    return NextResponse.json({ error: "Failed to fetch student" }, { status: 500 })
  }
}
