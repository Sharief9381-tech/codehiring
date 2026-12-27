import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { sanitizeUser } from "@/backend/lib/auth"
import { requireRole } from "@/backend/lib/auth-guards"
import { UserModel } from "@/backend/lib/models/user"
import { safeLogError } from "@/backend/lib/token-security"

// Allowed fields a student can update
const ALLOWED_FIELDS = [
  "name", "phone", "location", "bio",
  "collegeName", "branch", "rollNumber", "degree",
  "graduationYear",   // allowed only if not already set (enforced client-side)
  "skills", "linkedinUrl", "githubUrl", "portfolioUrl", "twitterUrl",
  "isOpenToWork", "resumeUrl",
]

export async function PATCH(request: Request) {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const body = await request.json()

    // Only pick allowed fields to prevent overwriting sensitive data
    const updates: Record<string, any> = {}
    for (const field of ALLOWED_FIELDS) {
      if (body[field] !== undefined) {
        updates[field] = body[field]
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
    }

    // When login is bypassed (non-ObjectId demo user), validate & return updates for client localStorage persistence
    if (!ObjectId.isValid(String(user._id))) {
      return NextResponse.json({
        success: true,
        guestMode: true,
        updates,
        message: "Profile saved in browser storage",
      })
    }

    // Prevent overwriting graduationYear if already set
    if (updates.graduationYear) {
      const existing = await UserModel.findById(user._id as string)
      if (existing && (existing as any).graduationYear) {
        delete updates.graduationYear
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
    }

    await UserModel.update(user._id as string, updates)

    return NextResponse.json({ success: true, message: "Profile updated successfully" })
  } catch (error) {
    safeLogError("student-profile-patch", error)
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    )
  }
}

export async function GET() {
  try {
    const { user: user, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    // When login is bypassed (non-ObjectId demo user), return sanitized demo user without failing DB lookup
    if (!ObjectId.isValid(String(user._id))) {
      return NextResponse.json({ user: sanitizeUser(user as any), guestMode: true })
    }

    const student = await UserModel.findById(user._id as string)
    if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 })

    const safe = sanitizeUser(student as any)

    // Strip the heavy base64 payload - only send metadata to the client
    if (safe.resumeFile?.dataUri) {
      const { dataUri: _omit, ...fileMeta } = safe.resumeFile
      safe.resumeFile = fileMeta
    }

    return NextResponse.json({ user: safe })
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 })
  }
}
