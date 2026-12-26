import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { getCurrentUser } from "@/backend/lib/auth"

export async function GET(request: Request) {
  // Admin-only
  const user = await getCurrentUser()
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const email = searchParams.get('email')

    if (!email) {
      return NextResponse.json(
        { error: "Email parameter is required" },
        { status: 400 }
      )
    }

    let user: any = null

    // Try to fetch from database first
    if (isDatabaseAvailable()) {
      try {
        const db = await getDatabase()
        const dbUser = await db.collection('users').findOne({ email: email })
        
        if (dbUser) {
          // Convert MongoDB _id to string and create a plain object
          user = {
            ...dbUser,
            _id: dbUser._id?.toString()
          }
        }
      } catch (error) {
        console.error("Database query error:", error)
      }
    }

    // If not found in database, try fallback auth
    if (!user) {
      const { findUserByEmail } = await import("@/backend/lib/auth-fallback")
      user = await findUserByEmail(email)
    }

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      )
    }

    // Remove sensitive information
    const { password, ...userWithoutPassword } = user

    return NextResponse.json({
      success: true,
      user: userWithoutPassword
    })
  } catch (error) {
    console.error("User details API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch user details" },
      { status: 500 }
    )
  }
}
