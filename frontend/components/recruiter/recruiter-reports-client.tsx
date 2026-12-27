"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/frontend/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import {
  FileText,
  Download,
  Printer,
  RefreshCw,
  Briefcase,
  Users,
  BarChart3,
  CalendarDays,
  Trophy,
  X,
} from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { downloadRecruiterCsv } from "@/shared/recruiter-utils"

type ReportId = "executive" | "jobs" | "pipeline" | "interviews" | "drives" | "offers" | "campus"

const REPORTS: Array<{ id: ReportId; title: string; description: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "executive", title: "Executive Recruitment Summary", description: "Active postings, applications, interviews, offers, hires, and key conversion rates.", icon: BarChart3 },
  { id: "jobs", title: "Job Posting Performance", description: "Role-by-role application volume, deadlines, locations, and posting status.", icon: Briefcase },
  { id: "pipeline", title: "Applicant Pipeline Report", description: "Current candidate stage breakdown and recruiter review queues.", icon: Users },
  { id: "interviews", title: "Interview Performance", description: "Scheduled, completed, cancelled rounds, interviewers, and feedback status.", icon: CalendarDays },
  { id: "drives", title: "Hiring Drive Summary", description: "Bulk and campus recruitment drives with applicant totals and statuses.", icon: FileText },
  { id: "offers", title: "Offer and Hiring Outcomes", description: "Offers issued, offers accepted, acceptance rate, and confirmed hires.", icon: Trophy },
  { id: "campus", title: "Campus Recruitment Summary", description: "Consolidated institution outreach and hiring drive readiness report.", icon: Briefcase },
]

export function RecruiterReportsClient({ companyName }: { companyName: string }) {
  const [dashboard, setDashboard] = useState<any>(null)
  const [interviews, setInterviews] = useState<any[]>([])
  const [drives, setDrives] = useState<any[]>([])
  const [pipelineItems, setPipelineItems] = useState<any[]>([])
  const [dateRange, setDateRange] = useState("all")
  const [jobFilter, setJobFilter] = useState("all")
  const [institutionFilter, setInstitutionFilter] = useState("all")
  const [loading, setLoading] = useState(true)
  const [previewId, setPreviewId] = useState<ReportId | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [dRes, iRes, drRes, pRes] = await Promise.all([
        fetch("/api/recruiter/dashboard", { cache: "no-store" }),
        fetch("/api/recruiter/interviews", { cache: "no-store" }),
        fetch("/api/drives", { cache: "no-store" }),
        fetch("/api/recruiter/pipeline", { cache: "no-store" }).catch(() => null),
      ])
      if (dRes.ok) setDashboard(await dRes.json())
      if (iRes.ok) setInterviews((await iRes.json()).interviews ?? [])
      if (drRes.ok) setDrives((await drRes.json()).drives ?? [])
      if (pRes && pRes.ok) setPipelineItems((await pRes.json()).items ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const activeDash = dashboard
  const activeInterviews = interviews
  const activeCompany = companyName || "Your Company"

  const cutoff =
    dateRange === "all" ? null : new Date(Date.now() - Number(dateRange) * 86400000)
  const inRange = (val: string | undefined) => {
    if (!cutoff) return true
    if (!val) return false
    const d = new Date(val)
    return !Number.isNaN(d.getTime()) && d >= cutoff
  }

  const availableJobs = (activeDash?.jobStats ?? []).map((j: any) => ({ id: j._id, title: j.title }))
  const availableInstitutions = Array.from(
    new Set(pipelineItems.map((p: any) => String(p.college || "").trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b))

  const buildPayload = (id: ReportId): { filename: string; headers: string[]; rows: unknown[][] } => {
    const stamp = new Date().toISOString().slice(0, 10)
    const filteredJobs = (activeDash?.jobStats ?? []).filter(
      (j: any) => jobFilter === "all" || j._id === jobFilter || j.title === jobFilter,
    )
    const filteredPipeline = pipelineItems.filter((p: any) => {
      if (jobFilter !== "all" && p.jobId !== jobFilter && p.jobTitle !== jobFilter) return false
      if (institutionFilter !== "all" && String(p.college || "").trim() !== institutionFilter) return false
      return inRange(p.appliedAt)
    })
    const filteredInterviews = activeInterviews.filter((iv: any) => {
      if (jobFilter !== "all" && iv.jobTitle !== jobFilter) return false
      return inRange(iv.scheduledAt)
    })
    switch (id) {
      case "executive":
        return {
          filename: `executive_recruitment_summary_${stamp}.csv`,
          headers: ["Metric", "Value", "Notes"],
          rows: [
            ["Company", activeCompany, "Live workspace"],
            ["Date Range", dateRange === "all" ? "All time" : `Last ${dateRange} days`, ""],
            ["Job Filter", jobFilter === "all" ? "All Jobs" : jobFilter, ""],
            ["Institution Filter", institutionFilter === "all" ? "All Institutions" : institutionFilter, ""],
            ["Active Job Postings", activeDash?.activeJobs ?? 0, "Currently published"],
            ["Total Applications", activeDash?.totalApplications ?? 0, "Across all postings"],
            ["Awaiting Review", activeDash?.requiresReview ?? 0, "In screening"],
            ["Shortlisted", activeDash?.totalShortlisted ?? 0, "Active talent pools"],
            ["Offers Issued", activeDash?.offersSent ?? 0, "Awaiting decision"],
            ["Offers Accepted", activeDash?.acceptedHires ?? 0, "Confirmed acceptances"],
            ["Offer Acceptance Rate", activeDash?.conversionRates?.offerAcceptanceRate != null ? `${activeDash.conversionRates.offerAcceptanceRate}%` : "N/A", "Accepted / Issued"],
          ],
        }
      case "jobs":
        return {
          filename: `job_posting_performance_${stamp}.csv`,
          headers: ["Job Title", "Type", "Location", "Applications", "Deadline", "Status"],
          rows: filteredJobs.map((j: any) => [
            j.title, j.type, j.location || "Remote", j.applications ?? 0, j.deadline || "Open", j.status,
          ]),
        }
      case "pipeline":
        return {
          filename: `applicant_pipeline_${stamp}.csv`,
          headers: ["Candidate", "Job Role", "Institution", "Department", "Stage", "Applied At"],
          rows: filteredPipeline.length > 0
            ? filteredPipeline.map((p: any) => [p.candidateName, p.jobTitle, p.college, p.branch, p.stage, p.appliedAt])
            : (activeDash?.pipeline ?? []).map((p: any) => [p.stage, "", "", "", p.count, ""]),
        }
      case "interviews":
        return {
          filename: `interview_performance_${stamp}.csv`,
          headers: ["Candidate", "Job Role", "Mode", "Interviewer", "Scheduled At", "Status", "Feedback"],
          rows: filteredInterviews.map((iv: any) => [
            iv.candidateName, iv.jobTitle, iv.mode, iv.interviewer, iv.scheduledAt, iv.status, iv.feedback || "Pending",
          ]),
        }
      case "drives":
      case "campus":
        return {
          filename: `hiring_drives_${stamp}.csv`,
          headers: ["Drive Title", "Company", "Type", "Location", "Applicants", "Status"],
          rows: drives.map((d: any) => [
            d.title, d.companyName, d.type, d.location, d.applicationCount ?? 0, d.status,
          ]),
        }
      case "offers":
      default:
        return {
          filename: `offer_outcomes_${stamp}.csv`,
          headers: ["Metric", "Count"],
          rows: [
            ["Offers Issued", activeDash?.offersSent ?? 0],
            ["Offers Accepted", activeDash?.acceptedHires ?? 0],
            ["Acceptance Rate", activeDash?.conversionRates?.offerAcceptanceRate != null ? `${activeDash.conversionRates.offerAcceptanceRate}%` : "N/A"],
          ],
        }
    }
  }

  const previewDef = REPORTS.find((r) => r.id === previewId) ?? null
  const previewData = previewId ? buildPayload(previewId) : null

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Reports"
        description="Preview A4-printable executive summaries and download live CSV exports."
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh Data
          </Button>
        }
      />

      {/* Filter toolbar: Date Range, Job, Institution */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Date Range</span>
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="h-8 w-[140px] text-xs bg-background"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
              <SelectItem value="180">Last 6 months</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Job Posting</span>
          <Select value={jobFilter} onValueChange={setJobFilter}>
            <SelectTrigger className="h-8 w-[190px] text-xs bg-background"><SelectValue placeholder="All Jobs" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Jobs</SelectItem>
              {availableJobs.map((j: any) => (
                <SelectItem key={j.id} value={j.title} className="text-xs">{j.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Institution</span>
          <Select value={institutionFilter} onValueChange={setInstitutionFilter}>
            <SelectTrigger className="h-8 w-[190px] text-xs bg-background"><SelectValue placeholder="All Institutions" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Institutions</SelectItem>
              {availableInstitutions.map((inst) => (
                <SelectItem key={inst} value={inst} className="text-xs">{inst}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => {
          const Icon = r.icon
          return (
            <div key={r.id} className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                    <Icon className="h-4 w-4 text-foreground" aria-hidden="true" />
                  </div>
                  <h2 className="font-semibold text-sm text-foreground">{r.title}</h2>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{r.description}</p>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-border/70">
                <Button
                  size="sm"
                  onClick={() => {
                    const p = buildPayload(r.id)
                    downloadRecruiterCsv(p.filename, p.headers, p.rows)
                  }}
                  disabled={loading}
                  className="flex-1 gap-1.5 text-xs bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => setPreviewId(r.id)} disabled={loading} className="gap-1.5 text-xs">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview
                </Button>
              </div>
            </div>
          )
        })}
      </div>

      <Dialog open={Boolean(previewId)} onOpenChange={(o) => !o && setPreviewId(null)}>
        <DialogContent
          showCloseButton={false}
          className="w-[94vw] sm:max-w-[92vw] lg:max-w-[1280px] max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0 print:w-full print:max-w-none print:max-h-none"
        >
          <DialogHeader className="sticky top-0 z-10 flex-row flex-wrap items-start justify-between gap-4 border-b border-border bg-card px-6 py-4 text-left shrink-0">
            <div>
              <p className="text-xs font-medium text-muted-foreground">{activeCompany}</p>
              <DialogTitle className="text-lg sm:text-xl font-bold text-foreground mt-0.5">{previewDef?.title}</DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                Generated {new Date().toLocaleString("en-US")} · Live records
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <Button size="sm" variant="outline" onClick={() => window.print()} className="gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print / PDF
              </Button>
              {previewId && (
                <Button
                  size="sm"
                  onClick={() => {
                    const p = buildPayload(previewId)
                    downloadRecruiterCsv(p.filename, p.headers, p.rows)
                  }}
                  className="gap-1.5 text-xs bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  CSV
                </Button>
              )}
              <Button type="button" size="sm" variant="ghost" onClick={() => setPreviewId(null)} aria-label="Close report preview" className="h-8 w-8 p-0">
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </DialogHeader>

          {previewData && (
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {previewData.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-10">No records available for this report yet.</p>
              ) : (
                <div className="rounded-lg border border-border bg-card overflow-hidden">
                  <table className="w-full text-xs sm:text-sm table-auto border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-muted/50 text-left font-semibold">
                        {previewData.headers.map((h) => (
                          <th key={h} className="px-4 py-3 align-top">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {previewData.rows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="px-4 py-2.5 align-top whitespace-normal break-words">
                              {String(cell ?? "") || "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
