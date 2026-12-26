import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

export const revalidate = 60

export async function GET() {
  const fallback = { students: 0, companies: 0, platforms: 8 }

  if (!isDatabaseAvailable()) {
    return NextResponse.json(fallback)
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
      students:  roleMap["student"]   ?? 0,
      companies: roleMap["recruiter"] ?? 0,
      platforms: 8,
    })
  } catch {
    return NextResponse.json(fallback)
  }
}
