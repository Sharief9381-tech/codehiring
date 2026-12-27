"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  Briefcase,
  Users,
  BookmarkCheck,
  UserCheck,
  Send,
  Trophy,
  Clock,
  RefreshCw,
  AlertCircle,
  Plus,
  Search,
  GitBranch,
  ArrowRight,
  BarChart3,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { MetricCard } from "@/frontend/components/dashboard/ui/metric-card"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { RecommendedCandidates } from "@/frontend/components/recruiter/recommended-candidates"
import { RecruiterCopilot } from "@/frontend/components/recruiter/recruiter-copilot"

interface PipelineStage {
  stage: string
  count: number
}

interface ShortlistSummary {
  _id: string
  name: string
  candidates: number
  status: string
  updatedAt: string
}

interface JobStatRow {
  _id: string
  title: string
  type: string
  location?: string
  status: string
  applications: number
  views: number
  deadline?: string | null
  skills: string[]
}

interface RecruiterDashboardPayload {
  activeJobs: number
  totalApplications: number
  requiresReview: number
  totalShortlisted: number
  totalInterviewed: number
  interviewsScheduled: number
  offersSent: number
  acceptedHires: number
  rejectedCount: number
  conversionRates: {
    screeningToInterviewRate: number | null
    interviewSuccessRate: number | null
    offerAcceptanceRate: number | null
  }
  timeToHireDays: number | null
  jobStats: JobStatRow[]
  shortlists: ShortlistSummary[]
  pipeline: PipelineStage[]
  lastUpdated?: string
}

const STAGE_BAR_COLOR: Record<string, string> = {
  Applied: "bg-slate-500",
  Screening: "bg-violet-500",
  "Technical Interview": "bg-blue-500",
  "HR Interview": "bg-cyan-500",
  "Offer Sent": "bg-amber-500",
  Accepted: "bg-emerald-500",
  Rejected: "bg-rose-500",
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function RecruiterDashboardClient({
  recruiterName,
  companyName,
}: {
  recruiterName: string
  companyName: string
}) {
  const [data, setData] = useState<RecruiterDashboardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/recruiter/dashboard")
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      setData(await res.json())
    } catch {
      setError("Could not load recruiter dashboard metrics. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const pipeline = data?.pipeline ?? []
  const maxStage = Math.max(...pipeline.map((p) => p.count), 1)
  const rates = data?.conversionRates

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground truncate">
            Recruitment Command Centre
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5 truncate">
            {recruiterName} · {companyName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <Link href="/recruiter/search">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Search talent
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/recruiter/jobs">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create job
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-foreground">
            <AlertCircle className="h-4 w-4 text-destructive shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </div>
      )}

      {/* Overview KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <MetricCard
          label="Active Jobs"
          value={data?.activeJobs ?? 0}
          subtitle="Open postings"
          icon={Briefcase}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/10"
          loading={loading}
        />
        <MetricCard
          label="Applications"
          value={data?.totalApplications ?? 0}
          subtitle="Across all jobs"
          icon={Users}
          accentClassName="text-blue-700 dark:text-blue-400 bg-blue-500/10"
          loading={loading}
        />
        <MetricCard
          label="Needs Review"
          value={data?.requiresReview ?? 0}
          subtitle="In screening"
          icon={Clock}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/10"
          loading={loading}
        />
        <MetricCard
          label="Shortlisted"
          value={data?.totalShortlisted ?? 0}
          subtitle="In shortlists"
          icon={BookmarkCheck}
          accentClassName="text-indigo-700 dark:text-indigo-400 bg-indigo-500/10"
          loading={loading}
        />
        <MetricCard
          label="Interviews"
          value={data?.interviewsScheduled ?? 0}
          subtitle="Tech + HR stages"
          icon={UserCheck}
          accentClassName="text-cyan-700 dark:text-cyan-400 bg-cyan-500/10"
          loading={loading}
        />
        <MetricCard
          label="Offers Sent"
          value={data?.offersSent ?? 0}
          subtitle="Awaiting response"
          icon={Send}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/10"
          loading={loading}
        />
        <MetricCard
          label="Hired"
          value={data?.acceptedHires ?? 0}
          subtitle="Accepted offers"
          icon={Trophy}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/10"
          loading={loading}
        />
      </div>

      {/* Pipeline + Conversions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 min-w-0">
          <SectionCard
            title="Hiring pipeline"
            description="Applied → Screening → Technical Interview → HR Interview → Offer Sent → Accepted / Rejected"
            loading={loading}
            error={error}
            onRetry={() => void loadDashboard()}
            action={
              <Link
                href="/recruiter/shortlists"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Update stages <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {pipeline.every((s) => s.count === 0) ? (
              <EmptyState
                icon={GitBranch}
                title="No candidates in your pipeline yet"
                description="Create a job posting or add candidates to a shortlist to track hiring stages."
              />
            ) : (
              <div className="space-y-3.5">
                {pipeline.map((stage) => {
                  const pct = stage.count > 0 ? Math.max(4, Math.round((stage.count / maxStage) * 100)) : 0
                  const barColor = STAGE_BAR_COLOR[stage.stage] ?? "bg-primary"
                  return (
                    <div key={stage.stage} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${barColor}`} aria-hidden="true" />
                          <span className="font-medium text-foreground">{stage.stage}</span>
                        </div>
                        <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                          {stage.count} candidate{stage.count === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <SectionCard
            title="Recruitment analytics"
            description="Calculated only when stage counts are greater than zero."
            loading={loading}
            action={
              <Link
                href="/recruiter/analytics"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Full analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Screening → Interview</p>
                <p className="text-2xl font-bold tabular-nums text-foreground mt-1">
                  {rates?.screeningToInterviewRate !== null && rates?.screeningToInterviewRate !== undefined
                    ? `${rates.screeningToInterviewRate}%`
                    : "—"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {data?.totalShortlisted ? `${data.totalInterviewed}/${data.totalShortlisted} shortlisted` : "No shortlist data yet"}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Interview → Offer</p>
                <p className="text-2xl font-bold tabular-nums text-foreground mt-1">
                  {rates?.interviewSuccessRate !== null && rates?.interviewSuccessRate !== undefined
                    ? `${rates.interviewSuccessRate}%`
                    : "—"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {data?.totalInterviewed ? `${(data.offersSent ?? 0) + (data.acceptedHires ?? 0)}/${data.totalInterviewed} interviewed` : "No interview data yet"}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Offer acceptance</p>
                <p className="text-2xl font-bold tabular-nums text-foreground mt-1">
                  {rates?.offerAcceptanceRate !== null && rates?.offerAcceptanceRate !== undefined
                    ? `${rates.offerAcceptanceRate}%`
                    : "—"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {(data?.offersSent ?? 0) + (data?.acceptedHires ?? 0) > 0
                    ? `${data?.acceptedHires} accepted`
                    : "No offers issued yet"}
                </p>
              </div>
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4">
                <p className="text-xs text-muted-foreground">Time-to-hire</p>
                <p className="text-sm font-medium text-muted-foreground mt-2">
                  Not tracked yet
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Requires accepted offer timestamps.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Candidate discovery + Recent shortlists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 min-w-0">
          <RecommendedCandidates />
        </div>
        <div className="lg:col-span-4 min-w-0">
          <SectionCard
            title="Recent shortlists"
            description="Saved candidate lists and status."
            loading={loading}
            action={
              <Link
                href="/recruiter/shortlists"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Manage <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {!data || data.shortlists.length === 0 ? (
              <EmptyState
                icon={BookmarkCheck}
                title="No shortlists yet"
                description="Save matching candidates into shortlists to collaborate on hiring stages."
              />
            ) : (
              <ul className="space-y-2.5">
                {data.shortlists.map((list) => (
                  <li key={list._id}>
                    <Link
                      href="/recruiter/shortlists"
                      className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 p-3 hover:border-primary/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{list.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {list.candidates} candidate{list.candidates === 1 ? "" : "s"}
                          {formatDate(list.updatedAt) ? ` · ${formatDate(list.updatedAt)}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={list.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Job-wise application statistics */}
      <SectionCard
        title="Job-wise applications"
        description="Real application counts, views, and deadlines per posting."
        loading={loading}
        action={
          <Button asChild size="sm" variant="outline">
            <Link href="/recruiter/jobs">Manage jobs</Link>
          </Button>
        }
      >
        {!data || data.jobStats.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No job postings yet"
            description="Create your first job posting to start receiving and tracking applications."
            action={
              <Button asChild size="sm">
                <Link href="/recruiter/jobs">Create job</Link>
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="pb-2.5 pr-4">Job Title</th>
                  <th className="pb-2.5 pr-4">Type</th>
                  <th className="pb-2.5 pr-4 text-right">Applications</th>
                  <th className="pb-2.5 pr-4 text-right">Views</th>
                  <th className="pb-2.5 pr-4">Deadline</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {data.jobStats.map((job) => (
                  <tr key={job._id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-foreground">{job.title}</p>
                      {job.location && (
                        <p className="text-xs text-muted-foreground">{job.location}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">{job.type}</td>
                    <td className="py-3 pr-4 text-right tabular-nums font-semibold text-foreground">{job.applications}</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-muted-foreground">{job.views}</td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">
                      {formatDate(job.deadline) ?? "Not set"}
                    </td>
                    <td className="py-3 text-right">
                      <StatusBadge status={job.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* AI-assisted candidate matcher (existing real integration) */}
      <RecruiterCopilot />
    </div>
  )
}
