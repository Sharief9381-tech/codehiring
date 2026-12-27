/**
 * GET /api/student/resume-download
 * Streams the stored base64 resume back as a downloadable file.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    if (!ObjectId.isValid(String(user._id ?? ""))) {
      return NextResponse.json({ error: "No server-stored resume in guest mode" }, { status: 404 })
    }

    const doc = await UserModel.findById(user._id as string)
    const resumeFile = (doc as any)?.resumeFile
    if (!resumeFile?.dataUri) {
      return NextResponse.json({ error: "No uploaded resume found" }, { status: 404 })
    }

    // Strip the data URI prefix -> pure base64
    const base64 = resumeFile.dataUri.replace(/^data:[^;]+;base64,/, "")
    const buffer = Buffer.from(base64, "base64")

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": resumeFile.mimeType ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${resumeFile.fileName ?? "resume"}"`,
        "Content-Length": String(buffer.length),
      },
    })
  } catch (err) {
    return NextResponse.json({ error: "Download failed" }, { status: 500 })
  }
}
