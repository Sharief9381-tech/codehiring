import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"
import { isDatabaseAvailable } from "@/backend/lib/database"

/**
 * Authorized resume download/preview for a college viewing one of its own students.
 * Strictly enforces collegeCode match and never serves raw cross-college resumes.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, response } = await requireRole(["college"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid student ID" }, { status: 400 })
    }

    const collegeCode = String((user as any).collegeCode || "").trim().toUpperCase()
    const student = (await UserModel.findById(id)) as any
    if (!student || student.role !== "student") {
      return NextResponse.json({ error: "Student not found" }, { status: 404 })
    }

    const studentCollege = String(student.collegeCode || "").trim().toUpperCase()
    if (!collegeCode || studentCollege !== collegeCode) {
      return NextResponse.json({ error: "Forbidden — student belongs to another college." }, { status: 403 })
    }

    const file = student.resumeFile
    if (file?.dataUri && typeof file.dataUri === "string") {
      const match = file.dataUri.match(/^data:([^;]+);base64,(.+)$/)
      if (match) {
        const contentType = match[1] || "application/pdf"
        const buffer = Buffer.from(match[2], "base64")
        const fileName = String(file.fileName || `${student.name || "student"}-resume.pdf`).replace(/[^a-zA-Z0-9._-]/g, "_")
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Content-Disposition": `inline; filename="${fileName}"`,
            "Cache-Control": "private, no-store",
          },
        })
      }
    }

    if (student.resumeUrl && typeof student.resumeUrl === "string" && /^https?:\/\//i.test(student.resumeUrl)) {
      return NextResponse.redirect(student.resumeUrl)
    }

    return NextResponse.json({ error: "No resume uploaded for this student." }, { status: 404 })
  } catch (error) {
    console.error("GET /api/college/students/[id]/resume error:", error)
    return NextResponse.json({ error: "Failed to load resume" }, { status: 500 })
  }
}
