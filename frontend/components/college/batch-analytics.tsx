"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts"
import {
  Users,
  Target,
  TrendingUp,
  Award,
  RefreshCw,
  Building2,
  AlertCircle,
  RotateCcw,
  Info,
  IndianRupee,
} from "lucide-react"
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
import {
  INSTITUTIONAL_TOOLTIP_STYLE,
  formatPackageLpa,
} from "@/shared/college-utils"

interface CollegeAnalyticsPayload {
  college: { name: string; code: string }
  filters: {
    department: string
    batch: string
    availableDepartments: string[]
    availableBatches: string[]
  }
  summary: {
    totalStudents: number
    activeStudents: number
    eligibleStudents: number
    placedStudents: number
    placementRate: number | null
    totalProblems: number
    avgProblems: number | null
    totalContributions: number
    avgContributions: number | null
    totalContests: number
    averageRating: number | null
    ratedStudentsCount: number
    avgPackageLpa: number | null
    highestPackageLpa: number | null
    packageSampleSize: number
  }
  departmentStats: Array<{
    department: string
    students: number
    eligible: number
    placed: number
    placementRate: number
    avgProblems: number
    avgContributions: number
    avgRating: number | null
    topLanguages: string[]
  }>
  batchComparison: Array<{
    batch: string
    students: number
    eligible: number
    placed: number
    placementRate: number
    avgProblems: number
  }>
  activityLevels: Array<{ name: string; value: number }>
  difficultyDistribution: { easy: number; medium: number; hard: number }
  platformAdoption: Array<{ platform: string; students: number; adoptionPct: number }>
  skillDistribution: Array<{ skill: string; count: number }>
  profileCompletionBands: Array<{ band: string; count: number }>
  salaryDistribution: Array<{ range: string; count: number }>
  lastUpdated: string
}

const ACTIVITY_COLORS: Record<string, string> = {
  "Very High": "#059669",
  High: "#7C3AED",
  Medium: "#D97706",
  Low: "#64748B",
}

const DIFFICULTY_COLORS: Record<string, string> = {
  Easy: "#059669",
  Medium: "#D97706",
  Hard: "#E11D48",
}

export function BatchAnalytics({ college }: { college: any }) {
  const [data, setData] = useState<CollegeAnalyticsPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [department, setDepartment] = useState("all")
  const [batch, setBatch] = useState("all")

  const fetchAnalytics = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (department !== "all") params.set("department", department)
      if (batch !== "all") params.set("batch", batch)
      const res = await fetch(`/api/college/analytics?${params.toString()}`, { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
    } catch {
      setError("Unable to load institutional analytics right now. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [department, batch])

  useEffect(() => {
    void fetchAnalytics()
  }, [fetchAnalytics])

  const hasFilters = department !== "all" || batch !== "all"
  const summary = data?.summary
  const difficultyData = data
    ? [
        { name: "Easy", value: data.difficultyDistribution.easy, color: DIFFICULTY_COLORS.Easy },
        { name: "Medium", value: data.difficultyDistribution.medium, color: DIFFICULTY_COLORS.Medium },
        { name: "Hard", value: data.difficultyDistribution.hard, color: DIFFICULTY_COLORS.Hard },
      ].filter((d) => d.value > 0)
    : []
  const activityData = (data?.activityLevels ?? [])
    .filter((a) => a.value > 0)
    .map((a) => ({ ...a, color: ACTIVITY_COLORS[a.name] ?? "#64748B" }))

  return (
    <div className="space-y-6 pb-10">
      {/* Filter & context bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Department</span>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="h-8 w-[160px] text-xs" aria-label="Filter analytics by department">
                <SelectValue placeholder="All Departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {(data?.filters.availableDepartments ?? []).map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Batch</span>
            <Select value={batch} onValueChange={setBatch}>
              <SelectTrigger className="h-8 w-[135px] text-xs" aria-label="Filter analytics by batch">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {(data?.filters.availableBatches ?? []).map((b) => (
                  <SelectItem key={b} value={b}>
                    Batch {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                setDepartment("all")
                setBatch("all")
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {data?.lastUpdated
              ? `Updated ${new Date(data.lastUpdated).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`
              : college?.collegeName || "Institutional view"}
          </span>
          <Button variant="outline" size="sm" onClick={() => void fetchAnalytics()} disabled={loading} className="h-8 gap-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void fetchAnalytics()}>
            Retry
          </Button>
        </div>
      )}

      {/* Executive Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Students Included"
          value={(summary?.totalStudents ?? 0).toLocaleString("en-US")}
          subtitle={`${summary?.activeStudents ?? 0} linked coding profiles`}
          icon={Users}
          accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12"
          loading={loading}
        />
        <MetricCard
          label="Placement Rate"
          value={summary?.placementRate != null ? `${summary.placementRate}%` : "N/A"}
          subtitle={`${summary?.placedStudents ?? 0} placed of ${summary?.eligibleStudents ?? 0} eligible`}
          icon={TrendingUp}
          accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/12"
          loading={loading}
        />
        <MetricCard
          label="Avg. Problems Solved"
          value={summary?.avgProblems != null ? summary.avgProblems.toLocaleString("en-US") : "N/A"}
          subtitle={`${(summary?.totalProblems ?? 0).toLocaleString("en-US")} combined across linked profiles`}
          icon={Target}
          accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12"
          loading={loading}
        />
        <MetricCard
          label="Average Package"
          value={summary?.avgPackageLpa != null ? formatPackageLpa(summary.avgPackageLpa) : "Not recorded"}
          subtitle={
            summary?.avgPackageLpa != null
              ? `Highest: ${formatPackageLpa(summary.highestPackageLpa)} (${summary.packageSampleSize} placed with salary)`
              : (summary?.placedStudents ?? 0) > 0
                ? `${summary?.placedStudents} placed student${summary?.placedStudents === 1 ? "" : "s"} · salary not recorded`
                : "No placed students with recorded compensation"
          }
          icon={IndianRupee}
          accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12"
          loading={loading}
        />
      </div>

      {/* Row 1: Department Performance + Batch Comparison */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Department-wise Coding & Placement"
          description="Average problems solved per student grouped by normalized department."
          loading={loading}
        >
          {!data || data.departmentStats.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No department statistics yet"
              description="Register students with branch information to compare department performance."
            />
          ) : (
            <div className="relative h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.departmentStats} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis dataKey="department" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    wrapperStyle={{ zIndex: 30 }}
                    contentStyle={INSTITUTIONAL_TOOLTIP_STYLE}
                    itemStyle={{ color: "var(--foreground)", fontWeight: 500 }}
                    labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="avgProblems" name="Avg. Problems" fill="#7C3AED" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="placed" name="Students Placed" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Graduation Batch Comparison"
          description="Eligible vs placed students across recorded graduation cohorts."
          loading={loading}
        >
          {!data || data.batchComparison.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No batch data available"
              description="Cohort comparisons appear when student graduation years are recorded."
            />
          ) : (
            <div className="relative h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.batchComparison} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis dataKey="batch" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    wrapperStyle={{ zIndex: 30 }}
                    contentStyle={INSTITUTIONAL_TOOLTIP_STYLE}
                    itemStyle={{ color: "var(--foreground)", fontWeight: 500 }}
                    labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="eligible" name="Eligible" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="placed" name="Placed" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Row 2: Platform Adoption + Top Skills */}
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard
          title="Coding Platform Adoption"
          description="Number of students who have connected each coding platform."
          loading={loading}
        >
          {!data || data.platformAdoption.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No connected platforms yet"
              description="Encourage students to link their GitHub, LeetCode, CodeChef, or HackerRank profiles."
            />
          ) : (
            <div className="relative h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.platformAdoption} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis dataKey="platform" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    wrapperStyle={{ zIndex: 30 }}
                    contentStyle={INSTITUTIONAL_TOOLTIP_STYLE}
                    itemStyle={{ color: "var(--foreground)", fontWeight: 500 }}
                    labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
                    formatter={(val: any) => [`${val} student${val === 1 ? "" : "s"}`, "Connected"]}
                  />
                  <Bar dataKey="students" name="Students" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Self-Reported Technical Skills"
          description="Most commonly listed skills across student profiles (top 10)."
          loading={loading}
        >
          {!data || data.skillDistribution.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No skills listed yet"
              description="Skill distribution updates as students complete their profiles."
            />
          ) : (
            <div className="relative h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.skillDistribution} layout="vertical" margin={{ top: 4, right: 16, left: 20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="skill" width={92} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    wrapperStyle={{ zIndex: 30 }}
                    contentStyle={INSTITUTIONAL_TOOLTIP_STYLE}
                    itemStyle={{ color: "var(--foreground)", fontWeight: 500 }}
                    formatter={(val: any) => [`${val} student${val === 1 ? "" : "s"}`, "Listed skill"]}
                  />
                  <Bar dataKey="count" fill="#7C3AED" radius={[0, 4, 4, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Row 3: Engagement & Difficulty Donuts + Profile Completion */}
      <div className="grid gap-6 lg:grid-cols-3">
        <SectionCard
          title="Student Engagement Levels"
          description="Grouped by recorded coding problems and GitHub contributions."
          loading={loading}
        >
          {activityData.length === 0 ? (
            <EmptyState icon={Users} title="No engagement data" description="No student records found for this selection." />
          ) : (
            <div className="space-y-3">
              <div className="relative h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={activityData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={74} paddingAngle={2} strokeWidth={0}>
                      {activityData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip wrapperStyle={{ zIndex: 30 }} contentStyle={INSTITUTIONAL_TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {activityData.map((a) => (
                  <div key={a.name} className="flex items-center justify-between rounded-md border border-border/70 px-2.5 py-1.5">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: a.color }} aria-hidden="true" />
                      {a.name}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">{a.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Problem Difficulty Mix"
          description="Aggregated Easy, Medium, and Hard problems where available."
          loading={loading}
        >
          {difficultyData.length === 0 ? (
            <EmptyState
              icon={Target}
              title="Difficulty counts unavailable"
              description="Appears once students link platforms that expose difficulty splits (e.g., LeetCode)."
            />
          ) : (
            <div className="space-y-3">
              <div className="relative h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={difficultyData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={74} paddingAngle={2} strokeWidth={0}>
                      {difficultyData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip wrapperStyle={{ zIndex: 30 }} contentStyle={INSTITUTIONAL_TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 text-xs">
                {difficultyData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between rounded-md border border-border/70 px-2.5 py-1.5">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.color }} aria-hidden="true" />
                      {d.name}
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">{d.value.toLocaleString("en-US")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Profile Completion Bands"
          description="7-point checklist: department, roll no., batch, skills, LinkedIn, resume, coding profile."
          loading={loading}
        >
          {!data || data.summary.totalStudents === 0 ? (
            <EmptyState icon={Users} title="No profiles yet" description="No students registered for this selection." />
          ) : (
            <div className="relative h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.profileCompletionBands} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                  <XAxis dataKey="band" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip wrapperStyle={{ zIndex: 30 }} contentStyle={INSTITUTIONAL_TOOLTIP_STYLE} />
                  <Bar dataKey="count" name="Students" fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Row 4: Salary Package Distribution + Department Summary Table */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SectionCard
            title="Salary Package Distribution"
            description="Based solely on recorded compensation packages of placed students."
            loading={loading}
          >
            {!data || data.salaryDistribution.length === 0 ? (
              <EmptyState
                icon={IndianRupee}
                title="No compensation packages recorded"
                description="Once placed students include their annual package (in LPA), salary brackets will display here."
              />
            ) : (
              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.salaryDistribution} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
                    <XAxis dataKey="range" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip wrapperStyle={{ zIndex: 30 }} contentStyle={INSTITUTIONAL_TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Offers" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </div>

        <div className="lg:col-span-7">
          <SectionCard
            title="Department Summary Table"
            description="Consolidated institutional indicators for academic review meetings."
            loading={loading}
            action={
              <Link href="/college/reports" className="text-xs font-medium text-violet-700 dark:text-violet-400 hover:underline">
                Export report →
              </Link>
            }
          >
            {!data || data.departmentStats.length === 0 ? (
              <EmptyState icon={Building2} title="No records yet" description="Department summaries populate automatically as students register." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                      <th className="pb-2.5 pr-4">Department</th>
                      <th className="pb-2.5 pr-4 text-right">Students</th>
                      <th className="pb-2.5 pr-4 text-right">Placed</th>
                      <th className="pb-2.5 pr-4 text-right">Rate</th>
                      <th className="pb-2.5 pr-4 text-right">Avg. Solved</th>
                      <th className="pb-2.5 text-right">Avg. Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {data.departmentStats.map((d) => (
                      <tr key={d.department} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 pr-4 font-medium text-foreground">{d.department}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.students}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">{d.placed}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums font-semibold text-foreground">
                          {d.eligible > 0 ? `${d.placementRate}%` : "N/A"}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums text-muted-foreground">{d.avgProblems}</td>
                        <td className="py-2.5 text-right tabular-nums text-muted-foreground">
                          {d.avgRating != null ? d.avgRating : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Methodology note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/25 px-4 py-3 text-xs text-muted-foreground leading-relaxed">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-foreground/70" aria-hidden="true" />
        <p>
          <strong className="text-foreground">Methodology:</strong> Placement Rate divides confirmed placed students by eligible students (registered, open to placement). Department names are automatically normalized across pages (e.g., &ldquo;cse&rdquo; and &ldquo;Computer Science&rdquo; map to <strong>CSE</strong>). Problem counts across coding platforms may overlap when a student practices the same problem on multiple sites.
        </p>
      </div>
    </div>
  )
}
