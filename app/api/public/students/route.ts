import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { serializeStudentForRole, isStudentPubliclyVisible } from "@/backend/lib/data-privacy"
import { safeLogError } from "@/backend/lib/token-security"

export const revalidate = 60

export async function GET(request: Request) {
  const ip = getIP(request)
  const rl = await rateLimitDistributed(`public-students:${ip}`, "public-students", 30, 60 * 1000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
      },
    )
  }
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ students: [] })
  }
  try {
    const db = await getDatabase()
    const docs = await db
      .collection("users")
      .find(
        {
          role: "student",
          accountStatus: { $nin: ["suspended", "deleted"] },
          verificationStatus: { $ne: "suspended" },
          "privacySettings.allowPublicProfile": true,
        },
        {
          projection: {
            _id: 1,
            name: 1,
            branch: 1,
            graduationYear: 1,
            skills: 1,
            isOpenToWork: 1,
            linkedinUrl: 1,
            stats: 1,
            accountStatus: 1,
            verificationStatus: 1,
            privacySettings: 1,
          },
        },
      )
      .sort({ "stats.totalProblems": -1 })
      .limit(100)
      .toArray()

    const students = docs
      .filter((d) => isStudentPubliclyVisible(d as any))
      .map((d) => serializeStudentForRole(d as any, "public"))
      .filter(Boolean)

    return NextResponse.json({ students })
  } catch (error) {
    safeLogError("public-students", error)
    return NextResponse.json({ students: [] })
  }
}
