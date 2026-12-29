/**
 * GET /api/landing
 * Returns live database-backed content for the landing page.
 * Distinguishes unavailable DB (`statsAvailable: false`, null values)
 * from verified zero counts (`statsAvailable: true`, exact integers).
 */
import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { SiteConfigModel } from "@/backend/lib/models/site-config"
import { blogPosts } from "@/backend/lib/blog-posts"

export const revalidate = 0
export const dynamic = "force-dynamic"

export async function GET() {
  const siteConfig = isDatabaseAvailable()
    ? await SiteConfigModel.get().catch(() => SiteConfigModel.getDefault())
    : SiteConfigModel.getDefault()

  let statsAvailable = false
  let stats: Record<string, number | null> = {
    students: null,
    colleges: null,
    recruiters: null,
    drives: null,
    problemsSolved: null,
    applications: null,
    confirmedPlacements: null,
  }
  let openCareers = 0
  let topColleges: string[] = []

  if (isDatabaseAvailable()) {
    try {
      const db = await getDatabase()

      const [
        studentCount,
        verifiedCollegeCount,
        verifiedCompanyCount,
        jobCounts,
        problemsResult,
        applicationsResult,
        confirmedPlacements,
        careersResult,
        collegesResult,
      ] = await Promise.all([
        db.collection("users").countDocuments({ role: "student" }),
        db.collection("colleges").countDocuments({ verificationStatus: "verified" }),
        db.collection("companies").countDocuments({ verificationStatus: "verified" }),
        db.collection("jobs").countDocuments({ status: { $ne: "pending_review" } }),
        db
          .collection("users")
          .aggregate([
            { $match: { role: "student" } },
            {
              $group: {
                _id: null,
                total: {
                  $sum: {
                    $ifNull: ["$aggregatedStats.totalProblems", { $ifNull: ["$stats.totalProblems", 0] }],
                  },
                },
              },
            },
          ])
          .toArray(),
        db
          .collection("jobs")
          .aggregate([{ $group: { _id: null, total: { $sum: { $ifNull: ["$applications", 0] } } } }])
          .toArray(),
        db.collection("placement_outcomes").countDocuments({ status: { $in: ["accepted", "confirmed", "joined"] } }),
        db.collection("careers").countDocuments({ active: true }),
        db
          .collection("users")
          .aggregate([
            { $match: { role: "student", collegeCode: { $exists: true, $nin: [null, ""] } } },
            { $group: { _id: "$collegeCode", studentCount: { $sum: 1 } } },
            { $sort: { studentCount: -1 } },
            {
              $lookup: {
                from: "colleges",
                localField: "_id",
                foreignField: "collegeId",
                as: "collegeRecord",
                pipeline: [{ $match: { verificationStatus: "verified" } }, { $project: { collegeId: 1 } }],
              },
            },
            { $match: { "collegeRecord.0": { $exists: true } } },
            { $limit: 8 },
            { $project: { _id: 0, collegeCode: "$_id", studentCount: 1 } },
          ])
          .toArray(),
      ])

      statsAvailable = true
      stats = {
        students: studentCount,
        colleges: verifiedCollegeCount,
        recruiters: verifiedCompanyCount,
        drives: jobCounts,
        problemsSolved: problemsResult[0]?.total ?? 0,
        applications: applicationsResult[0]?.total ?? 0,
        confirmedPlacements,
      }
      openCareers = careersResult
      topColleges = collegesResult.map((c: { collegeCode?: string }) => c.collegeCode).filter(Boolean) as string[]
    } catch (e) {
      console.error("Landing API DB error:", e instanceof Error ? e.name : "Error")
    }
  }

  return NextResponse.json({
    siteConfig,
    statsAvailable,
    stats,
    openCareers,
    topColleges,
    recentPosts: blogPosts.slice(0, 3).map(({ slug, title, tag, tagColor, date, readTime, excerpt }) => ({
      slug,
      title,
      tag,
      tagColor,
      date,
      readTime,
      excerpt,
    })),
  })
}
