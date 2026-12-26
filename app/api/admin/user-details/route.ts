import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { sanitizeUser } from "@/backend/lib/auth"
import { requireAdmin } from "@/backend/lib/auth-guards"
import { SAFE_USER_PROJECTION } from "@/backend/lib/models/user"

export async function GET(request: Request) {
  const { response } = await requireAdmin()
  if (response) return response

  try {
    const { searchParams } = new URL(request.url)
    const email = searchParams.get("email")?.trim().toLowerCase()

    if (!email) {
      return NextResponse.json(
        { error: "Email parameter is required" },
        { status: 400 },
      )
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json(
        { error: "Database unavailable" },
        { status: 503 },
      )
    }

    const db = await getDatabase()
    const dbUser = await db
      .collection("users")
      .findOne({ email }, { projection: SAFE_USER_PROJECTION })

    if (!dbUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      user: sanitizeUser({ ...dbUser, _id: dbUser._id?.toString() }),
    })
  } catch (error) {
    console.error("User details API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch user details" },
      { status: 500 },
    )
  }
}
