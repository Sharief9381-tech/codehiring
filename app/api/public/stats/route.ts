import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

export const revalidate = 60

export async function GET() {
  const unavailable = {
    available: false,
    students: null,
    colleges: null,
    companies: null,
    platforms: null,
  }

  if (!isDatabaseAvailable()) {
    return NextResponse.json(unavailable, { status: 503 })
  }

  try {
    const db = await getDatabase()

    const roleCounts = await db
      .collection("users")
      .aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }])
      .toArray()

    const roleMap: Record<string, number> = {}
    for (const r of roleCounts) {
      if (r._id) roleMap[r._id as string] = r.count
    }

    return NextResponse.json({
      available: true,
      students: roleMap["student"] ?? 0,
      colleges: roleMap["college"] ?? 0,
      companies: roleMap["recruiter"] ?? 0,
      platforms: 8,
    })
  } catch {
    return NextResponse.json(unavailable, { status: 503 })
  }
}
