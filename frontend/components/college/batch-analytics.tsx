"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Treemap,
  Cell,
} from "recharts"
import {
  RefreshCw,
  AlertCircle,
  RotateCcw,
  Users,
  GitBranch,
  Layers,
  Activity,
  IndianRupee,
  ArrowRight,
  Info,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { formatPackageLpa } from "@/shared/college-utils"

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
    interviewingStudents: number
    placedStudents: number
    placementRate: number | null
    totalProblems: number
    avgProblems: number | null
    totalContributions: number
    avgContributions: number | null
    totalRepos: number
    avgRepos: number | null
    totalContests: number
    avgPackageLpa: number | null
    highestPackageLpa: number | null
    packageSampleSize: number
  }
  pipelineFunnel: Array<{ stage: string; count: number }>
  departmentStats: Array<{
    department: string
    students: number
    linked: number
    platformCoveragePct: number
    eligible: number
    placed: number
    interviewing: number
    placementRate: number | null
    avgProblems: number | null
    avgContributions: number | null
    avgRepos: number | null
    contests: number
    easy: number
    medium: number
    hard: number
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
  scatterPoints: Array<{
    name: string
    department: string
    problems: number
    contributions: number
    repos: number
    platforms: number
    status: string
  }>
  difficultyDistribution: { easy: number; medium: number; hard: number }
  platformAdoption: Array<{ platform: string; students: number; adoptionPct: number }>
  skillDistribution: Array<{ skill: string; count: number }>
  profileCompletionBands: Array<{ band: string; count: number }>
  packageStats: {
    min: number
    median: number | null
    max: number
    avg: number
    sampleSize: number
  } | null
  lastUpdated: string
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--foreground)",
}

function ScatterTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const pt = payload[0]?.payload
  if (!pt) return null
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-xl text-xs space-y-1">
      <p className="font-semibold text-foreground">{pt.name}</p>
      <p className="text-muted-foreground">{pt.department} · <span className="capitalize">{pt.status}</span></p>
      <div className="pt-1 border-t border-border/60 space-y-0.5 tabular-nums">
        <p className="text-muted-foreground">Problems: <strong className="text-foreground">{pt.problems}</strong></p>
        <p className="text-muted-foreground">Contributions: <strong className="text-foreground">{pt.contributions}</strong></p>
        <p className="text-muted-foreground">Repositories: <strong className="text-foreground">{pt.repos}</strong></p>
        <p className="text-muted-foreground">Platforms: <strong className="text-foreground">{pt.platforms}</strong></p>
      </div>
    </div>
  )
}

function GenericTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-xl text-xs space-y-1">
      {label !== undefined && label !== "" && (
        <p className="font-semibold text-foreground border-b border-border/60 pb-1">Batch {label}</p>
      )}
      {payload.map((entry: any, i: number) => (
        <p key={i} className="text-muted-foreground tabular-nums flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill || "#8B5CF6" }} />
            {entry.name || entry.payload?.name}
          </span>
          <strong className="text-foreground">{entry.value}{entry.name === "Placement %" ? "%" : ""}</strong>
        </p>
      ))}
    </div>
  )
}

const STATUS_DOT_COLOR: Record<string, string> = {
  placed: "#10B981",
  interviewing: "#F59E0B",
  searching: "#8B5CF6",
}

const TREEMAP_PALETTE = [
  "#7C3AED",
  "#8B5CF6",
  "#059669",
  "#D97706",
  "#E11D48",
  "#6D28D9",
  "#10B981",
  "#F59E0B",
]

function heatCellClass(pct: number): string {
  if (pct >= 80) return "bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border-emerald-500/30"
  if (pct >= 55) return "bg-violet-500/20 text-violet-800 dark:text-violet-200 border-violet-500/30"
  if (pct >= 30) return "bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/30"
  if (pct > 0) return "bg-rose-500/15 text-rose-800 dark:text-rose-200 border-rose-500/25"
  return "bg-muted/40 text-muted-foreground border-border/60"
}

function TreemapNode(props: any) {
  const { x, y, width, height, index, name, size } = props
  if (!width || !height || width < 38 || height < 28) return null
  const fill = TREEMAP_PALETTE[index % TREEMAP_PALETTE.length]
  return (
    <g>
      <rect
        x={x + 2}
        y={y + 2}
        width={Math.max(0, width - 4)}
        height={Math.max(0, height - 4)}
        rx={8}
        fill={fill}
        fillOpacity={0.85}
        stroke="var(--card)"
        strokeWidth={2}
      />
      <text
        x={x + width / 2}
        y={y + height / 2 - (height >= 44 ? 4 : 0)}
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#ffffff"
        fontSize={12}
        fontWeight={600}
      >
        {String(name || "").slice(0, Math.max(4, Math.floor(width / 9)))}
      </text>
      {height >= 44 && (
        <text
          x={x + width / 2}
          y={y + height / 2 + 12}
          textAnchor="middle"
          dominantBaseline="middle"
          fill="rgba(255,255,255,0.85)"
          fontSize={11}
        >
          {size} student{size === 1 ? "" : "s"}
        </text>
      )}
    </g>
  )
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
  const s = data?.summary
  const funnel = data?.pipelineFunnel ?? []
  const maxFunnel = Math.max(1, ...funnel.map((f) => f.count))

  const totalDiff =
    (data?.difficultyDistribution.easy ?? 0) +
    (data?.difficultyDistribution.medium ?? 0) +
    (data?.difficultyDistribution.hard ?? 0)

  const maxDeptProb = Math.max(1, ...(data?.departmentStats ?? []).map((d) => d.avgProblems ?? 0))
  const maxDeptContribs = Math.max(1, ...(data?.departmentStats ?? []).map((d) => d.avgContributions ?? 0))
  const treemapData = (data?.skillDistribution ?? []).map((sk) => ({ name: sk.skill, size: sk.count }))

  const pkg = data?.packageStats
  const pkgSpan = pkg && pkg.max > pkg.min ? pkg.max - pkg.min : 1

  return (
    <div className="space-y-6 pb-12">
      {/* Filter & Controls Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Branch</span>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="h-8 w-[160px] text-xs" aria-label="Filter by branch">
                <SelectValue placeholder="All Branches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                {(data?.filters.availableDepartments ?? []).map((d) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Batch</span>
            <Select value={batch} onValueChange={setBatch}>
              <SelectTrigger className="h-8 w-[135px] text-xs" aria-label="Filter by batch">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {(data?.filters.availableBatches ?? []).map((b) => (
                  <SelectItem key={b} value={b}>Batch {b}</SelectItem>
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
              : college?.collegeName || "Institutional Intelligence"}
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
          <Button size="sm" variant="outline" onClick={() => void fetchAnalytics()}>Retry</Button>
        </div>
      )}

      {/* 1. Unified Executive Summary Ribbon (replaces generic repeated KPI boxes) */}
      <section className="rounded-2xl border border-border bg-card overflow-hidden">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-border/70">
          {[
            {
              label: "Registered",
              value: loading ? "…" : (s?.totalStudents ?? 0).toLocaleString("en-US"),
              sub: `${s?.activeStudents ?? 0} linked coding profiles`,
              icon: Users,
            },
            {
              label: "Placement Rate",
              value: loading ? "…" : s?.placementRate != null ? `${s.placementRate}%` : "N/A",
              sub: `${s?.placedStudents ?? 0} placed / ${s?.eligibleStudents ?? 0} eligible`,
              icon: Activity,
            },
            {
              label: "Avg Problems",
              value: loading ? "…" : s?.avgProblems != null ? s.avgProblems.toLocaleString("en-US") : "N/A",
              sub: `${(s?.totalProblems ?? 0).toLocaleString("en-US")} total across linked`,
              icon: Layers,
            },
            {
              label: "GitHub Contributions",
              value: loading ? "…" : (s?.totalContributions ?? 0).toLocaleString("en-US"),
              sub: s?.avgContributions != null ? `Avg ${s.avgContributions} / student` : "No synced data",
              icon: GitBranch,
            },
            {
              label: "GitHub Repositories",
              value: loading ? "…" : (s?.totalRepos ?? 0).toLocaleString("en-US"),
              sub: s?.avgRepos != null ? `Avg ${s.avgRepos} / student` : "No synced data",
              icon: GitBranch,
            },
            {
              label: "Package (Median)",
              value: loading ? "…" : pkg?.median != null ? formatPackageLpa(pkg.median) : "N/A",
              sub: pkg ? `Max ${formatPackageLpa(pkg.max)} · n=${pkg.sampleSize}` : "Not recorded yet",
              icon: IndianRupee,
            },
          ].map((item) => (
            <div key={item.label} className="p-4 space-y-1">
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <item.icon className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                {item.label}
              </p>
              <p className="text-2xl font-bold tabular-nums text-foreground">{item.value}</p>
              <p className="text-xs text-muted-foreground truncate">{item.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Empty State when no students match */}
      {!loading && (s?.totalStudents ?? 0) === 0 ? (
        <section className="rounded-2xl border border-dashed border-border bg-card py-16 px-6 text-center space-y-3">
          <Users className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
          <h2 className="text-base font-semibold text-foreground">No student records match this filter</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Analytics populate automatically from real students registered under your college code and their synchronized platform profiles.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            {hasFilters && (
              <Button variant="outline" size="sm" onClick={() => { setDepartment("all"); setBatch("all") }}>
                Reset Filters
              </Button>
            )}
            <Button asChild size="sm" className="bg-violet-600 hover:bg-violet-700 text-[#ffffff] border-0">
              <Link href="/college/students">
                Open Student Directory <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <>
          {/* 2. Institutional Conversion Funnel (tapered horizontal stages) + Salary Range Plot */}
          <div className="grid gap-5 lg:grid-cols-12">
            <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Institutional Conversion Funnel</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Stage-by-stage progression from registered cohort to final placement.
                </p>
              </div>
              <div className="space-y-2.5">
                {funnel.map((step, i) => {
                  const pctOfTop = Math.round((step.count / maxFunnel) * 100)
                  const prev = i > 0 ? funnel[i - 1].count : step.count
                  const stepConv = i > 0 && prev > 0 ? Math.round((step.count / prev) * 100) : null
                  const barColors = [
                    "bg-violet-600",
                    "bg-violet-500",
                    "bg-purple-500",
                    "bg-amber-500",
                    "bg-emerald-500",
                  ]
                  return (
                    <div key={step.stage} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-foreground">{step.stage}</span>
                        <span className="tabular-nums text-muted-foreground">
                          <strong className="text-foreground">{step.count}</strong> ({pctOfTop}% of top
                          {stepConv !== null ? ` · ${stepConv}% from prev` : ""})
                        </span>
                      </div>
                      <div className="h-7 w-full rounded-lg bg-muted/40 overflow-hidden flex items-center">
                        <div
                          className={`h-full rounded-lg transition-all duration-500 ${barColors[i] ?? "bg-violet-600"}`}
                          style={{ width: `${step.count > 0 ? Math.max(4, pctOfTop) : 0}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Compensation Range Band</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Min, median, average, and highest recorded offers across placed students.
                </p>
              </div>
              {!pkg ? (
                <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center space-y-1.5">
                  <IndianRupee className="h-7 w-7 text-muted-foreground/45" aria-hidden="true" />
                  <p className="text-xs font-medium text-foreground">No compensation recorded yet</p>
                  <p className="text-xs text-muted-foreground">
                    Record placed students&apos; packages to unlock percentile range analysis.
                  </p>
                </div>
              ) : (
                <div className="space-y-6 my-auto">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-semibold tabular-nums text-muted-foreground">
                      <span>Min: {formatPackageLpa(pkg.min)}</span>
                      <span>Max: {formatPackageLpa(pkg.max)}</span>
                    </div>
                    <div className="relative h-4 rounded-full bg-muted/60">
                      <div className="absolute inset-y-0 left-0 right-0 rounded-full bg-gradient-to-r from-violet-500/40 via-violet-500 to-emerald-500" />
                      {pkg.median != null && (
                        <div
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-6 w-1.5 rounded-full bg-foreground ring-2 ring-background"
                          style={{ left: `${((pkg.median - pkg.min) / pkgSpan) * 100}%` }}
                          title={`Median: ${formatPackageLpa(pkg.median)}`}
                        />
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className="text-xs text-muted-foreground">Median</p>
                      <p className="text-lg font-bold tabular-nums text-foreground">{pkg.median != null ? formatPackageLpa(pkg.median) : "N/A"}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className="text-xs text-muted-foreground">Average</p>
                      <p className="text-lg font-bold tabular-nums text-foreground">{formatPackageLpa(pkg.avg)}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className="text-xs text-muted-foreground">Sample Size</p>
                      <p className="text-lg font-bold tabular-nums text-foreground">{pkg.sampleSize}</p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* 3. Branch × Metric Intensity Heatmap Matrix */}
          <section className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="px-5 py-4 border-b border-border/70">
              <h2 className="text-base font-semibold text-foreground">Branch Performance Heatmap</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Color-intensity matrix comparing coverage, placement rate, coding depth, and GitHub output across branches.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/30 border-b border-border text-left">
                    <th className="px-4 py-3 font-semibold text-muted-foreground">Branch</th>
                    <th className="px-3 py-3 font-semibold text-muted-foreground text-center">Students</th>
                    <th className="px-3 py-3 font-semibold text-muted-foreground text-center">Profile Coverage</th>
                    <th className="px-3 py-3 font-semibold text-muted-foreground text-center">Placement Rate</th>
                    <th className="px-3 py-3 font-semibold text-muted-foreground text-center">Avg Problems</th>
                    <th className="px-3 py-3 font-semibold text-muted-foreground text-center">Avg Contribs</th>
                    <th className="px-3 py-3 font-semibold text-muted-foreground text-center">Avg Repos</th>
                    <th className="px-4 py-3 font-semibold text-muted-foreground">Top Languages</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {(data?.departmentStats ?? []).map((d) => {
                    const probPct = d.avgProblems !== null ? Math.round((d.avgProblems / maxDeptProb) * 100) : 0
                    const contribPct = d.avgContributions !== null ? Math.round((d.avgContributions / maxDeptContribs) * 100) : 0
                    return (
                      <tr key={d.department} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-semibold text-foreground whitespace-nowrap">{d.department}</td>
                        <td className="px-3 py-3 text-center tabular-nums font-medium text-foreground">{d.students}</td>
                        <td className="px-2 py-2 text-center">
                          <span className={`inline-block min-w-[60px] rounded-md border px-2 py-1 tabular-nums font-semibold ${heatCellClass(d.platformCoveragePct)}`}>
                            {d.platformCoveragePct}%
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span className={`inline-block min-w-[60px] rounded-md border px-2 py-1 tabular-nums font-semibold ${heatCellClass(d.placementRate ?? 0)}`}>
                            {d.placementRate !== null ? `${d.placementRate}%` : "N/A"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span className={`inline-block min-w-[60px] rounded-md border px-2 py-1 tabular-nums font-semibold ${heatCellClass(probPct)}`}>
                            {d.avgProblems !== null ? d.avgProblems : "N/A"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <span className={`inline-block min-w-[60px] rounded-md border px-2 py-1 tabular-nums font-semibold ${heatCellClass(contribPct)}`}>
                            {d.avgContributions !== null ? d.avgContributions : "N/A"}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center tabular-nums font-semibold text-foreground">
                          {d.avgRepos !== null ? d.avgRepos : "N/A"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {d.topLanguages.length > 0 ? d.topLanguages.join(", ") : "—"}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Coding Readiness Scatter Matrix + Batch Composed Area/Line */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Student Readiness Scatter</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Problems solved (X) vs. GitHub contributions (Y); bubble size shows connected platforms.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Placed</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Interviewing</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-violet-500" />Searching</span>
                </div>
              </div>
              {(data?.scatterPoints ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-14">No student data available for scatter view.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" strokeOpacity={0.5} />
                      <XAxis type="number" dataKey="problems" name="Problems" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis type="number" dataKey="contributions" name="Contributions" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
                      <ZAxis type="number" dataKey="platforms" range={[60, 260]} name="Platforms" />
                      <Tooltip
                        cursor={{ strokeDasharray: "3 3", stroke: "var(--muted-foreground)" }}
                        content={<ScatterTooltip />}
                      />
                      <Scatter data={data?.scatterPoints ?? []}>
                        {(data?.scatterPoints ?? []).map((pt, i) => (
                          <Cell key={i} fill={STATUS_DOT_COLOR[pt.status] ?? "#8B5CF6"} fillOpacity={0.85} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">Batch Trajectory (Area + Rate Curve)</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Cohort size (shaded area) paired with placement rate percentage line across graduation years.
                </p>
              </div>
              {(data?.batchComparison ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-14">No batch history available yet.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data?.batchComparison ?? []} margin={{ top: 10, right: 16, bottom: 10, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
                      <XAxis dataKey="batch" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                      <YAxis yAxisId="left" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} width={36} />
                      <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
                      <Tooltip content={<GenericTooltip />} />
                      <Area yAxisId="left" type="monotone" dataKey="students" name="Students" fill="#8B5CF6" fillOpacity={0.2} stroke="#8B5CF6" strokeWidth={2} />
                      <Line yAxisId="right" type="monotone" dataKey="placementRate" name="Placement %" stroke="#10B981" strokeWidth={2.5} dot={{ r: 4 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          {/* 5. Skill Concentration Treemap + 100% Stacked Difficulty Balance Strips */}
          <div className="grid gap-5 lg:grid-cols-12">
            <section className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">Skill Concentration Treemap</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Tile area is proportional to the number of students listing each skill.
                </p>
              </div>
              {treemapData.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-14">No student skills added yet.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <Treemap
                      data={treemapData}
                      dataKey="size"
                      aspectRatio={4 / 3}
                      stroke="var(--card)"
                      content={<TreemapNode />}
                    >
                      <Tooltip content={<GenericTooltip />} />
                    </Treemap>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Difficulty Balance Strips</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Proportion of Easy, Medium, and Hard problems solved overall and by branch.
                </p>
              </div>
              {totalDiff === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-12">No problem difficulty breakdown synced yet.</p>
              ) : (
                <div className="space-y-4">
                  {[
                    {
                      label: "College Overall",
                      easy: data!.difficultyDistribution.easy,
                      medium: data!.difficultyDistribution.medium,
                      hard: data!.difficultyDistribution.hard,
                    },
                    ...(data?.departmentStats ?? []).filter((d) => d.easy + d.medium + d.hard > 0).map((d) => ({
                      label: d.department,
                      easy: d.easy,
                      medium: d.medium,
                      hard: d.hard,
                    })),
                  ].slice(0, 6).map((row) => {
                    const tot = row.easy + row.medium + row.hard
                    const ep = Math.round((row.easy / tot) * 100)
                    const mp = Math.round((row.medium / tot) * 100)
                    const hp = Math.max(0, 100 - ep - mp)
                    return (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">{row.label}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {row.easy}E · {row.medium}M · {row.hard}H
                          </span>
                        </div>
                        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-muted">
                          {ep > 0 && <div className="bg-emerald-500 h-full" style={{ width: `${ep}%` }} title={`Easy ${ep}%`} />}
                          {mp > 0 && <div className="bg-amber-500 h-full" style={{ width: `${mp}%` }} title={`Medium ${mp}%`} />}
                          {hp > 0 && <div className="bg-rose-500 h-full" style={{ width: `${hp}%` }} title={`Hard ${hp}%`} />}
                        </div>
                      </div>
                    )
                  })}
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-1">
                    <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Easy</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Medium</span>
                    <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />Hard</span>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* 6. Platform Adoption Lollipop Tracks + Methodology Note */}
          <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">Platform Adoption Tracks</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Percentage of students in this cohort with each verified coding platform connected.
                </p>
              </div>
              <span className="text-xs text-muted-foreground">Target: 100%</span>
            </div>
            {(data?.platformAdoption ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">No platforms connected by students yet.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {(data?.platformAdoption ?? []).map((p) => (
                  <div key={p.platform} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">{p.platform}</span>
                      <span className="tabular-nums text-muted-foreground">
                        <strong className="text-foreground">{p.adoptionPct}%</strong> ({p.students}/{s?.totalStudents ?? 0})
                      </span>
                    </div>
                    <div className="relative h-2 rounded-full bg-muted/60 flex items-center">
                      <div className="h-full rounded-full bg-violet-500" style={{ width: `${p.adoptionPct}%` }} />
                      <span
                        className="absolute h-4 w-4 rounded-full bg-violet-600 border-2 border-card shadow-xs -translate-x-1/2"
                        style={{ left: `${p.adoptionPct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <p className="flex items-start gap-2 text-xs text-muted-foreground px-1">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              All analytics derive strictly from real registered student accounts and synced platform records under your college code.
              Incompatible platform contest rating scales are intentionally not averaged together.
            </span>
          </p>
        </>
      )}
    </div>
  )
}
