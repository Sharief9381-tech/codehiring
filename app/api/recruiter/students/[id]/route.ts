import { NextResponse } from "next/server"
import { sanitizeUser } from "@/backend/lib/auth"
import { requireRole } from "@/backend/lib/auth-guards"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { UserModel } from "@/backend/lib/models/user"
import { ObjectId } from "mongodb"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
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
    return NextResponse.json({ student: sanitizeUser(student as any) })
  } catch (error) {
    console.error("GET /api/recruiter/students/[id] error:", error)
    return NextResponse.json({ error: "Failed to fetch student" }, { status: 500 })
  }
}
