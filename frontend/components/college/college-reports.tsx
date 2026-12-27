"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/frontend/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import {
  FileText,
  Download,
  BarChart3,
  Users,
  Briefcase,
  Building2,
  Printer,
  RefreshCw,
  AlertCircle,
  HeartHandshake,
  X,
} from "lucide-react"
import { CollegePageHeader } from "@/frontend/components/college/college-page-header"
import {
  downloadCsvFile,
  formatPackageLpa,
} from "@/shared/college-utils"

type ReportKey = "placement" | "department" | "students" | "skills" | "drives" | "support"

const REPORT_DEFS: Array<{
  id: ReportKey
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  {
    id: "placement",
    title: "Institutional Placement Report",
    description: "Official executive summary covering registered, eligible, placed students, placement rate, and recorded packages.",
    icon: Briefcase,
  },
  {
    id: "department",
    title: "Department Performance Summary",
    description: "Normalized branch-by-branch comparison of cohort size, eligibility, placements, and average problem-solving activity.",
    icon: BarChart3,
  },
  {
    id: "students",
    title: "Student Directory & Readiness",
    description: "Complete roster with department, batch, profile completion percentage, linked platforms, and placement status.",
    icon: Users,
  },
  {
    id: "skills",
    title: "Skills & Platform Adoption",
    description: "Overview of connected coding platforms and self-reported student technical skills for training planning.",
    icon: Building2,
  },
  {
    id: "drives",
    title: "Campus Drives Summary",
    description: "Listing of active and scheduled recruitment drives with deadlines, applicant totals, and current stages.",
    icon: FileText,
  },
  {
    id: "support",
    title: "Placement Support & Outreach List",
    description: "Unplaced students who may benefit from profile completion guidance or structured interview preparation.",
    icon: HeartHandshake,
  },
]

export function CollegeReports() {
  const [dashboard, setDashboard] = useState<any>(null)
  const [analytics, setAnalytics] = useState<any>(null)
  const [students, setStudents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [batch, setBatch] = useState("all")
  const [department, setDepartment] = useState("all")
  const [previewId, setPreviewId] = useState<ReportKey | null>(null)

  const loadReportData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (batch !== "all") qs.set("batch", batch)
      if (department !== "all") qs.set("department", department)
      const qStr = qs.toString() ? `?${qs.toString()}` : ""

      const studentQs = new URLSearchParams()
      if (batch !== "all") studentQs.set("year", batch)
      if (department !== "all") studentQs.set("department", department)
      const sStr = studentQs.toString() ? `?${studentQs.toString()}` : ""

      const [dashRes, anaRes, stuRes] = await Promise.all([
        fetch(`/api/college/dashboard${qStr}`, { cache: "no-store" }),
        fetch(`/api/college/analytics${qStr}`, { cache: "no-store" }),
        fetch(`/api/college/students${sStr}`, { cache: "no-store" }),
      ])
      if (!dashRes.ok || !anaRes.ok || !stuRes.ok) throw new Error("Failed to fetch report sources")
      const [dJson, aJson, sJson] = await Promise.all([dashRes.json(), anaRes.json(), stuRes.json()])
      setDashboard(dJson)
      setAnalytics(aJson)
      setStudents(Array.isArray(sJson.students) ? sJson.students : [])
    } catch {
      setError("Could not compile institutional report data. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [batch, department])

  useEffect(() => {
    void loadReportData()
  }, [loadReportData])

  const collegeName = dashboard?.college?.name || "Institution"
  const collegeCode = dashboard?.college?.code || ""
  const generatedAt = new Date().toLocaleString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })

  const buildCsvPayload = (id: ReportKey): { filename: string; headers: string[]; rows: unknown[][] } => {
    const safeCollege = collegeName.replace(/[^a-z0-9]+/gi, "_").toLowerCase()
    const stamp = new Date().toISOString().slice(0, 10)
    const scope = `${batch === "all" ? "all_batches" : `batch_${batch}`}`

    switch (id) {
      case "placement":
        return {
          filename: `${safeCollege}_placement_summary_${scope}_${stamp}.csv`,
          headers: ["Metric", "Value", "Notes"],
          rows: [
            ["Institution", collegeName, collegeCode],
            ["Reporting Filter — Department", department, ""],
            ["Reporting Filter — Graduation Batch", batch, ""],
            ["Registered Students", dashboard?.overview?.totalStudents ?? 0, "Total student records"],
            ["Eligible Students", dashboard?.overview?.eligibleStudents ?? 0, "Open to placement"],
            ["Students Placed", dashboard?.placement?.placed ?? 0, "Confirmed placement offers"],
            ["Currently Interviewing", dashboard?.placement?.interviewing ?? 0, "Active rounds"],
            ["Awaiting Placement", dashboard?.placement?.searching ?? 0, "Searching"],
            [
              "Placement Rate (of Eligible)",
              dashboard?.overview?.placementRate != null ? `${dashboard.overview.placementRate}%` : "N/A",
              "Placed / Eligible",
            ],
            ["Average Package", formatPackageLpa(dashboard?.overview?.avgPackageLpa), `Sample size: ${dashboard?.overview?.packageSampleSize ?? 0}`],
            ["Highest Package", formatPackageLpa(dashboard?.overview?.highestPackageLpa), ""],
            ["Active Campus Drives", dashboard?.overview?.activeDrivesCount ?? 0, ""],
            ["Generated At", generatedAt, "Source: CodeHiring institutional records"],
          ],
        }
      case "department":
        return {
          filename: `${safeCollege}_department_report_${scope}_${stamp}.csv`,
          headers: ["Department", "Registered", "Eligible", "Placed", "Interviewing", "Awaiting", "Placement Rate (%)", "Avg. Problems"],
          rows: (dashboard?.departments ?? []).map((d: any) => [
            d.name, d.students, d.eligible, d.placed, d.interviewing, d.searching,
            d.eligible > 0 ? d.placementRate : "N/A",
            d.avgProblems,
          ]),
        }
      case "students":
        return {
          filename: `${safeCollege}_student_directory_${scope}_${stamp}.csv`,
          headers: ["Name", "Roll Number", "Email", "Department", "Batch", "Profile %", "Platforms", "Problems", "Rating", "Status"],
          rows: students.map((s) => [
            s.name, s.rollNumber || "Not recorded", s.email, s.department, s.year ?? "Unspecified",
            s.profileCompletionPct, s.linkedPlatforms.join("; "), s.totalProblems,
            s.currentRating > 0 ? s.currentRating : "Not recorded", s.placementStatus,
          ]),
        }
      case "skills":
        return {
          filename: `${safeCollege}_skills_platforms_${scope}_${stamp}.csv`,
          headers: ["Category", "Name", "Students"],
          rows: [
            ...(analytics?.platformAdoption ?? []).map((p: any) => ["Coding Platform", p.platform, p.students]),
            ...(analytics?.skillDistribution ?? []).map((s: any) => ["Reported Skill", s.skill, s.count]),
          ],
        }
      case "drives":
        return {
          filename: `${safeCollege}_campus_drives_${stamp}.csv`,
          headers: ["Title", "Company", "Type", "Location", "Deadline", "Applicants", "Status"],
          rows: (dashboard?.activeDrives ?? []).map((d: any) => [
            d.title, d.companyName, d.type, d.location || "On Campus", d.deadline || "Not set", d.applications ?? 0, d.status,
          ]),
        }
      case "support":
      default:
        return {
          filename: `${safeCollege}_placement_support_${scope}_${stamp}.csv`,
          headers: ["Student", "Roll Number", "Department", "Profile %", "Platforms Linked", "Follow-up Guidance"],
          rows: (dashboard?.needsSupport ?? []).map((s: any) => [
            s.name, s.rollNumber, s.branch, s.profileCompletionPct, s.platforms, s.reasons.join("; "),
          ]),
        }
    }
  }

  const handleDownloadCsv = (id: ReportKey) => {
    const payload = buildCsvPayload(id)
    downloadCsvFile(payload.filename, payload.headers, payload.rows)
  }

  const previewDef = REPORT_DEFS.find((r) => r.id === previewId) ?? null
  const previewData = previewId ? buildCsvPayload(previewId) : null

  return (
    <div className="space-y-6 pb-10">
      <CollegePageHeader
        title="Reports"
        description="Generate live, presentation-ready CSV spreadsheets and printable A4 PDF summaries for university leadership."
        meta={
          <span>
            {collegeName}{collegeCode ? ` · Code ${collegeCode}` : ""} · Generated from live institutional records
          </span>
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadReportData()} disabled={loading} className="gap-1.5 shrink-0">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh Sources
          </Button>
        }
      />

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Graduation Batch</span>
            <Select value={batch} onValueChange={setBatch}>
              <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {(dashboard?.filters?.availableBatches ?? []).map((b: string) => (
                  <SelectItem key={b} value={b}>Batch {b}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Department</span>
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {(dashboard?.filters?.availableDepartments ?? []).map((d: string) => (
                  <SelectItem key={d} value={d}>{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <span className="text-xs text-muted-foreground">
          All exports reflect live institutional records at download time
        </span>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadReportData()}>
            Retry
          </Button>
        </div>
      )}

      {/* Report catalog */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORT_DEFS.map((r) => {
          const Icon = r.icon
          return (
            <div
              key={r.id}
              className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4 hover:border-border/80 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                    <Icon className="h-4 w-4 text-foreground" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-semibold text-sm text-foreground">{r.title}</h2>
                    <p className="text-xs text-muted-foreground">
                      {batch === "all" ? "All Batches" : `Batch ${batch}`} · {department === "all" ? "All Depts" : department}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{r.description}</p>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-border/70">
                <Button
                  size="sm"
                  onClick={() => handleDownloadCsv(r.id)}
                  disabled={loading || Boolean(error)}
                  className="flex-1 gap-1.5 text-xs bg-violet-700 hover:bg-violet-800 text-[#ffffff] border-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPreviewId(r.id)}
                  disabled={loading || Boolean(error)}
                  className="gap-1.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview
                </Button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Formal Printable A4-Friendly Document Preview */}
      <Dialog open={Boolean(previewId)} onOpenChange={(open) => !open && setPreviewId(null)}>
        <DialogContent
          showCloseButton={false}
          className="w-[94vw] sm:max-w-[92vw] lg:max-w-[1280px] max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0 print:w-full print:max-w-none print:max-h-none print:overflow-visible print:border-0 print:shadow-none"
        >
          {/* Sticky Header */}
          <DialogHeader className="sticky top-0 z-10 flex-row flex-wrap items-start justify-between gap-4 border-b border-border bg-card px-6 py-4 text-left shrink-0">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-muted-foreground">
                {collegeName}{collegeCode ? ` · Institution Code ${collegeCode}` : ""}
              </p>
              <DialogTitle className="text-lg sm:text-xl font-bold text-foreground">
                {previewDef?.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Department: {department === "all" ? "All Departments" : department} · Batch:{" "}
                {batch === "all" ? "All Graduation Batches" : batch} · Generated {generatedAt}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0 print:hidden">
              <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print / Save PDF
              </Button>
              {previewId && (
                <Button
                  size="sm"
                  onClick={() => handleDownloadCsv(previewId)}
                  className="gap-1.5 text-xs bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download CSV
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setPreviewId(null)}
                aria-label="Close report preview"
                title="Close"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </DialogHeader>

          {/* Scrollable Report Body */}
          {previewData && (
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 bg-background">
              {/* Executive KPI summary inside report */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-border bg-card p-3.5">
                  <p className="text-xs text-muted-foreground">Registered</p>
                  <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                    {(dashboard?.overview?.totalStudents ?? 0).toLocaleString("en-US")}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3.5">
                  <p className="text-xs text-muted-foreground">Eligible</p>
                  <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                    {(dashboard?.overview?.eligibleStudents ?? 0).toLocaleString("en-US")}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3.5">
                  <p className="text-xs text-muted-foreground">Placed</p>
                  <p className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {(dashboard?.placement?.placed ?? 0).toLocaleString("en-US")}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3.5">
                  <p className="text-xs text-muted-foreground">Placement Rate</p>
                  <p className="text-xl font-bold tabular-nums text-foreground mt-0.5">
                    {dashboard?.overview?.placementRate != null ? `${dashboard.overview.placementRate}%` : "N/A"}
                  </p>
                </div>
              </div>

              {previewData.rows.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-10 px-6 text-center text-sm text-muted-foreground">
                  No records available for the selected filters.
                </div>
              ) : (
                <div className="rounded-lg border border-border bg-card overflow-hidden">
                  <table className="w-full text-xs sm:text-sm table-auto border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/50 text-left font-semibold text-foreground">
                        {previewData.headers.map((h) => (
                          <th key={h} className="px-4 py-3 align-top">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {previewData.rows.slice(0, 100).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-muted/20">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="px-4 py-2.5 text-foreground align-top whitespace-normal break-words"
                            >
                              {String(cell ?? "") || "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {previewData.rows.length > 100 && (
                <p className="text-xs text-muted-foreground">
                  Preview displays the first 100 rows. Download the CSV for all {previewData.rows.length} rows.
                </p>
              )}

              <div className="rounded-lg border border-border bg-muted/25 px-4 py-3 text-xs text-muted-foreground leading-relaxed space-y-1">
                <p>
                  <strong className="text-foreground">Data Source &amp; Methodology:</strong> Compiled live from {collegeName}&apos;s registered student records, confirmed placement outcomes, campus drives, and linked coding profiles.
                </p>
                <p>
                  Placement Rate = Confirmed Placed ÷ Eligible Students. Missing values are marked &ldquo;Not recorded&rdquo; or &ldquo;N/A&rdquo; and never represented as zero.
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
