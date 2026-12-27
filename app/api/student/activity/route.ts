import { ObjectId } from "mongodb"
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    if (!ObjectId.isValid(String(user._id ?? ""))) {
      return NextResponse.json({ activity: [] })
    }

    const student = await UserModel.findById(user._id as string)
    const activity = (student as any)?.recentActivity || []
    return NextResponse.json({ activity: activity.slice(0, 5) })
  } catch {
    return NextResponse.json({ activity: [] })
  }
}
