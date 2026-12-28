import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { getMissingRecruiterProfileFields } from "@/shared/recruiter-profile-guard"

function safeWebsite(raw: unknown): string {
  const s = String(raw ?? "").trim()
  if (!s) return ""
  if (/^https?:\/\//i.test(s)) return s
  return `https://${s}`
}

export async function GET() {
  try {
    const { user, response } = await requireRole(["recruiter"])
    if (response) return response

    const u = user as any
    const missingFields = getMissingRecruiterProfileFields(u)
    return NextResponse.json({
      profile: {
        name: u.name || "",
        email: u.email || "",
        designation: u.designation || "",
        companyName: u.companyName || "",
        companyWebsite: u.companyWebsite || "",
        industry: u.industry || "",
        companySize: u.companySize || "",
        headquarters: u.headquarters || "",
        companyDescription: u.companyDescription || "",
        timezone: u.timezone || "Asia/Kolkata",
        notificationPreferences: u.notificationPreferences ?? {
          newApplications: true,
          interviewReminders: true,
          weeklySummary: false,
        },
      },
      missingFields,
      isComplete: missingFields.length === 0,
    })
  } catch (error) {
    console.error("GET /api/recruiter/settings error:", error)
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const { userId, response } = await requireRole(["recruiter"])
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }
    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Demo session cannot save settings to database" }, { status: 400 })
    }

    const body = await request.json().catch(() => ({}))
    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const k of ["name", "designation", "companyName", "industry", "companySize", "headquarters", "companyDescription", "timezone"]) {
      if (typeof body[k] === "string") updates[k] = body[k].trim()
    }
    if (typeof body.companyWebsite === "string") updates.companyWebsite = safeWebsite(body.companyWebsite)
    if (body.notificationPreferences && typeof body.notificationPreferences === "object") {
      updates.notificationPreferences = {
        newApplications: Boolean(body.notificationPreferences.newApplications),
        interviewReminders: Boolean(body.notificationPreferences.interviewReminders),
        weeklySummary: Boolean(body.notificationPreferences.weeklySummary),
      }
    }

    const db = await getDatabase()
    await db.collection("users").updateOne({ _id: new ObjectId(userId) }, { $set: updates })
    const saved = await db.collection("users").findOne({ _id: new ObjectId(userId) })
    const missingFields = getMissingRecruiterProfileFields(saved as any)
    return NextResponse.json({ success: true, missingFields, isComplete: missingFields.length === 0 })
  } catch (error) {
    console.error("PATCH /api/recruiter/settings error:", error)
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 })
  }
}
