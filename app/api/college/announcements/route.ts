import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ announcements: [] })
    const db = await getDatabase()
    const docs = await db.collection("announcements")
      .find({ collegeCode: (user as any).collegeCode })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()
    return NextResponse.json({ announcements: docs.map(d => ({ ...d, id: d._id?.toString() })) })
  } catch {
    return NextResponse.json({ announcements: [] })
  }
}

export async function POST(req: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["college"])
    if (_authRes) return _authRes
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "DB unavailable" }, { status: 503 })
    const body = await req.json()
    const db = await getDatabase()
    const doc = {
      ...body,
      collegeCode: (user as any).collegeCode,
      collegeName: (user as any).collegeName,
      createdBy: user._id?.toString(),
      createdAt: new Date(),
      pinned: false,
    }
    await db.collection("announcements").insertOne(doc)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed" }, { status: 500 })
  }
}
