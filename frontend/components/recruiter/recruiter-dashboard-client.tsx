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
  CalendarDays,
  CheckCircle2,
  Circle,
  FileDown,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { MetricCard } from "@/frontend/components/dashboard/ui/metric-card"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { RecommendedCandidates } from "@/frontend/components/recruiter/recommended-candidates"
import { RecruiterCopilot } from "@/frontend/components/recruiter/recruiter-copilot"
import {
  ATS_STAGE_BAR_COLORS,
  formatRecruiterDate,
} from "@/shared/recruiter-utils"

interface PipelineStage {
  stage: string
  count: number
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
  openPositions?: number
  shortlisted?: number
  interviewed?: number
  offers?: number
  hired?: number
}

interface InterviewRow {
  id: string
  candidateName: string
  jobTitle: string
  mode: string
  interviewer: string
  scheduledAt: string
  status: string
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
  shortlists: Array<{ _id: string; name: string; candidates: number; status: string; updatedAt: string }>
  pipeline: PipelineStage[]
  lastUpdated?: string
}

export function RecruiterDashboardClient({
  recruiterName,
  companyName,
}: {
  recruiterName: string
  companyName: string
}) {
  const [data, setData] = useState<RecruiterDashboardPayload | null>(null)
  const [interviews, setInterviews] = useState<InterviewRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [setupOpen, setSetupOpen] = useState(true)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, intRes] = await Promise.all([
        fetch("/api/recruiter/dashboard", { cache: "no-store" }),
        fetch("/api/recruiter/interviews", { cache: "no-store" }).catch(() => null),
      ])
      if (!dashRes.ok) throw new Error(`Failed (${dashRes.status})`)
      setData(await dashRes.json())
      if (intRes && intRes.ok) {
        const ij = await intRes.json().catch(() => null)
        setInterviews(Array.isArray(ij?.interviews) ? ij.interviews : [])
      }
    } catch {
      setError("Could not load recruiter dashboard metrics. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const activeData = data
  const activeInterviews = interviews.filter((i) => i.status === "scheduled" || i.status === "rescheduled")
  const displayCompany = companyName || "Your Company"

  const pipeline = activeData?.pipeline ?? []
  const maxStage = Math.max(...pipeline.map((p) => p.count), 1)
  const rates = activeData?.conversionRates
  const showSetup =
    !loading && ((data?.activeJobs ?? 0) === 0 || (data?.totalShortlisted ?? 0) === 0)

  const setupSteps = [
    { label: "Complete company profile", done: Boolean(companyName && companyName.trim()), href: "/recruiter/profile" },
    { label: "Publish your first job posting", done: (data?.activeJobs ?? 0) > 0, href: "/recruiter/jobs" },
    { label: "Search & add candidates to a talent pool", done: (data?.totalShortlisted ?? 0) > 0, href: "/recruiter/search" },
    { label: "Schedule your first candidate interview", done: interviews.length > 0, href: "/recruiter/interviews" },
  ]
  const setupDone = setupSteps.filter((s) => s.done).length

  const pendingTasks = [
    { label: "Applications awaiting review", count: activeData?.requiresReview ?? 0, href: "/recruiter/pipeline" },
    { label: "Scheduled interviews upcoming", count: activeInterviews.length, href: "/recruiter/interviews" },
    { label: "Offers awaiting response", count: activeData?.offersSent ?? 0, href: "/recruiter/pipeline" },
    { label: "Active job postings open", count: activeData?.activeJobs ?? 0, href: "/recruiter/jobs" },
  ]

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Recruitment Dashboard"
        description="Executive overview of active jobs, candidate pipeline, interviews, offers, and hiring progress."
        meta={
          <>
            <span><strong className="text-foreground font-medium">{displayCompany}</strong></span>
            <span aria-hidden="true">·</span>
            <span>{recruiterName}</span>
            {activeData?.lastUpdated && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Updated {new Date(activeData.lastUpdated).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                </span>
              </>
            )}
          </>
        }
        actions={
          <>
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
                Search Talent
              </Link>
            </Button>
            <Button asChild size="sm" className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0">
              <Link href="/recruiter/jobs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create Job
              </Link>
            </Button>
          </>
        }
      />

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </div>
      )}

      {/* Collapsible First-Time Recruiter Setup Checklist */}
      {showSetup && (
        <section className="rounded-xl border border-border bg-card overflow-hidden">
          <button
            type="button"
            onClick={() => setSetupOpen((o) => !o)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left hover:bg-muted/20 transition-colors"
            aria-expanded={setupOpen}
          >
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Getting Started Checklist ({setupDone} of {setupSteps.length} complete)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Complete these steps to start managing jobs, candidates, and interviews.
              </p>
            </div>
            <span className="text-xs font-medium text-muted-foreground">{setupOpen ? "Hide" : "Show"}</span>
          </button>
          {setupOpen && (
            <div className="grid gap-3 border-t border-border/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
              {setupSteps.map((s) => (
                <Link
                  key={s.label}
                  href={s.href}
                  className="flex items-start gap-2.5 rounded-lg border border-border bg-background/60 p-3 text-xs hover:border-violet-500/40 transition-colors"
                >
                  {s.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span className={s.done ? "text-muted-foreground line-through" : "font-medium text-foreground"}>
                    {s.label}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Balanced 4 × 2 Executive KPI Grid */}
      <section aria-label="Executive recruitment metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Active Job Postings"
          value={(activeData?.activeJobs ?? 0).toLocaleString("en-US")}
          subtitle="Published open roles"
          icon={Briefcase}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12"
          loading={loading}
        />
        <MetricCard
          label="Total Applications"
          value={(activeData?.totalApplications ?? 0).toLocaleString("en-US")}
          subtitle="Across all job postings"
          icon={Users}
          accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12"
          loading={loading}
        />
        <MetricCard
          label="Awaiting Review"
          value={(activeData?.requiresReview ?? 0).toLocaleString("en-US")}
          subtitle="Candidates in screening"
          icon={Clock}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12"
          loading={loading}
        />
        <MetricCard
          label="Shortlisted Candidates"
          value={(activeData?.totalShortlisted ?? 0).toLocaleString("en-US")}
          subtitle="Across active talent pools"
          icon={BookmarkCheck}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12"
          loading={loading}
        />
        <MetricCard
          label="Scheduled Interviews"
          value={activeInterviews.length}
          subtitle="Upcoming technical & HR rounds"
          icon={UserCheck}
          accentClassName="text-blue-700 dark:text-blue-400 bg-blue-500/12"
          loading={loading}
        />
        <MetricCard
          label="Offers Issued"
          value={(activeData?.offersSent ?? 0).toLocaleString("en-US")}
          subtitle="Awaiting candidate decisions"
          icon={Send}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12"
          loading={loading}
        />
        <MetricCard
          label="Offers Accepted"
          value={(activeData?.acceptedHires ?? 0).toLocaleString("en-US")}
          subtitle={
            rates?.offerAcceptanceRate != null
              ? `${rates.offerAcceptanceRate}% acceptance rate`
              : "No offers resolved yet"
          }
          icon={Trophy}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/12"
          loading={loading}
        />
        <MetricCard
          label="Avg. Time-to-Hire"
          value={activeData?.timeToHireDays != null ? `${activeData.timeToHireDays} days` : "N/A"}
          subtitle={activeData?.timeToHireDays != null ? "Application to offer acceptance" : "Requires hire timestamps"}
          icon={CalendarDays}
          accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12"
          loading={loading}
        />
      </section>

      {/* Pipeline + Pending Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 min-w-0">
          <SectionCard
            title="Recruitment Pipeline"
            description="Current candidate distribution across stages. Conversion rates appear separately."
            loading={loading}
            action={
              <Link href="/recruiter/pipeline" className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline">
                Open pipeline <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {pipeline.every((s) => s.count === 0) ? (
              <EmptyState
                icon={GitBranch}
                title="No candidates in your pipeline yet"
                description="Publish a job posting or shortlist candidates to start tracking hiring stages."
              />
            ) : (
              <div className="space-y-3">
                {pipeline.map((stage) => {
                  const pct = stage.count > 0 ? Math.max(4, Math.round((stage.count / maxStage) * 100)) : 0
                  const hex = ATS_STAGE_BAR_COLORS[stage.stage] ?? "#6D28D9"
                  return (
                    <div key={stage.stage} className="space-y-1">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-medium text-foreground">{stage.stage}</span>
                        <span className="tabular-nums text-xs font-semibold text-muted-foreground">
                          {stage.count.toLocaleString("en-US")}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: hex }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-5 min-w-0 space-y-6">
          <SectionCard
            title="Pending Recruitment Tasks"
            description="Operational queues requiring recruiter attention."
            loading={loading}
          >
            <ul className="divide-y divide-border/60">
              {pendingTasks.map((t) => (
                <li key={t.label} className="py-2.5 first:pt-0 last:pb-0">
                  <Link href={t.href} className="flex items-center justify-between gap-2 text-sm hover:text-violet-700 dark:hover:text-violet-400 transition-colors">
                    <span className="text-foreground">{t.label}</span>
                    <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                      {t.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard
            title="Conversion Snapshot"
            description="Shows N/A when denominator is zero."
            loading={loading}
            action={
              <Link href="/recruiter/analytics" className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline">
                Analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border border-border bg-background/60 p-3">
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {rates?.screeningToInterviewRate != null ? `${rates.screeningToInterviewRate}%` : "N/A"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">To Interview</p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3">
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {rates?.interviewSuccessRate != null ? `${rates.interviewSuccessRate}%` : "N/A"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">To Offer</p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3">
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {rates?.offerAcceptanceRate != null ? `${rates.offerAcceptanceRate}%` : "N/A"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">Acceptance</p>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Upcoming Interviews + Job-wise Performance */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 min-w-0">
          <SectionCard
            title="Upcoming Interviews"
            description="Next scheduled candidate rounds."
            loading={loading}
            action={
              <Link href="/recruiter/interviews" className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline">
                Manage →
              </Link>
            }
          >
            {activeInterviews.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No upcoming interviews"
                description="Schedule candidate rounds from the Interviews page."
              />
            ) : (
              <ul className="divide-y divide-border/60">
                {activeInterviews.slice(0, 5).map((iv) => (
                  <li key={iv.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{iv.candidateName}</p>
                      <p className="text-xs text-muted-foreground truncate">{iv.jobTitle} · {iv.mode}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {formatRecruiterDate(iv.scheduledAt)}{iv.interviewer ? ` · ${iv.interviewer}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={iv.status} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-7 min-w-0">
          <SectionCard
            title="Job-wise Performance"
            description="Application volume, deadlines, and posting status."
            loading={loading}
            action={
              <Link href="/recruiter/reports" className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline">
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                Reports
              </Link>
            }
          >
            {!activeData || activeData.jobStats.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No job postings yet"
                description="Create your first role to start tracking applications and hiring outcomes."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Job Title</th>
                      <th className="pb-2.5 pr-4 text-right">Apps</th>
                      <th className="pb-2.5 pr-4">Deadline</th>
                      <th className="pb-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {activeData.jobStats.slice(0, 6).map((j) => (
                      <tr key={j._id} className="hover:bg-muted/30">
                        <td className="py-2.5 pr-4">
                          <p className="font-medium text-foreground truncate max-w-[260px]">{j.title}</p>
                          <p className="text-xs text-muted-foreground">{j.type} · {j.location || "Remote"}</p>
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums font-semibold text-foreground">{j.applications}</td>
                        <td className="py-2.5 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                          {j.deadline ? formatRecruiterDate(j.deadline) : "Open"}
                        </td>
                        <td className="py-2.5 text-right"><StatusBadge status={j.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Candidate Discovery & Copilot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 min-w-0">
          <RecommendedCandidates />
        </div>
        <div className="lg:col-span-5 min-w-0">
          <RecruiterCopilot />
        </div>
      </div>
    </div>
  )
}
