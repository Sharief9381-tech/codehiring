import { getDatabase } from "@/backend/lib/database"
import { NotificationModel, type NotificationType } from "@/backend/lib/models/notification"

export function resolveAnnouncementHref(type: string): string {
  switch (type) {
    case "drive":
      return "/student/jobs"
    case "training":
      return "/student/prep"
    case "alert":
    case "general":
    default:
      return "/student/dashboard"
  }
}

export async function notifyCollegeStudents(params: {
  collegeCode: string
  type: NotificationType
  title: string
  message: string
  href: string
  branches?: string[]
  years?: Array<string | number>
  minCGPA?: number
}): Promise<number> {
  const collegeCode = String(params.collegeCode || "").trim().toUpperCase()
  if (!collegeCode) return 0

  const db = await getDatabase()
  const students = await db
    .collection("users")
    .find(
      { role: "student", collegeCode },
      { projection: { _id: 1, branch: 1, graduationYear: 1, cgpa: 1 } },
    )
    .toArray()

  const branchSet = new Set(
    (params.branches ?? []).map((b) => String(b).trim().toLowerCase()).filter(Boolean),
  )
  const yearSet = new Set(
    (params.years ?? []).map((y) => String(y).trim().toLowerCase()).filter(Boolean),
  )
  const minCGPA = Number(params.minCGPA ?? 0)

  const recipients = students.filter((s: any) => {
    const sb = String(s?.branch ?? "").trim().toLowerCase()
    const sy = String(s?.graduationYear ?? "").trim().toLowerCase()
    if (branchSet.size > 0 && !branchSet.has(sb)) return false
    if (yearSet.size > 0 && !yearSet.has(sy)) return false
    if (minCGPA > 0 && typeof s?.cgpa === "number" && s.cgpa < minCGPA) return false
    return true
  })

  if (recipients.length === 0) return 0

  const cleanMsg =
    params.message.length > 160 ? `${params.message.slice(0, 157)}...` : params.message

  await NotificationModel.createMany(
    recipients.map((s: any) => ({
      userId: String(s._id),
      type: params.type,
      title: params.title,
      message: cleanMsg,
      href: params.href,
    })),
  )
  return recipients.length
}

/**
 * Notify college portal account(s) matched by collegeCode (or all active colleges if empty array not passed).
 */
export async function notifyCollegesByCodes(params: {
  collegeCodes: string[]
  type: NotificationType
  title: string
  message: string
  href: string
}): Promise<number> {
  const codes = Array.from(
    new Set(params.collegeCodes.map((c) => String(c || "").trim().toUpperCase()).filter(Boolean)),
  )
  if (codes.length === 0) return 0

  const db = await getDatabase()
  const colleges = await db
    .collection("users")
    .find(
      { role: { $in: ["college", "college_admin", "placement_officer"] }, collegeCode: { $in: codes } },
      { projection: { _id: 1 } },
    )
    .toArray()

  if (colleges.length === 0) return 0
  const cleanMsg =
    params.message.length > 160 ? `${params.message.slice(0, 157)}...` : params.message

  await NotificationModel.createMany(
    colleges.map((c: any) => ({
      userId: String(c._id),
      type: params.type,
      title: params.title,
      message: cleanMsg,
      href: params.href,
    })),
  )
  return colleges.length
}

/**
 * Notify organization staff/admin users by collegeId or companyId (used by ecosystem connections).
 */
export async function notifyOrgUsers(params: {
  orgType: "college" | "company"
  orgId: string
  type: NotificationType
  title: string
  message: string
  href: string
}): Promise<number> {
  if (!params.orgId) return 0
  const db = await getDatabase()
  const filter =
    params.orgType === "college"
      ? { role: { $in: ["college", "college_admin", "placement_officer"] }, collegeId: params.orgId }
      : { role: { $in: ["recruiter", "company_admin"] }, companyId: params.orgId }
  const users = await db.collection("users").find(filter, { projection: { _id: 1 } }).toArray()
  if (users.length === 0) return 0
  const cleanMsg =
    params.message.length > 160 ? `${params.message.slice(0, 157)}...` : params.message

  await NotificationModel.createMany(
    users.map((u: any) => ({
      userId: String(u._id),
      type: params.type,
      title: params.title,
      message: cleanMsg,
      href: params.href,
    })),
  )
  return users.length
}
