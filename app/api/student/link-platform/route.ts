import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase } from "@/backend/lib/database"
import { ObjectId } from "mongodb"

export async function POST(request: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const { platform, username, isCustom } = await request.json()
    if (!platform || !username) {
      return NextResponse.json({ error: "Platform and username are required" }, { status: 400 })
    }

    const userId = user._id as string
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json(
        { error: "Sign in with a student account to save connected platforms." },
        { status: 401 },
      )
    }
    await UserModel.update(userId, {
      [`linkedPlatforms.${platform.toLowerCase()}`]: {
        username,
        linkedAt: new Date(),
        isActive: true,
      },
    })

    return NextResponse.json({ success: true, message: `Successfully linked ${platform}`, isCustom: isCustom || false })
  } catch (error) {
    console.error("Link platform error:", error)
    return NextResponse.json({ error: "Failed to link platform" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const { platform } = await request.json()
    if (!platform) return NextResponse.json({ error: "Platform is required" }, { status: 400 })

    const userId = user._id as string
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json(
        { error: "Sign in with a student account to unlink platforms." },
        { status: 401 },
      )
    }
    const db = await getDatabase()
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $unset: { [`linkedPlatforms.${platform.toLowerCase()}`]: "" }, $set: { updatedAt: new Date() } }
    )

    return NextResponse.json({ success: true, message: `Successfully unlinked ${platform}` })
  } catch (error) {
    console.error("Unlink platform error:", error)
    return NextResponse.json({ error: "Failed to unlink platform" }, { status: 500 })
  }
}
