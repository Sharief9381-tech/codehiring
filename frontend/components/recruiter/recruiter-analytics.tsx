"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from "recharts"
import { TrendingUp, Clock, Award, Briefcase, RefreshCw, AlertCircle } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { MetricCard } from "@/frontend/components/dashboard/ui/metric-card"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { ATS_TOOLTIP_STYLE } from "@/shared/recruiter-utils"

interface AnalyticsData {
  empty?: boolean
  filters?: {
    availableJobs: Array<{ id: string; title: string }>
    availableInstitutions: string[]
  }
  summary: {
    conversionRate: number | null
    appToInterviewRate: number | null
    interviewToOfferRate: number | null
    offerAcceptance: number | null
    totalHired: number
    totalOffered: number
    totalAccepted: number
    activeJobs: number
    closedJobs: number
    draftJobs: number
    totalApplications: number
    totalShortlisted: number
    avgTimeToHireDays: number | null
  }
  hiringFunnel: { name: string; value: number }[]
  weeklyTrend: { week: string; applications: number; shortlisted: number }[]
  stageBreakdown: { stage: string; count: number }[]
  lastUpdated?: string
}

export function RecruiterAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [range, setRange] = useState("all")
  const [jobId, setJobId] = useState("all")
  const [institution, setInstitution] = useState("all")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({ range, jobId, institution })
      const res = await fetch(`/api/recruiter/analytics?${qs.toString()}`, { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
    } catch {
      setError("Could not load hiring analytics. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [range, jobId, institution])

  useEffect(() => {
    void loadAnalytics()
  }, [loadAnalytics])

  const activeData = data
  const summary = activeData?.summary
  const funnel = activeData?.hiringFunnel ?? []
  const funnelMax = Math.max(1, ...funnel.map((f) => f.value))
  const isEmpty = !activeData || activeData.empty

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Hiring Analytics"
        description="Track funnel conversions, application volume, stage distribution, and offer outcomes using verified recruitment records."
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAnalytics()} disabled={loading} className="gap-1.5 h-9">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {/* Filter toolbar: Date range, Job role, Institution */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Date Range</span>
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="h-8 w-[145px] text-xs bg-background" aria-label="Analytics date range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="90d">Last 90 days</SelectItem>
              <SelectItem value="180d">Last 6 months</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Job Role</span>
          <Select value={jobId} onValueChange={setJobId}>
            <SelectTrigger className="h-8 w-[190px] text-xs bg-background" aria-label="Filter analytics by job role">
              <SelectValue placeholder="All Jobs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Jobs</SelectItem>
              {(data?.filters?.availableJobs ?? []).map((j) => (
                <SelectItem key={j.id} value={j.id} className="text-xs">{j.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Institution</span>
          <Select value={institution} onValueChange={setInstitution}>
            <SelectTrigger className="h-8 w-[190px] text-xs bg-background" aria-label="Filter analytics by institution">
              <SelectValue placeholder="All Institutions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Institutions</SelectItem>
              {(data?.filters?.availableInstitutions ?? []).map((inst) => (
                <SelectItem key={inst} value={inst} className="text-xs">{inst}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadAnalytics()}>Retry</Button>
        </div>
      )}

      {isEmpty && !loading ? (
        <SectionCard title="No recruitment metrics recorded yet" description="Analytics populate automatically once you publish jobs or shortlist candidates.">
          <EmptyState
            icon={TrendingUp}
            title="Start tracking your hiring funnel"
            description="Create a job posting or search for candidates to generate conversion trends and stage distributions."
            action={
              <Button asChild size="sm" className="bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
                <Link href="/recruiter/jobs">Create Job Posting</Link>
              </Button>
            }
          />
        </SectionCard>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Total Applications"
              value={(summary?.totalApplications ?? 0).toLocaleString("en-US")}
              subtitle={`${summary?.activeJobs ?? 0} active job postings`}
              icon={Briefcase}
              accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12"
              loading={loading}
            />
            <MetricCard
              label="App → Hire Rate"
              value={summary?.conversionRate != null ? `${summary.conversionRate}%` : "N/A"}
              subtitle={
                summary?.totalApplications
                  ? `${summary.totalHired} hired of ${summary.totalApplications} applications`
                  : "No applications recorded"
              }
              icon={TrendingUp}
              accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/12"
              loading={loading}
            />
            <MetricCard
              label="Offer Acceptance Rate"
              value={summary?.offerAcceptance != null ? `${summary.offerAcceptance}%` : "N/A"}
              subtitle={
                (summary?.totalOffered ?? 0) > 0
                  ? `${summary?.totalHired ?? 0} accepted of ${summary?.totalOffered ?? 0} offers`
                  : "No offers issued yet"
              }
              icon={Award}
              accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12"
              loading={loading}
            />
            <MetricCard
              label="Avg. Time-to-Hire"
              value={summary?.avgTimeToHireDays != null ? `${summary.avgTimeToHireDays} days` : "N/A"}
              subtitle={summary?.avgTimeToHireDays != null ? "Application to offer accepted" : "Requires hire timestamps"}
              icon={Clock}
              accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12"
              loading={loading}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard
              title="Application & Shortlist Trend (6 Weeks)"
              description="Weekly volume of applications received and candidates shortlisted."
              loading={loading}
            >
              <div className="relative h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeData?.weeklyTrend ?? []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                    <XAxis dataKey="week" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip wrapperStyle={{ zIndex: 30 }} contentStyle={ATS_TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line type="monotone" dataKey="applications" name="Applications" stroke="#6D28D9" strokeWidth={2.5} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="shortlisted" name="Shortlisted" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="Recruitment Funnel"
              description="Cumulative conversion from applications received through accepted offers."
              loading={loading}
            >
              <div className="space-y-4">
                {funnel.map((stage) => {
                  const pct = stage.value > 0 ? Math.max(4, Math.round((stage.value / funnelMax) * 100)) : 0
                  return (
                    <div key={stage.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-medium text-foreground">{stage.name}</span>
                        <span className="tabular-nums text-muted-foreground">
                          <strong className="text-foreground">{stage.value.toLocaleString("en-US")}</strong> ({stage.value > 0 ? `${Math.round((stage.value / funnelMax) * 100)}%` : "0%"})
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-[#6D28D9] dark:bg-[#8B5CF6]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </SectionCard>
          </div>

          <SectionCard
            title="Candidates by Current Stage"
            description="Snapshot of candidates currently sitting in each pipeline stage."
            loading={loading}
          >
            {(activeData?.stageBreakdown ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No candidates currently assigned to pipeline stages.</p>
            ) : (
              <div className="relative h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeData?.stageBreakdown ?? []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                    <XAxis dataKey="stage" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip wrapperStyle={{ zIndex: 30 }} contentStyle={ATS_TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Candidates" fill="#6D28D9" radius={[4, 4, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  )
}
