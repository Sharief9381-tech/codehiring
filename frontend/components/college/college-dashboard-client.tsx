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
  Trophy,
  Megaphone,
  FileDown,
  ArrowRight,
  Building2,
} from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/frontend/components/ui/tabs"
import { Button } from "@/frontend/components/ui/button"
import { Badge } from "@/frontend/components/ui/badge"
import { MetricCard } from "@/frontend/components/dashboard/ui/metric-card"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { BatchAnalytics } from "@/frontend/components/college/batch-analytics"
import type { CollegeProfile } from "@/shared/types"

interface DepartmentStat {
  name: string
  students: number
  avgProblems: number
  avgContributions: number
  avgRating: number
  placed: number
  interviewing: number
  searching: number
  placementRate: number
}

interface BatchStat {
  batch: string
  students: number
  placed: number
  interviewing: number
  searching: number
  avgProblems: number
  placementRate: number
}

interface TopPerformer {
  id: string
  name: string
  rollNumber: string
  branch: string
  graduationYear: number | null
  totalProblems: number
  githubContributions: number
  contestsAttended: number
  currentRating: number
  overallRank: string
  placementStatus: string
}

interface SupportStudent {
  id: string
  name: string
  rollNumber: string
  branch: string
  totalProblems: number
  platforms: number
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
  createdAt: string
}

interface CollegeDashboardPayload {
  college: { name: string; code: string; location?: string }
  overview: {
    totalStudents: number
    activeStudents: number
    eligibleStudents: number
    incompleteProfiles: number
    lowActivityStudents: number
    registrationRate: number
    avgProblems: number
    avgContributions: number
    avgRating: number
    placementRate: number
    avgPackageLpa: number | null
    packageSampleSize: number
  }
  placement: {
    total: number
    placed: number
    interviewing: number
    searching: number
    placementRate: number
  }
  departments: DepartmentStat[]
  batches: BatchStat[]
  companyHiring: Array<{ company: string; hired: number }>
  topPerformers: TopPerformer[]
  needsSupport: SupportStudent[]
  activeDrives: ActiveDrive[]
  announcements: AnnouncementItem[]
  lastUpdated: string
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function CollegeDashboardClient({ college }: { college: CollegeProfile }) {
  const [data, setData] = useState<CollegeDashboardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("overview")

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/college/dashboard")
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      setData(await res.json())
    } catch {
      setError("Could not load college placement data. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const collegeName = data?.college.name ?? college.collegeName ?? college.name
  const collegeCode = data?.college.code ?? college.collegeCode
  const overview = data?.overview
  const placement = data?.placement

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground truncate">
            {collegeName}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {[collegeCode, data?.college.location ?? college.location].filter(Boolean).join(" · ")}
            {data?.lastUpdated && ` · Updated ${new Date(data.lastUpdated).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`}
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
            <Link href="/college/reports">
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              Export reports
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-1.5">
            <Link href="/college/drives">
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              Manage drives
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          label="Registered"
          value={(overview?.totalStudents ?? 0).toLocaleString("en-US")}
          subtitle="Total students"
          icon={GraduationCap}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/10"
          loading={loading}
        />
        <MetricCard
          label="Eligible"
          value={(overview?.eligibleStudents ?? 0).toLocaleString("en-US")}
          subtitle="Active & open to work"
          icon={Users}
          accentClassName="text-blue-700 dark:text-blue-400 bg-blue-500/10"
          loading={loading}
        />
        <MetricCard
          label="Placed"
          value={(placement?.placed ?? 0).toLocaleString("en-US")}
          subtitle="Marked as placed"
          icon={CheckCircle2}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/10"
          loading={loading}
        />
        <MetricCard
          label="Interviewing"
          value={(placement?.interviewing ?? 0).toLocaleString("en-US")}
          subtitle="In active rounds"
          icon={Clock}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/10"
          loading={loading}
        />
        <MetricCard
          label="Searching"
          value={(placement?.searching ?? 0).toLocaleString("en-US")}
          subtitle="Awaiting placement"
          icon={Search}
          accentClassName="text-muted-foreground bg-muted"
          loading={loading}
        />
        <MetricCard
          label="Placement Rate"
          value={`${overview?.placementRate ?? 0}%`}
          subtitle={
            overview?.avgPackageLpa != null
              ? `Avg ${overview.avgPackageLpa} LPA (n=${overview.packageSampleSize})`
              : "No salary data stored"
          }
          icon={Briefcase}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/10"
          loading={loading}
        />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="h-10 flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="support">
            Needs Attention
            {!loading && (overview?.incompleteProfiles ?? 0) > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                {overview?.incompleteProfiles}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="drives">Drives & Announcements</TabsTrigger>
        </TabsList>

        {/* ── OVERVIEW ─────────────────────────────────────────────── */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Department chart */}
            <div className="lg:col-span-7 min-w-0">
              <SectionCard
                title="Department placement comparison"
                description="Registered students, placed count, and average coding problems solved."
                loading={loading}
                error={error}
                onRetry={() => void loadDashboard()}
              >
                {!data || data.departments.length === 0 ? (
                  <EmptyState
                    icon={Building2}
                    title="No department records yet"
                    description="Department comparisons will appear once students with branch information register under your college code."
                  />
                ) : (
                  <div className="space-y-6">
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.departments} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                          <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "hsl(var(--card))",
                              border: "1px solid hsl(var(--border))",
                              borderRadius: "8px",
                              fontSize: "12px",
                            }}
                          />
                          <Bar dataKey="students" name="Students" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="placed" name="Placed" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                            <th className="pb-2.5 pr-4">Department</th>
                            <th className="pb-2.5 pr-4 text-right">Students</th>
                            <th className="pb-2.5 pr-4 text-right">Placed</th>
                            <th className="pb-2.5 pr-4 text-right">Avg Problems</th>
                            <th className="pb-2.5 text-right">Rate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {data.departments.map((d) => (
                            <tr key={d.name}>
                              <td className="py-2.5 pr-4 font-medium text-foreground">{d.name}</td>
                              <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.students}</td>
                              <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">{d.placed}</td>
                              <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.avgProblems}</td>
                              <td className="py-2.5 text-right tabular-nums font-semibold text-foreground">{d.placementRate}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </SectionCard>
            </div>

            {/* Top performers */}
            <div className="lg:col-span-5 min-w-0">
              <SectionCard
                title="Top performers"
                description="Ranked by problems solved, contributions, and contests."
                loading={loading}
                error={error}
                onRetry={() => void loadDashboard()}
                action={
                  <Link
                    href="/college/students"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    View all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                }
              >
                {!data || data.topPerformers.length === 0 ? (
                  <EmptyState
                    icon={Trophy}
                    title="No synced student stats yet"
                    description="Students appear here after linking and syncing their coding platforms."
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {data.topPerformers.slice(0, 6).map((student, idx) => (
                      <li
                        key={student.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-foreground">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{student.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {student.rollNumber} · {student.branch}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="text-right">
                            <p className="text-sm font-semibold tabular-nums text-foreground">{student.totalProblems}</p>
                            <p className="text-xs text-muted-foreground">solved</p>
                          </div>
                          <StatusBadge status={student.placementStatus} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </SectionCard>
            </div>
          </div>

          {/* Batch comparison */}
          <SectionCard
            title="Batch-wise placement comparison"
            description="Grouped by student graduation year stored in MongoDB."
            loading={loading}
          >
            {!data || data.batches.length === 0 ? (
              <EmptyState
                icon={GraduationCap}
                title="No batch data yet"
                description="Batch metrics will appear once students with graduation years are registered."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Batch</th>
                      <th className="pb-2.5 pr-4 text-right">Students</th>
                      <th className="pb-2.5 pr-4 text-right">Placed</th>
                      <th className="pb-2.5 pr-4 text-right">Interviewing</th>
                      <th className="pb-2.5 pr-4 text-right">Searching</th>
                      <th className="pb-2.5 pr-4 text-right">Avg Problems</th>
                      <th className="pb-2.5 text-right">Placement Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {data.batches.map((b) => (
                      <tr key={b.batch}>
                        <td className="py-2.5 pr-4 font-medium text-foreground">{b.batch}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{b.students}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">{b.placed}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-amber-700 dark:text-amber-400">{b.interviewing}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{b.searching}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{b.avgProblems}</td>
                        <td className="py-2.5 text-right tabular-nums font-semibold text-foreground">{b.placementRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* ── ANALYTICS (lazy-mounted) ─────────────────────────────── */}
        <TabsContent value="analytics" className="space-y-6">
          {data?.companyHiring && data.companyHiring.length > 0 && (
            <SectionCard
              title="Company-wise hiring"
              description="Count of placed students grouped by recorded company name."
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.companyHiring} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="company" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="hired" name="Hired" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          )}
          <BatchAnalytics college={college} />
        </TabsContent>

        {/* ── NEEDS ATTENTION ──────────────────────────────────────── */}
        <TabsContent value="support" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <MetricCard
              label="Incomplete profiles"
              value={overview?.incompleteProfiles ?? 0}
              subtitle="Missing platforms, skills, LinkedIn, or branch"
              icon={Users}
              accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/10"
              loading={loading}
            />
            <MetricCard
              label="Low coding activity"
              value={overview?.lowActivityStudents ?? 0}
              subtitle="No linked platforms or fewer than 50 solved"
              icon={AlertCircle}
              accentClassName="text-rose-700 dark:text-rose-400 bg-rose-500/10"
              loading={loading}
            />
          </div>

          <SectionCard
            title="Students requiring placement support"
            description="Unplaced students with incomplete profiles or low synced coding activity."
            loading={loading}
            action={
              <Button asChild size="sm" variant="outline">
                <Link href="/college/students">Manage students</Link>
              </Button>
            }
          >
            {!data || data.needsSupport.length === 0 ? (
              <EmptyState
                icon={CheckCircle2}
                title="No students flagged right now"
                description="All registered students have completed profiles and active platform links, or no student records exist yet."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Student</th>
                      <th className="pb-2.5 pr-4">Branch</th>
                      <th className="pb-2.5 pr-4 text-right">Problems</th>
                      <th className="pb-2.5 pr-4">Attention Needed</th>
                      <th className="pb-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {data.needsSupport.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-foreground">{s.name}</p>
                          <p className="text-xs text-muted-foreground">{s.rollNumber}</p>
                        </td>
                        <td className="py-3 pr-4 text-muted-foreground">{s.branch}</td>
                        <td className="py-3 pr-4 text-right tabular-nums text-foreground">{s.totalProblems}</td>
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
        </TabsContent>

        {/* ── DRIVES & ANNOUNCEMENTS ───────────────────────────────── */}
        <TabsContent value="drives" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SectionCard
              title="Active campus drives"
              description="Current active drives linked to your college code."
              loading={loading}
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/college/drives">Open drives</Link>
                </Button>
              }
            >
              {!data || data.activeDrives.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title="No active drives"
                  description="Create or invite companies to launch a campus recruitment drive."
                />
              ) : (
                <ul className="space-y-2.5">
                  {data.activeDrives.map((drive) => (
                    <li
                      key={drive._id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-background/60 p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">{drive.title}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {drive.companyName} · {drive.type}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {drive.applications} applicants
                          {formatDate(drive.deadline) ? ` · Due ${formatDate(drive.deadline)}` : ""}
                        </p>
                      </div>
                      <StatusBadge status={drive.status} />
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              title="Placement announcements"
              description="Recent updates published to students."
              loading={loading}
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/college/announcements">Post update</Link>
                </Button>
              }
            >
              {!data || data.announcements.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title="No announcements yet"
                  description="Share drive deadlines, prep workshops, or shortlists with your students."
                />
              ) : (
                <ul className="space-y-2.5">
                  {data.announcements.map((a) => (
                    <li
                      key={a._id}
                      className="rounded-lg border border-border/70 bg-background/60 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">{a.title}</p>
                        <span className="text-xs text-muted-foreground shrink-0">
                          {formatDate(a.createdAt) ?? ""}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{a.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
