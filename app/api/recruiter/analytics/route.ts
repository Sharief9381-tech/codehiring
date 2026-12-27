/**
 * GET /api/recruiter/analytics
 * Returns real recruiter analytics — returns null (never 0% or 0/0) when denominators are zero.
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { JobModel } from "@/backend/lib/models/job"
import { ShortlistModel } from "@/backend/lib/models/shortlist"
import { normalizeAtsStage } from "@/shared/recruiter-utils"

const RANGE_DAYS: Record<string, number> = {
  "30d": 30,
  "90d": 90,
  "180d": 180,
  all: 3650,
}

export async function GET(request: Request) {
  try {
    const { user, response: _authRes } = await requireRole(["recruiter"])
    if (_authRes) return _authRes

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ empty: true })
    }

    const { searchParams } = new URL(request.url)
    const rangeKey = searchParams.get("range") || "all"
    const jobFilter = searchParams.get("jobId") || "all"
    const institutionFilter = searchParams.get("institution") || "all"
    const days = RANGE_DAYS[rangeKey] ?? 3650
    const cutoff = rangeKey === "all" ? null : new Date(Date.now() - days * 86400000)

    const recruiterId = user._id?.toString() ?? ""
    const [allJobs, shortlists] = await Promise.all([
      JobModel.findAll({ recruiterId }),
      ShortlistModel.findByRecruiter(recruiterId),
    ])

    const availableJobs = allJobs.map((j) => ({ id: j._id?.toString() ?? "", title: j.title }))
    const availableInstitutions = Array.from(
      new Set(
        shortlists
          .flatMap((s) => s.candidates ?? [])
          .map((c) => String(c.college || "").trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b))

    const jobs = allJobs
      .filter((j) => (!cutoff ? true : new Date(j.createdAt) >= cutoff))
      .filter((j) => (jobFilter === "all" ? true : j._id?.toString() === jobFilter))

    const allCandidates = shortlists
      .flatMap((s) => s.candidates ?? [])
      .filter((c) => (!cutoff ? true : new Date(c.addedAt) >= cutoff))
      .filter((c) =>
        institutionFilter === "all"
          ? true
          : String(c.college || "").trim() === institutionFilter,
      )

    const totalApplications = jobs.reduce((sum, j) => sum + (Number(j.applications) || 0), 0)
    const totalShortlisted = allCandidates.length

    const counts = new Map<string, number>()
    for (const c of allCandidates) {
      const st = normalizeAtsStage(c.stage)
      counts.set(st, (counts.get(st) ?? 0) + 1)
    }

    const techCount = counts.get("Technical Interview") ?? 0
    const hrCount = counts.get("HR Interview") ?? 0
    const offerIssuedOnly = counts.get("Offer Issued") ?? 0
    const accepted = counts.get("Offer Accepted") ?? 0
    const hired = accepted + (counts.get("Hired") ?? 0)
    const totalOffered = offerIssuedOnly + hired
    const totalInterviewed = techCount + hrCount + totalOffered
    const rejected = counts.get("Rejected") ?? 0

    // Never return misleading 0% when denominator is 0
    const conversionRate =
      totalApplications > 0 ? Number(((hired / totalApplications) * 100).toFixed(1)) : null
    const appToInterviewRate =
      totalApplications > 0 ? Number(((totalInterviewed / totalApplications) * 100).toFixed(1)) : null
    const interviewToOfferRate =
      totalInterviewed > 0 ? Number(((totalOffered / totalInterviewed) * 100).toFixed(1)) : null
    const offerAcceptance =
      totalOffered > 0 ? Math.round((hired / totalOffered) * 100) : null

    const hiringFunnel = [
      { name: "Applied", value: totalApplications },
      { name: "Shortlisted", value: totalShortlisted },
      { name: "Interviewed", value: totalInterviewed },
      { name: "Offer Issued", value: totalOffered },
      { name: "Accepted / Hired", value: hired },
    ]

    const now = new Date()
    const weeklyTrend = Array.from({ length: 6 }, (_, i) => {
      const weekStart = new Date(now)
      weekStart.setDate(now.getDate() - (5 - i) * 7)
      weekStart.setHours(0, 0, 0, 0)
      const weekEnd = new Date(weekStart)
      weekEnd.setDate(weekStart.getDate() + 7)
      const weekLabel = weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })

      const weekJobs = allJobs.filter((j) => {
        const created = new Date(j.createdAt)
        return created >= weekStart && created < weekEnd
      })
      const applications = weekJobs.reduce((sum, j) => sum + (Number(j.applications) || 0), 0)
      const shortlisted = allCandidates.filter((c) => {
        const added = new Date(c.addedAt)
        return added >= weekStart && added < weekEnd
      }).length

      return { week: weekLabel, applications, shortlisted }
    })

    const stageBreakdown = [
      { stage: "Under Review", count: counts.get("Under Review") ?? 0 },
      { stage: "Shortlisted", count: counts.get("Shortlisted") ?? 0 },
      { stage: "Assessment", count: counts.get("Assessment") ?? 0 },
      { stage: "Tech Interview", count: techCount },
      { stage: "HR Interview", count: hrCount },
      { stage: "Offer Issued", count: offerIssuedOnly },
      { stage: "Accepted", count: hired },
      { stage: "Rejected", count: rejected },
    ].filter((s) => s.count > 0 || totalShortlisted > 0)

    const isEmpty = allJobs.length === 0 && totalShortlisted === 0

    return NextResponse.json({
      empty: isEmpty,
      range: rangeKey,
      filters: { availableJobs, availableInstitutions },
      summary: {
        conversionRate,
        appToInterviewRate,
        interviewToOfferRate,
        offerAcceptance,
        totalHired: hired,
        totalOffered,
        totalAccepted: accepted,
        activeJobs: jobs.filter((j) => j.status === "active").length,
        closedJobs: jobs.filter((j) => j.status === "closed").length,
        draftJobs: jobs.filter((j) => j.status === "draft").length,
        totalApplications,
        totalShortlisted,
        avgTimeToHireDays: null,
      },
      hiringFunnel,
      weeklyTrend,
      stageBreakdown,
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("GET /api/recruiter/analytics error:", error)
    return NextResponse.json({ error: "Failed to load analytics" }, { status: 500 })
  }
}
