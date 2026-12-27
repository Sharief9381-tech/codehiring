/**
 * GET /api/recruiter/dashboard
 * Returns real-time stats, pipeline, job breakdown, and conversion metrics for the recruiter dashboard.
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { isDatabaseAvailable } from "@/backend/lib/database"
import { JobModel } from "@/backend/lib/models/job"
import { ShortlistModel } from "@/backend/lib/models/shortlist"

export async function GET() {
  try {
    const { user, response: _authRes } = await requireRole(["recruiter"])
    if (_authRes) return _authRes

    if (!isDatabaseAvailable()) {
      return NextResponse.json({
        activeJobs: 0,
        totalApplications: 0,
        requiresReview: 0,
        totalShortlisted: 0,
        totalInterviewed: 0,
        interviewsScheduled: 0,
        offersSent: 0,
        acceptedHires: 0,
        rejectedCount: 0,
        conversionRates: {
          screeningToInterviewRate: null,
          interviewSuccessRate: null,
          offerAcceptanceRate: null,
        },
        timeToHireDays: null,
        jobStats: [],
        shortlists: [],
        pipeline: [],
      })
    }

    const recruiterId = user._id?.toString() ?? ""

    const [jobs, shortlists] = await Promise.all([
      JobModel.findAll({ recruiterId }),
      ShortlistModel.findByRecruiter(recruiterId),
    ])

    const activeJobs = jobs.filter((j) => j.status === "active").length
    const totalApplications = jobs.reduce((sum, j) => sum + (j.applications ?? 0), 0)

    // Flatten all candidates across all shortlists
    const allCandidates = shortlists.flatMap((s) => s.candidates ?? [])
    const totalShortlisted = allCandidates.length

    const stageCount = (stage: string) =>
      allCandidates.filter((c) => c.stage === stage).length

    const screeningCount = stageCount("Screening")
    const technicalCount = stageCount("Technical Interview")
    const hrCount = stageCount("HR Interview")
    const offersSent = stageCount("Offer Sent")
    const acceptedHires = stageCount("Accepted")
    const rejectedCount = stageCount("Rejected")

    const interviewsScheduled = technicalCount + hrCount
    const totalInterviewed = technicalCount + hrCount + offersSent + acceptedHires
    const totalOffersIssued = offersSent + acceptedHires

    // Full 6-stage pipeline funnel (Applied from real job applications + shortlist stages)
    const pipeline = [
      { stage: "Applied", count: totalApplications },
      { stage: "Screening", count: screeningCount },
      { stage: "Technical Interview", count: technicalCount },
      { stage: "HR Interview", count: hrCount },
      { stage: "Offer Sent", count: offersSent },
      { stage: "Accepted", count: acceptedHires },
      { stage: "Rejected", count: rejectedCount },
    ]

    // Strictly computed conversion rates — null when denominator is 0 (never invent)
    const screeningToInterviewRate =
      totalShortlisted > 0 ? Math.round((totalInterviewed / totalShortlisted) * 100) : null
    const interviewSuccessRate =
      totalInterviewed > 0 ? Math.round((totalOffersIssued / totalInterviewed) * 100) : null
    const offerAcceptanceRate =
      totalOffersIssued > 0 ? Math.round((acceptedHires / totalOffersIssued) * 100) : null

    // Per-job application breakdown
    const jobStats = jobs.slice(0, 12).map((j) => ({
      _id: j._id?.toString(),
      title: j.title,
      type: j.type,
      location: j.location,
      status: j.status,
      applications: j.applications ?? 0,
      views: j.views ?? 0,
      deadline: j.deadline ?? null,
      skills: j.skills ?? [],
    }))

    // Recent shortlists (last 6)
    const recentShortlists = shortlists.slice(0, 6).map((s) => ({
      _id: s._id?.toString(),
      name: s.name,
      candidates: s.candidates?.length ?? 0,
      status: s.status,
      updatedAt: s.updatedAt,
    }))

    return NextResponse.json({
      activeJobs,
      totalApplications,
      requiresReview: screeningCount,
      totalShortlisted,
      totalInterviewed,
      interviewsScheduled,
      offersSent,
      acceptedHires,
      rejectedCount,
      conversionRates: {
        screeningToInterviewRate,
        interviewSuccessRate,
        offerAcceptanceRate,
      },
      // Time-to-hire requires hiredAt timestamps which are not currently stored
      timeToHireDays: null,
      jobStats,
      shortlists: recentShortlists,
      pipeline,
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error("GET /api/recruiter/dashboard error:", error)
    return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500 })
  }
}
