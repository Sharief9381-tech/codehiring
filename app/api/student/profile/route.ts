import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { sanitizeUser } from "@/backend/lib/auth"
import { requireRole } from "@/backend/lib/auth-guards"
import { isSafeHttpUrl, sanitizeClientUpdate } from "@/backend/lib/rbac"
import { assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { UserModel } from "@/backend/lib/models/user"
import { safeLogError } from "@/backend/lib/token-security"

// Explicit allowlist of fields a student can update on their own profile.
// Protected fields (role, collegeId, collegeCode, companyId, stats, readinessScore,
// verificationStatus, accountStatus, sessionSeq, etc.) are strictly blocked.
const ALLOWED_FIELDS = [
  "name", "phone", "location", "bio",
  "collegeName", "branch", "rollNumber", "degree",
  "graduationYear",
  "skills", "linkedinUrl", "githubUrl", "portfolioUrl", "twitterUrl",
  "isOpenToWork", "resumeUrl", "showInCompare", "privacySettings",
]

const URL_FIELDS = ["linkedinUrl", "githubUrl", "portfolioUrl", "twitterUrl", "resumeUrl"]

export async function PATCH(request: Request) {
  try {
    const { user, userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(body)
    } catch (err) {
      if (err instanceof UnsafeQueryError) {
        void logAccessEvent({
          actorId: userId,
          actorRole: String(user.role ?? "student"),
          organizationId: (user as any).collegeId ?? null,
          action: "nosql_operator_blocked",
          entityType: "student",
          entityId: userId,
          outcome: "denied",
          reason: "mongo_operator_in_payload",
        })
        return NextResponse.json({ error: "Invalid request payload." }, { status: 400 })
      }
      throw err
    }
    const { updates, rejectedProtected } = sanitizeClientUpdate(body, ALLOWED_FIELDS)

    if (rejectedProtected.length > 0) {
      void logAccessEvent({
        actorId: userId,
        actorRole: String(user.role ?? "student"),
        organizationId: (user as any).collegeId ?? null,
        action: "mass_assignment_blocked",
        entityType: "student",
        entityId: userId,
        outcome: "denied",
        reason: `blocked_fields:${rejectedProtected.slice(0, 8).join(",")}`,
      })
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
    }

    for (const urlField of URL_FIELDS) {
      if (updates[urlField] !== undefined && !isSafeHttpUrl(updates[urlField])) {
        return NextResponse.json(
          { error: `Invalid URL for ${urlField}. Only http:// and https:// links are allowed.` },
          { status: 400 },
        )
      }
    }

    // Strictly sanitize privacySettings to explicit booleans only
    if (updates.privacySettings !== undefined) {
      if (!updates.privacySettings || typeof updates.privacySettings !== "object" || Array.isArray(updates.privacySettings)) {
        delete updates.privacySettings
      } else {
        const cleanPrivacy: Record<string, boolean> = {}
        for (const key of ["allowPublicProfile", "allowPeerComparison", "allowCrossCollegeComparison", "allowRecruiterDiscovery", "showContactToRecruiters"]) {
          if (typeof updates.privacySettings[key] === "boolean") {
            cleanPrivacy[key] = updates.privacySettings[key]
          }
        }
        updates.privacySettings = cleanPrivacy
      }
    }
    if (updates.showInCompare !== undefined) {
      updates.showInCompare = Boolean(updates.showInCompare)
    }

    const existing = (await UserModel.findById(userId)) as any
    if (!existing) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Prevent overwriting graduationYear if already set
    if (updates.graduationYear && existing.graduationYear) {
      delete updates.graduationYear
    }

    // Prevent tampering with assigned institution once verified or linked via collegeId
    if (updates.collegeName !== undefined && (existing.collegeId || existing.collegeMembershipStatus === "verified")) {
      delete updates.collegeName
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid fields to update" }, { status: 400 })
    }

    await UserModel.update(userId, updates)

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
    const { userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }

    const student = await UserModel.findById(userId)
    if (!student) return NextResponse.json({ error: "User not found" }, { status: 404 })

    const safe = sanitizeUser(student as any)

    // Strip the heavy base64 payload - only send metadata to the client
    if (safe.resumeFile?.dataUri) {
      const { dataUri: _omit, ...fileMeta } = safe.resumeFile
      safe.resumeFile = fileMeta
    }

    return NextResponse.json({ user: safe })
  } catch (error) {
    safeLogError("student-profile-get", error)
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 })
  }
}
