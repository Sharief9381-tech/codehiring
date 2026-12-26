import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { requireAdmin } from "@/backend/lib/auth-guards"
import { Analytics } from "@/backend/lib/analytics"
import { SAFE_USER_PROJECTION } from "@/backend/lib/models/user"

export async function GET() {
  const { response } = await requireAdmin()
  if (response) return response

  if (!isDatabaseAvailable()) {
    return NextResponse.json(
      { error: "Database unavailable" },
      { status: 503 },
    )
  }

  try {
    const adminData = await gatherAdminData()
    return NextResponse.json({
      success: true,
      data: adminData,
      generatedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error("Admin dashboard API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch admin data" },
      { status: 500 },
    )
  }
}

async function gatherAdminData() {
  const db = await getDatabase()

  const users = await db
    .collection("users")
    .find({}, { projection: SAFE_USER_PROJECTION })
    .toArray()

  const totalStudents = users.filter((u) => u.role === "student").length
  const totalColleges = users.filter((u) => u.role === "college").length
  const totalRecruiters = users.filter((u) => u.role === "recruiter").length

  const now = new Date()
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [
    activeUsers,
    dailyGrowth,
    weeklyGrowth,
    monthlyGrowth,
    jobApplications,
    analytics,
  ] = await Promise.all([
    db.collection("sessions").countDocuments({ lastAccessed: { $gte: yesterday } }),
    db.collection("users").countDocuments({ createdAt: { $gte: yesterday } }),
    db.collection("users").countDocuments({ createdAt: { $gte: weekAgo } }),
    db.collection("users").countDocuments({ createdAt: { $gte: monthAgo } }),
    db.collection("jobs").aggregate([
      { $group: { _id: null, total: { $sum: { $ifNull: ["$applications", 0] } } } },
    ]).toArray().then((res) => (res[0]?.total ?? 0) as number).catch(() => 0),
    Analytics.getAnalytics("today"),
  ])

  const platformCounts = new Map<string, number>()
  let platformConnections = 0
  let totalProblems = 0

  for (const user of users) {
    if (user.role !== "student") continue
    const linked = user.linkedPlatforms && typeof user.linkedPlatforms === "object"
      ? Object.keys(user.linkedPlatforms).filter((k) => user.linkedPlatforms[k])
      : []
    platformConnections += linked.length
    for (const pid of linked) {
      platformCounts.set(pid, (platformCounts.get(pid) ?? 0) + 1)
    }
    totalProblems += Number(user.stats?.totalProblems ?? 0)
  }

  const topPerformers = users
    .filter((u) => u.role === "student" && u.stats)
    .sort((a, b) => (b.stats?.totalProblems ?? 0) - (a.stats?.totalProblems ?? 0))
    .slice(0, 5)
    .map((u) => ({
      name: u.name,
      email: u.email,
      role: u.role,
      totalProblems: u.stats?.totalProblems ?? 0,
      rating: u.stats?.rating ?? 0,
    }))

  // Real Node.js process metrics (no random/mock numbers)
  const mem = process.memoryUsage()
  const platformHealth = Array.from(platformCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([platform, connections]) => ({
      platform,
      status: "connected",
      connections,
      lastSync: null,
      responseTime: null,
    }))

  const recentActivity = analytics.recentActivity.slice(0, 10).map((activity) => ({
    type: activity.type,
    user: activity.userRole ? `${activity.userRole} user` : "Anonymous user",
    action: getActivityDescription(activity.type, activity.page, activity.action),
    timestamp: getRelativeTime(new Date(activity.timestamp)),
    details: activity.metadata || {},
  }))

  return {
    summary: {
      totalUsers: users.length,
      activeUsers,
      totalStudents,
      totalColleges,
      totalRecruiters,
      platformConnections,
      totalProblems,
      jobApplications,
    },
    recentActivity,
    platformHealth,
    userGrowth: {
      daily: dailyGrowth,
      weekly: weeklyGrowth,
      monthly: monthlyGrowth,
    },
    systemMetrics: {
      cpuUsage: null,
      memoryUsageMB: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMB: Math.round(mem.heapUsed / (1024 * 1024)),
      diskUsage: null,
      uptimeSeconds: Math.round(process.uptime()),
      apiCalls: analytics.summary.totalEvents,
      errorRate: null,
    },
    topPerformers,
  }
}

function getActivityDescription(type: string, page?: string, action?: string): string {
  switch (type) {
    case "page_view":
      return `viewed ${page || "a page"}`
    case "user_signup":
      return "signed up"
    case "user_login":
      return "logged in"
    case "platform_link":
      return `connected ${action || "a platform"}`
    default:
      return action || "performed an action"
  }
}

function getRelativeTime(date: Date): string {
  const diffMs = Date.now() - date.getTime()
  const diffMins = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffMins < 1) return "just now"
  if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? "s" : ""} ago`
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`
  return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`
}
