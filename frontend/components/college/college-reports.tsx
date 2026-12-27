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
} from "lucide-react"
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
      <header className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Documentation &amp; Institutional Exports
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground mt-0.5 flex items-center gap-2.5">
            <FileText className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            Reports
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Generate live, presentation-ready CSV spreadsheets and printable PDF summaries for university leadership.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => void loadReportData()} disabled={loading} className="gap-1.5 shrink-0">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh Sources
        </Button>
      </header>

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

      {/* Formal Printable Document Preview */}
      <Dialog open={Boolean(previewId)} onOpenChange={(open) => !open && setPreviewId(null)}>
        <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto print:max-w-none print:max-h-none print:border-0">
          <DialogHeader className="border-b border-border pb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {collegeName}{collegeCode ? ` · Code ${collegeCode}` : ""}
                </p>
                <DialogTitle className="text-xl mt-1">{previewDef?.title}</DialogTitle>
                <DialogDescription className="mt-1">
                  Scope: {department === "all" ? "All Departments" : department} ·{" "}
                  {batch === "all" ? "All Graduation Batches" : `Batch ${batch}`} · Generated {generatedAt}
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5 text-xs">
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print / Save PDF
                </Button>
                {previewId && (
                  <Button
                    size="sm"
                    onClick={() => handleDownloadCsv(previewId)}
                    className="gap-1.5 text-xs bg-violet-700 hover:bg-violet-800 text-[#ffffff] border-0"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    CSV
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          {previewData && (
            <div className="space-y-4 py-2">
              {previewData.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No records available for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-left font-semibold text-foreground">
                        {previewData.headers.map((h) => (
                          <th key={h} className="px-3 py-2.5 whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {previewData.rows.slice(0, 100).map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 text-foreground whitespace-nowrap">
                              {String(cell ?? "")}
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
                  Preview shows the first 100 rows. Download the CSV for all {previewData.rows.length} rows.
                </p>
              )}
              <p className="text-xs text-muted-foreground border-t border-border pt-3">
                <strong>Data Source &amp; Methodology:</strong> Compiled from verified institution student, placement, drive, and linked coding profile records on CodeHiring. Placement Rate = Confirmed Placed ÷ Eligible Students.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
