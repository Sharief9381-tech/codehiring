import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { deleteSession, getCurrentUser } from "@/backend/lib/auth"
import { SessionModel } from "@/backend/lib/models/session"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { buildCookieOptions } from "@/backend/lib/auth-security"
import { logAuthEvent } from "@/backend/lib/auth-audit"
import { getIP } from "@/backend/lib/rate-limit"
import { ObjectId } from "mongodb"

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get("session_token")?.value
    const { searchParams } = new URL(request.url)
    const allDevices = searchParams.get("all") === "1"
    const ip = getIP(request)

    const user = token ? await getCurrentUser() : null

    if (allDevices && user?._id && isDatabaseAvailable()) {
      const userId = String(user._id)
      const db = await getDatabase()
      if (ObjectId.isValid(userId)) {
        await db.collection("users").updateOne(
          { _id: new ObjectId(userId) },
          { $inc: { sessionSeq: 1 } },
        )
      }
      await SessionModel.deleteByUserId(userId)
      await logAuthEvent({ event: "logout_all_devices", outcome: "success", userId, role: user.role, ip })
    } else if (token) {
      await deleteSession(token)
      await logAuthEvent({
        event: "logout",
        outcome: "success",
        userId: user?._id?.toString(),
        role: user?.role,
        ip,
      })
    }

    // Clear cookies with matching security attributes
    cookieStore.set("session_token", "", buildCookieOptions(request, 0, true))
    cookieStore.set("session_role", "", buildCookieOptions(request, 0, false))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Logout error:", error instanceof Error ? error.name : "UnknownError")
    return NextResponse.json({ error: "Failed to logout" }, { status: 500 })
  }
}
