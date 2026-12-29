import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

export const revalidate = 60 // cache for 60 seconds

export async function GET() {
  // Distinguish unavailable DB (null) from verified zero activity (0)
  const unavailable = {
    available: false,
    students: null,
    colleges: null,
    recruiters: null,
    drives: null,
    problemsSolved: null,
    applications: null,
    platformConnections: null,
  }

  if (!isDatabaseAvailable()) {
    return NextResponse.json(unavailable, { status: 503 })
  }

  try {
    const db = await getDatabase()

    const [roleCounts, jobCounts, problemsResult, applicantsResult, connectionsResult] =
      await Promise.all([
        // User counts by role
        db
          .collection("users")
          .aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }])
          .toArray(),

        // Hiring drives = jobs posted on platform (both recruiter & college)
        db.collection("jobs").countDocuments(),

        // Total problems solved across all students — sum from linkedPlatforms stats
        db
          .collection("users")
          .aggregate([
            { $match: { role: "student" } },
            {
              $project: {
                platformValues: { $objectToArray: { $ifNull: ["$linkedPlatforms", {}] } }
              }
            },
            { $unwind: { path: "$platformValues", preserveNullAndEmptyArrays: true } },
            {
              $group: {
                _id: null,
                total: {
                  $sum: {
                    $add: [
                      { $ifNull: ["$platformValues.v.stats.totalSolved", 0] },
                      { $ifNull: ["$platformValues.v.stats.problemsSolved", 0] },
                      { $ifNull: ["$platformValues.v.stats.solved", 0] },
                    ]
                  }
                }
              }
            }
          ])
          .toArray(),

        // Total applications across all jobs
        db
          .collection("jobs")
          .aggregate([
            { $group: { _id: null, total: { $sum: { $ifNull: ["$applications", 0] } } } },
          ])
          .toArray(),

        // Total platform connections
        db
          .collection("users")
          .aggregate([
            { $match: { role: "student", linkedPlatforms: { $exists: true } } },
            {
              $project: {
                connections: { $size: { $objectToArray: { $ifNull: ["$linkedPlatforms", {}] } } },
              },
            },
            { $group: { _id: null, total: { $sum: "$connections" } } },
          ])
          .toArray(),
      ])

    // Map role counts
    const roleMap: Record<string, number> = {}
    for (const r of roleCounts) {
      if (r._id) roleMap[r._id as string] = r.count
    }

    return NextResponse.json({
      available: true,
      students: roleMap["student"] ?? 0,
      colleges: roleMap["college"] ?? 0,
      recruiters: roleMap["recruiter"] ?? 0,
      drives: jobCounts ?? 0,
      problemsSolved: problemsResult[0]?.total ?? 0,
      applications: applicantsResult[0]?.total ?? 0,
      platformConnections: connectionsResult[0]?.total ?? 0,
    })
  } catch (error) {
    console.error("Stats API error:", error instanceof Error ? error.name : "Error")
    return NextResponse.json(unavailable, { status: 503 })
  }
}
