"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  GraduationCap,
  Users,
  CheckCircle2,
  Clock,
  Search,
  Briefcase,
  RefreshCw,
  AlertCircle,
  Megaphone,
  FileDown,
  ArrowRight,
  Building2,
  RotateCcw,
  IndianRupee,
  TrendingUp,
  Info,
  Eye,
  X,
} from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import { Button } from "@/frontend/components/ui/button"
import { Badge } from "@/frontend/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { MetricCard } from "@/frontend/components/dashboard/ui/metric-card"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { CollegePageHeader } from "@/frontend/components/college/college-page-header"
import { CollegeOnboarding } from "@/frontend/components/college/college-onboarding"
import { DEMO_COLLEGE_DASHBOARD } from "@/frontend/components/college/college-demo-data"
import {
  INSTITUTIONAL_TOOLTIP_STYLE,
  formatPackageLpa,
  formatReadableDate,
} from "@/shared/college-utils"
import type { CollegeProfile } from "@/shared/types"

interface DepartmentStat {
  name: string
  students: number
  eligible: number
  placed: number
  interviewing: number
  searching: number
  avgProblems: number
  avgRating: number | null
  avgProfileCompletion: number
  placementRate: number
  placementRateOfTotal: number
}

interface BatchStat {
  batch: string
  students: number
  eligible: number
  placed: number
  interviewing: number
  searching: number
  avgProblems: number
  placementRate: number
}

interface SupportStudent {
  id: string
  name: string
  rollNumber: string
  branch: string
  graduationYear: number | null
  totalProblems: number
  platforms: number
  profileCompletionPct: number
  reasons: string[]
  placementStatus: string
}

interface ActiveDrive {
  _id: string
  title: string
  companyName: string
  type: string
  location?: string
  deadline?: string | null
  applications: number
  status: string
}

interface AnnouncementItem {
  _id: string
  title: string
  message: string
  type: string
  pinned?: boolean
  createdAt: string
}

interface CollegeDashboardPayload {
  college: { name: string; code: string; location?: string }
  filters: {
    department: string
    batch: string
    availableDepartments: string[]
    availableBatches: string[]
  }
  overview: {
    totalStudents: number
    activeStudents: number
    eligibleStudents: number
    incompleteProfiles: number
    lowActivityStudents: number
    registrationRate: number
    avgProfileCompletion: number
    avgProblems: number | null
    avgContributions: number | null
    avgRating: number | null
    placementRate: number | null
    placementRateOfTotal: number | null
    avgPackageLpa: number | null
    highestPackageLpa: number | null
    packageSampleSize: number
    activeDrivesCount: number
    totalDrivesCount: number
  }
  placement: {
    total: number
    eligible: number
    placed: number
    interviewing: number
    searching: number
    placementRate: number | null
    placementRateOfTotal: number | null
  }
  pipeline: Array<{ stage: string; count: number }>
  departments: DepartmentStat[]
  batches: BatchStat[]
  companyHiring: Array<{ company: string; hired: number }>
  needsSupport: SupportStudent[]
  activeDrives: ActiveDrive[]
  announcements: AnnouncementItem[]
  lastUpdated: string
}

const PIPELINE_COLORS = ["#64748B", "#7C3AED", "#D97706", "#059669"]

export function CollegeDashboardClient({ college }: { college: CollegeProfile }) {
  const [data, setData] = useState<CollegeDashboardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [department, setDepartment] = useState("all")
  const [batch, setBatch] = useState("all")
  const [companiesCount, setCompaniesCount] = useState(0)
  const [demoMode, setDemoMode] = useState(false)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (department !== "all") params.set("department", department)
      if (batch !== "all") params.set("batch", batch)
      const qs = params.toString()
      const [res, compRes] = await Promise.all([
        fetch(`/api/college/dashboard${qs ? `?${qs}` : ""}`, { cache: "no-store" }),
        fetch("/api/college/companies", { cache: "no-store" }).catch(() => null),
      ])
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      setData(await res.json())
      if (compRes && compRes.ok) {
        const compJson = await compRes.json().catch(() => null)
        setCompaniesCount(Array.isArray(compJson?.companies) ? compJson.companies.length : 0)
      }
    } catch {
      setError("Unable to retrieve placement records right now. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [department, batch])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const activeData: CollegeDashboardPayload | null = demoMode
    ? (DEMO_COLLEGE_DASHBOARD as unknown as CollegeDashboardPayload)
    : data
  const collegeName = activeData?.college.name ?? college.collegeName ?? college.name
  const collegeCode = activeData?.college.code ?? college.collegeCode
  const overview = activeData?.overview
  const placement = activeData?.placement
  const availableDepartments = activeData?.filters.availableDepartments ?? []
  const availableBatches = activeData?.filters.availableBatches ?? []
  const hasFilters = !demoMode && (department !== "all" || batch !== "all")

  const placementRateValue =
    overview?.placementRate != null ? `${overview.placementRate}%` : "N/A"
  const placementRateSub =
    overview?.placementRate != null
      ? `${placement?.placed ?? 0} placed of ${placement?.eligible ?? 0} eligible`
      : "No eligible student records yet"

  const packageValue =
    overview?.avgPackageLpa != null ? formatPackageLpa(overview.avgPackageLpa) : "Not recorded"
  const packageSub =
    overview?.avgPackageLpa != null
      ? `Highest: ${formatPackageLpa(overview.highestPackageLpa)} (${overview.packageSampleSize} placed with salary)`
      : (placement?.placed ?? 0) > 0
        ? `${placement?.placed} placed · compensation not recorded`
        : "No placed students with recorded compensation"

  const maxPipeline = Math.max(1, ...(activeData?.pipeline ?? []).map((p) => p.count))

  return (
    <div className="space-y-6 pb-10">
      {/* ── DEMO PREVIEW BANNER (isolated, opt-in only) ──────────── */}
      {demoMode && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Eye className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <p className="text-foreground">
              <strong>Demo Evaluation Mode:</strong> Viewing synthetic records for Riverdale Institute of Technology. Your live institutional data is untouched.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setDemoMode(false)}
            className="h-8 gap-1 text-xs border-amber-500/40 bg-background/60 shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Demo
          </Button>
        </div>
      )}

      {/* ── UNIFIED INSTITUTIONAL HEADER ─────────────────────────── */}
      <CollegePageHeader
        title={collegeName}
        description="Executive placement overview covering eligibility, offers, active campus drives, and student readiness."
        meta={
          <>
            {collegeCode && <span>Institution Code: <strong className="text-foreground font-medium">{collegeCode}</strong></span>}
            {activeData?.college.location && (
              <>
                <span aria-hidden="true">·</span>
                <span>{activeData.college.location}</span>
              </>
            )}
            {activeData?.lastUpdated && !demoMode && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Updated{" "}
                  {new Date(activeData.lastUpdated).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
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
              disabled={loading || demoMode}
              className="gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button asChild size="sm" variant="outline" className="gap-1.5">
              <Link href="/college/reports">
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                Reports
              </Link>
            </Button>
            <Button
              asChild
              size="sm"
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Link href="/college/drives">
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                Campus Drives
              </Link>
            </Button>
          </>
        }
      />

      {/* ── ONBOARDING CHECKLIST (auto-hides when setup completes) ── */}
      {!loading && !demoMode && (
        <CollegeOnboarding
          collegeCode={collegeCode}
          hasInstitutionProfile={Boolean(collegeName && collegeCode)}
          hasDepartmentsAndBatches={availableDepartments.some((d) => d !== "Unspecified") && availableBatches.length > 0}
          studentsCount={data?.overview.totalStudents ?? 0}
          companiesCount={companiesCount}
          drivesCount={data?.overview.totalDrivesCount ?? 0}
          onPreviewDemo={() => setDemoMode(true)}
        />
      )}

      {/* ── COHORT FILTERS ───────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Department</span>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="h-8 w-[165px] text-xs" aria-label="Filter by department">
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {availableDepartments.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Graduation Batch</span>
            <Select value={batch} onValueChange={setBatch}>
              <SelectTrigger className="h-8 w-[140px] text-xs" aria-label="Filter by graduation batch">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {availableBatches.map((b) => (
                  <SelectItem key={b} value={b}>
                    Batch {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDepartment("all")
                setBatch("all")
              }}
              className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </Button>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Placement rate = Placed ÷ Eligible students
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadDashboard()}>
            Retry
          </Button>
        </div>
      )}

      {/* ── EXECUTIVE KPI GRID (4 × 2) ───────────────────────────── */}
      <section aria-label="Executive placement metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Registered Students"
          value={(overview?.totalStudents ?? 0).toLocaleString("en-US")}
          subtitle={`${overview?.activeStudents ?? 0} with linked coding profiles (${overview?.registrationRate ?? 0}%)`}
          icon={GraduationCap}
          accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12"
          loading={loading}
        />
        <MetricCard
          label="Eligible Students"
          value={(overview?.eligibleStudents ?? 0).toLocaleString("en-US")}
          subtitle="Available and open for campus placement"
          icon={Users}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12"
          loading={loading}
        />
        <MetricCard
          label="Students Placed"
          value={(placement?.placed ?? 0).toLocaleString("en-US")}
          subtitle="Confirmed placement offers recorded"
          icon={CheckCircle2}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/12"
          loading={loading}
        />
        <MetricCard
          label="Placement Rate"
          value={placementRateValue}
          subtitle={placementRateSub}
          icon={TrendingUp}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/12"
          loading={loading}
        />
        <MetricCard
          label="Awaiting Placement"
          value={(placement?.searching ?? 0).toLocaleString("en-US")}
          subtitle="Registered students currently seeking offers"
          icon={Search}
          accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12"
          loading={loading}
        />
        <MetricCard
          label="Currently Interviewing"
          value={(placement?.interviewing ?? 0).toLocaleString("en-US")}
          subtitle="Participating in active recruitment rounds"
          icon={Clock}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12"
          loading={loading}
        />
        <MetricCard
          label="Active Campus Drives"
          value={(overview?.activeDrivesCount ?? 0).toLocaleString("en-US")}
          subtitle={`${overview?.totalDrivesCount ?? 0} total drive${(overview?.totalDrivesCount ?? 0) === 1 ? "" : "s"} recorded`}
          icon={Briefcase}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12"
          loading={loading}
        />
        <MetricCard
          label="Average Package"
          value={packageValue}
          subtitle={packageSub}
          icon={IndianRupee}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12"
          loading={loading}
        />
      </section>

      {/* ── DEPARTMENT COMPARISON + RECRUITMENT PIPELINE ─────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 min-w-0">
          <SectionCard
            title="Department-wise Placement Comparison"
            description="Normalized departments showing eligible pool, confirmed placements, and placement rate."
            loading={loading}
            error={error}
            onRetry={() => void loadDashboard()}
            action={
              <Link
                href="/college/analytics"
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
              >
                Detailed analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {!activeData || activeData.departments.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No department records available"
                description="Once students register with their department name under your institution code, comparisons will appear here automatically."
              />
            ) : (
              <div className="space-y-5">
                <div className="relative h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={activeData.departments} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                      <XAxis dataKey="name" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        wrapperStyle={{ zIndex: 30 }}
                        contentStyle={INSTITUTIONAL_TOOLTIP_STYLE}
                        itemStyle={{ color: "var(--foreground)", fontWeight: 500 }}
                        labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar dataKey="eligible" name="Eligible Students" fill="#7C3AED" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      <Bar dataKey="placed" name="Students Placed" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                        <th className="pb-2.5 pr-4">Department</th>
                        <th className="pb-2.5 pr-4 text-right">Registered</th>
                        <th className="pb-2.5 pr-4 text-right">Eligible</th>
                        <th className="pb-2.5 pr-4 text-right">Placed</th>
                        <th className="pb-2.5 pr-4 text-right">Avg. Solved</th>
                        <th className="pb-2.5 text-right">Rate (Eligible)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {activeData.departments.map((d) => (
                        <tr key={d.name} className="hover:bg-muted/30 transition-colors">
                          <td className="py-2.5 pr-4 font-medium text-foreground">{d.name}</td>
                          <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.students}</td>
                          <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.eligible}</td>
                          <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                            {d.placed}
                          </td>
                          <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.avgProblems}</td>
                          <td className="py-2.5 text-right tabular-nums font-semibold text-foreground">
                            {d.eligible > 0 ? `${d.placementRate}%` : "N/A"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <SectionCard
            title="Recruitment Pipeline"
            description="Student progression from registration through confirmed placement."
            loading={loading}
            action={
              <Link
                href="/college/students"
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
              >
                Directory <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {!activeData || activeData.overview.totalStudents === 0 ? (
              <EmptyState
                icon={Users}
                title="No cohort pipeline yet"
                description="Register students under your college code to monitor placement progression."
              />
            ) : (
              <div className="space-y-4">
                {activeData.pipeline.map((step, idx) => {
                  const widthPct = Math.max(step.count > 0 ? 6 : 0, Math.round((step.count / maxPipeline) * 100))
                  const shareOfTotal =
                    activeData.overview.totalStudents > 0
                      ? Math.round((step.count / activeData.overview.totalStudents) * 100)
                      : 0
                  return (
                    <div key={step.stage} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">{step.stage}</span>
                        <span className="tabular-nums text-muted-foreground">
                          <strong className="text-foreground">{step.count.toLocaleString("en-US")}</strong>{" "}
                          ({shareOfTotal}% of registered)
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-md bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-md transition-all duration-300 motion-reduce:transition-none"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: PIPELINE_COLORS[idx] ?? "#64748B",
                          }}
                        />
                      </div>
                    </div>
                  )
                })}

                <div className="pt-4 mt-4 border-t border-border/70 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-muted-foreground">Avg. Profile Completion</p>
                    <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                      {overview?.avgProfileCompletion ?? 0}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-muted-foreground">Platform Adoption</p>
                    <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">
                      {overview?.registrationRate ?? 0}%
                    </p>
                  </div>
                </div>
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* ── BATCH COMPARISON + TOP RECRUITING COMPANIES ──────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 min-w-0">
          <SectionCard
            title="Graduation Batch Comparison"
            description="Current and historical cohorts kept separate for accurate institutional reporting."
            loading={loading}
          >
            {!activeData || activeData.batches.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No cohort records yet"
                description="Batch-level summaries appear once student graduation years are recorded."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Batch</th>
                      <th className="pb-2.5 pr-4 text-right">Registered</th>
                      <th className="pb-2.5 pr-4 text-right">Eligible</th>
                      <th className="pb-2.5 pr-4 text-right">Placed</th>
                      <th className="pb-2.5 pr-4 text-right">Interviewing</th>
                      <th className="pb-2.5 text-right">Placement Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {activeData.batches.map((b) => (
                      <tr key={b.batch} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-foreground">
                          {b.batch === "Unspecified" ? "Unspecified" : `Class of ${b.batch}`}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{b.students}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{b.eligible}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                          {b.placed}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-amber-700 dark:text-amber-400">
                          {b.interviewing}
                        </td>
                        <td className="py-2.5 text-right tabular-nums font-semibold text-foreground">
                          {b.eligible > 0 ? `${b.placementRate}%` : "N/A"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-5 min-w-0">
          <SectionCard
            title="Recruiting Outcomes by Company"
            description="Confirmed hires grouped by recorded employer name."
            loading={loading}
            action={
              <Link
                href="/college/companies"
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline"
              >
                Company network <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            {!activeData || activeData.companyHiring.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No employer hire counts recorded yet"
                description="When students marked as Placed include their company name, hiring totals appear here."
              />
            ) : (
              <div className="space-y-3">
                {activeData.companyHiring.slice(0, 6).map((c) => {
                  const max = Math.max(1, ...activeData.companyHiring.map((x) => x.hired))
                  const pct = Math.round((c.hired / max) * 100)
                  return (
                    <div key={c.company} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground truncate">{c.company}</span>
                        <span className="font-semibold tabular-nums text-foreground">
                          {c.hired} {c.hired === 1 ? "hire" : "hires"}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* ── UPCOMING DRIVES + RECENT ANNOUNCEMENTS ───────────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Active & Upcoming Campus Drives"
          description="Live drives available to your institution's students."
          loading={loading}
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/college/drives">Open Campus Drives</Link>
            </Button>
          }
        >
          {!activeData || activeData.activeDrives.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No active drives scheduled"
              description="Publish a campus drive or coordinate with recruiting partners to open student applications."
            />
          ) : (
            <ul className="divide-y divide-border/60">
              {activeData.activeDrives.slice(0, 5).map((drive) => (
                <li key={drive._id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{drive.title}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {drive.companyName} · {drive.type} · {drive.location || "On Campus"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {drive.applications} applicant{drive.applications === 1 ? "" : "s"}
                      {drive.deadline ? ` · Deadline: ${formatReadableDate(drive.deadline)}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={drive.status} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Recent Announcements"
          description="Official circulars and placement updates shared with students."
          loading={loading}
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/college/announcements">Manage Announcements</Link>
            </Button>
          }
        >
          {!activeData || activeData.announcements.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No announcements published"
              description="Post drive deadlines, training schedules, or shortlist updates for students."
            />
          ) : (
            <ul className="divide-y divide-border/60">
              {activeData.announcements.slice(0, 5).map((a) => (
                <li key={a._id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground truncate">{a.title}</p>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {formatReadableDate(a.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{a.message}</p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* ── PLACEMENT SUPPORT & OUTREACH ─────────────────────────── */}
      <SectionCard
        title="Students Who May Benefit From Placement Support"
        description="Unplaced students with incomplete profiles or limited recorded practice activity. Coding activity alone does not measure overall employability."
        loading={loading}
        action={
          <Button asChild size="sm" variant="outline">
            <Link href="/college/students">Review Student Directory</Link>
          </Button>
        }
      >
        {!activeData || activeData.overview.totalStudents === 0 ? (
          <EmptyState
            icon={Users}
            title="No student records registered yet"
            description="Students needing profile completion or practice guidance will be identified automatically once students register with your institution code."
          />
        ) : activeData.needsSupport.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No unplaced students currently flagged"
            description="All registered unplaced students have complete profiles and active coding links."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                  <th className="pb-2.5 pr-4">Student</th>
                  <th className="pb-2.5 pr-4">Department</th>
                  <th className="pb-2.5 pr-4 text-right">Profile</th>
                  <th className="pb-2.5 pr-4">Recommended Follow-up</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {activeData.needsSupport.slice(0, 8).map((s) => (
                  <tr key={s.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-foreground">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.rollNumber}</p>
                    </td>
                    <td className="py-3 pr-4 text-muted-foreground">{s.branch}</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-foreground">
                      {s.profileCompletionPct}%
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1.5">
                        {s.reasons.map((r) => (
                          <Badge key={r} variant="outline" className="text-xs font-normal">
                            {r}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <StatusBadge status={s.placementStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
