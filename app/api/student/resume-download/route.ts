/**
 * GET /api/student/resume-download
 * Streams the authenticated student's own stored base64 resume safely.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { sanitizeSafeFilename } from "@/backend/lib/rbac"
import { UserModel } from "@/backend/lib/models/user"
import { safeLogError } from "@/backend/lib/token-security"

export async function GET() {
  try {
    const { userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }

    const doc = await UserModel.findById(userId)
    const resumeFile = (doc as any)?.resumeFile
    if (!resumeFile?.dataUri) {
      return NextResponse.json({ error: "No uploaded resume found" }, { status: 404 })
    }

    const base64 = resumeFile.dataUri.replace(/^data:[^;]+;base64,/, "")
    const buffer = Buffer.from(base64, "base64")
    const safeName = sanitizeSafeFilename(resumeFile.fileName, "resume.pdf")

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": resumeFile.mimeType ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (err) {
    safeLogError("student-resume-download", err)
    return NextResponse.json({ error: "Download failed" }, { status: 500 })
  }
}
