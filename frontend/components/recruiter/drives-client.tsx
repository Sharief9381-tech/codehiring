"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Link from "next/link"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Textarea } from "@/frontend/components/ui/textarea"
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/frontend/components/ui/table"
import { toast } from "sonner"
import {
  Plus,
  Briefcase,
  Users,
  Calendar,
  ChevronRight,
  CheckCircle2,
  Loader2,
  Building2,
  RefreshCw,
  Search,
  Trophy,
  Activity,
  RotateCcw,
} from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { MetricCard } from "@/frontend/components/dashboard/ui/metric-card"
import {
  DRIVE_STATUS_OPTIONS,
  getDriveStatusMeta,
  normalizeDriveStatus,
  formatRecruiterDate,
} from "@/shared/recruiter-utils"

interface DriveRecord {
  _id: string
  title: string
  companyName?: string
  type: string
  description: string
  location: string
  salary?: string
  openPositions?: number
  hiringTimeline?: string
  applicationDeadline?: string
  assessmentDate?: string
  joiningDate?: string
  selectionProcess?: string[]
  eligibility?: {
    collegeCodes?: string[]
    branches?: string[]
    graduationYears?: number[]
    degrees?: string[]
    minCGPA?: number
    requiredSkills?: string[]
  }
  status: string
  applicationCount?: number
  shortlistedCount?: number
  hiredCount?: number
  applicants?: Array<{ status?: string; interviewStage?: string; college?: string }>
  createdAt?: string
}

const EMPTY_WIZARD = {
  title: "",
  roleTitle: "",
  type: "Full-time",
  location: "",
  openPositions: "1",
  salary: "",
  description: "",
  collegeCodes: "",
  branches: "",
  graduationYears: "",
  degrees: "",
  requiredSkills: "",
  minCGPA: "",
  additionalInstructions: "",
  applicationDeadline: "",
  assessmentDate: "",
  assessmentRounds: "Online Coding Assessment",
  interviewRounds: "Technical Interview, HR Interview",
  hiringTimeline: "",
}

const WIZARD_STEPS = [
  "Drive Information",
  "Institution Selection",
  "Eligibility",
  "Recruitment Process",
  "Review & Publish",
]

export function RecruiterDrivesClient() {
  const [drives, setDrives] = useState<DriveRecord[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [typeFilter, setTypeFilter] = useState("all")
  const [institutionFilter, setInstitutionFilter] = useState("all")
  const [batchFilter, setBatchFilter] = useState("all")
  const [dateRange, setDateRange] = useState("all")

  // 5-Step Wizard state
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState(0)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(EMPTY_WIZARD)

  const fetchDrives = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/drives", { cache: "no-store" })
      if (res.ok) {
        const d = await res.json()
        setDrives(Array.isArray(d.drives) ? d.drives : [])
      }
    } catch {
      toast.error("Failed to load hiring drives.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchDrives()
  }, [fetchDrives])

  // Summary metrics from real records
  const summary = useMemo(() => {
    const institutions = new Set<string>()
    let totalApplications = 0
    let completedHires = 0
    let upcoming = 0
    let active = 0

    for (const d of drives) {
      const norm = normalizeDriveStatus(d.status)
      if (norm === "scheduled") upcoming += 1
      if (["applications_open", "screening", "assessment", "interviews", "offer_processing"].includes(norm)) {
        active += 1
      }
      for (const code of d.eligibility?.collegeCodes ?? []) {
        if (code.trim()) institutions.add(code.trim().toUpperCase())
      }
      for (const app of d.applicants ?? []) {
        if (app.college?.trim()) institutions.add(app.college.trim().toUpperCase())
      }
      totalApplications += Number(d.applicationCount ?? d.applicants?.length ?? 0)
      completedHires += Number(d.hiredCount ?? 0)
    }

    return {
      total: drives.length,
      upcoming,
      active,
      institutions: institutions.size,
      totalApplications,
      completedHires,
    }
  }, [drives])

  const institutionOptions = useMemo(() => {
    const set = new Set<string>()
    for (const d of drives) {
      for (const code of d.eligibility?.collegeCodes ?? []) {
        if (code.trim()) set.add(code.trim())
      }
    }
    return Array.from(set).sort()
  }, [drives])

  const batchOptions = useMemo(() => {
    const set = new Set<string>()
    for (const d of drives) {
      for (const y of d.eligibility?.graduationYears ?? []) {
        if (y) set.add(String(y))
      }
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a))
  }, [drives])

  const filteredDrives = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const cutoff = dateRange === "all" ? null : Date.now() - Number(dateRange) * 86_400_000
    return drives.filter((d) => {
      const norm = normalizeDriveStatus(d.status)
      if (statusFilter !== "all" && norm !== statusFilter) return false
      if (typeFilter !== "all" && d.type !== typeFilter) return false
      if (institutionFilter !== "all" && !(d.eligibility?.collegeCodes ?? []).includes(institutionFilter)) return false
      if (batchFilter !== "all" && !(d.eligibility?.graduationYears ?? []).map(String).includes(batchFilter)) return false
      if (cutoff && d.createdAt) {
        const ms = new Date(d.createdAt).getTime()
        if (!Number.isNaN(ms) && ms < cutoff) return false
      }
      if (!q) return true
      return (
        d.title.toLowerCase().includes(q) ||
        (d.location || "").toLowerCase().includes(q) ||
        (d.companyName || "").toLowerCase().includes(q) ||
        (d.eligibility?.collegeCodes ?? []).some((c) => c.toLowerCase().includes(q))
      )
    })
  }, [drives, searchQuery, statusFilter, typeFilter, institutionFilter, batchFilter, dateRange])

  const resetFilters = () => {
    setSearchQuery("")
    setStatusFilter("all")
    setTypeFilter("all")
    setInstitutionFilter("all")
    setBatchFilter("all")
    setDateRange("all")
  }

  const handleWizardSubmit = async (initialStatus: "draft" | "applications_open") => {
    if (!form.title.trim() || !form.location.trim()) {
      toast.error("Drive title and location are required.")
      setWizardStep(0)
      return
    }
    const descriptionText =
      form.description.trim() ||
      [
        form.roleTitle ? `Role: ${form.roleTitle}` : null,
        form.additionalInstructions ? `Instructions: ${form.additionalInstructions}` : null,
      ]
        .filter(Boolean)
        .join("\n\n") ||
      `Campus hiring drive for ${form.title.trim()}.`

    const selectionProcess = [
      ...form.assessmentRounds.split(",").map((s) => s.trim()).filter(Boolean),
      ...form.interviewRounds.split(",").map((s) => s.trim()).filter(Boolean),
    ]

    setCreating(true)
    try {
      const res = await fetch("/api/drives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          type: form.type,
          description: descriptionText,
          location: form.location.trim(),
          salary: form.salary.trim() || "Not disclosed",
          openPositions: Math.max(1, Number(form.openPositions) || 1),
          applicationDeadline: form.applicationDeadline,
          assessmentDate: form.assessmentDate || undefined,
          hiringTimeline: form.hiringTimeline.trim(),
          selectionProcess: selectionProcess.length > 0 ? selectionProcess : ["Online Assessment", "Technical Interview", "HR Interview"],
          status: initialStatus,
          eligibility: {
            collegeCodes: form.collegeCodes
              ? form.collegeCodes.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            branches: form.branches
              ? form.branches.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            graduationYears: form.graduationYears
              ? form.graduationYears.split(",").map((y) => parseInt(y.trim(), 10)).filter(Boolean)
              : [],
            degrees: form.degrees
              ? form.degrees.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            requiredSkills: form.requiredSkills
              ? form.requiredSkills.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            minCGPA: form.minCGPA ? parseFloat(form.minCGPA) : undefined,
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not create hiring drive.")
        return
      }
      toast.success(
        initialStatus === "draft"
          ? "Hiring drive saved as draft."
          : "Hiring drive published and open for applications.",
      )
      setWizardOpen(false)
      setWizardStep(0)
      setForm(EMPTY_WIZARD)
      void fetchDrives()
    } catch {
      toast.error("Network error while creating hiring drive.")
    } finally {
      setCreating(false)
    }
  }

  const hasFilters =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    typeFilter !== "all" ||
    institutionFilter !== "all" ||
    batchFilter !== "all" ||
    dateRange !== "all"

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Hiring Drives"
        description="Coordinate campus and bulk recruitment drives across institutions using shared application, assessment, interview, and offer records."
        meta={<span>{drives.length} drive{drives.length === 1 ? "" : "s"} total</span>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void fetchDrives()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setWizardStep(0)
                setWizardOpen(true)
              }}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Hiring Drive
            </Button>
          </>
        }
      />

      {/* 6 Summary Metrics */}
      <section aria-label="Hiring drive summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard label="Total Drives" value={summary.total} subtitle="All recorded drives" icon={Briefcase} accentClassName="text-slate-700 dark:text-slate-300 bg-slate-500/12" loading={loading} />
        <MetricCard label="Upcoming Drives" value={summary.upcoming} subtitle="Scheduled status" icon={Calendar} accentClassName="text-blue-700 dark:text-blue-400 bg-blue-500/12" loading={loading} />
        <MetricCard label="Active Drives" value={summary.active} subtitle="Open through offers" icon={Activity} accentClassName="text-violet-700 dark:text-violet-400 bg-violet-500/12" loading={loading} />
        <MetricCard label="Participating Institutions" value={summary.institutions} subtitle="Distinct colleges" icon={Building2} accentClassName="text-indigo-700 dark:text-indigo-400 bg-indigo-500/12" loading={loading} />
        <MetricCard label="Total Applications" value={summary.totalApplications} subtitle="Across drives" icon={Users} accentClassName="text-amber-700 dark:text-amber-400 bg-amber-500/12" loading={loading} />
        <MetricCard label="Completed Hires" value={summary.completedHires} subtitle="Confirmed hires" icon={Trophy} accentClassName="text-emerald-700 dark:text-emerald-400 bg-emerald-500/12" loading={loading} />
      </section>

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search by drive title, job role, or institution..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9 bg-background text-xs"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-[170px] bg-background text-xs"><SelectValue placeholder="All Statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Statuses</SelectItem>
              {DRIVE_STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-9 w-[140px] bg-background text-xs"><SelectValue placeholder="All Types" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Types</SelectItem>
              <SelectItem value="Full-time" className="text-xs">Full-time</SelectItem>
              <SelectItem value="Internship" className="text-xs">Internship</SelectItem>
              <SelectItem value="Contract" className="text-xs">Contract</SelectItem>
            </SelectContent>
          </Select>
          <Select value={institutionFilter} onValueChange={setInstitutionFilter}>
            <SelectTrigger className="h-9 w-[170px] bg-background text-xs"><SelectValue placeholder="All Institutions" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Institutions</SelectItem>
              {institutionOptions.map((c) => <SelectItem key={c} value={c} className="text-xs">{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={batchFilter} onValueChange={setBatchFilter}>
            <SelectTrigger className="h-9 w-[130px] bg-background text-xs"><SelectValue placeholder="All Batches" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Batches</SelectItem>
              {batchOptions.map((y) => <SelectItem key={y} value={y} className="text-xs">Batch {y}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="h-9 w-[140px] bg-background text-xs"><SelectValue placeholder="All Dates" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Dates</SelectItem>
              <SelectItem value="30" className="text-xs">Last 30 days</SelectItem>
              <SelectItem value="90" className="text-xs">Last 90 days</SelectItem>
              <SelectItem value="180" className="text-xs">Last 6 months</SelectItem>
            </SelectContent>
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 gap-1 text-xs">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset
            </Button>
          )}
        </div>
      </div>

      {/* Drive Table */}
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg bg-muted/60 animate-pulse" />)}
          </div>
        ) : filteredDrives.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-2">
            <Briefcase className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {drives.length === 0 ? "No hiring drives created yet" : "No drives match your selected filters"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Create a structured hiring drive to collaborate with colleges, manage applicants, run assessments, schedule interviews, and track offers.
            </p>
            {drives.length === 0 && (
              <Button
                size="sm"
                onClick={() => {
                  setWizardStep(0)
                  setWizardOpen(true)
                }}
                className="mt-2 gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> Create Hiring Drive
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="text-xs font-semibold">Drive Title</TableHead>
                <TableHead className="text-xs font-semibold">Job Role &amp; Type</TableHead>
                <TableHead className="text-xs font-semibold">Institutions</TableHead>
                <TableHead className="text-xs font-semibold">Deadline</TableHead>
                <TableHead className="text-xs font-semibold text-right">Target</TableHead>
                <TableHead className="text-xs font-semibold text-right">Applicants</TableHead>
                <TableHead className="text-xs font-semibold text-right">Interviewed</TableHead>
                <TableHead className="text-xs font-semibold text-right">Hired</TableHead>
                <TableHead className="text-xs font-semibold">Status</TableHead>
                <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDrives.map((drive) => {
                const meta = getDriveStatusMeta(drive.status)
                const instCount = drive.eligibility?.collegeCodes?.length ?? 0
                const interviewed = (drive.applicants ?? []).filter((a) => Boolean(a.interviewStage)).length
                return (
                  <TableRow key={drive._id}>
                    <TableCell>
                      <p className="font-medium text-sm text-foreground">{drive.title}</p>
                      <p className="text-xs text-muted-foreground">{drive.location}</p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <p className="text-foreground font-medium">{drive.type}</p>
                      <p>{drive.salary || "Not disclosed"}</p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {instCount > 0 ? `${instCount} college${instCount === 1 ? "" : "s"}` : "All eligible"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {drive.applicationDeadline ? formatRecruiterDate(drive.applicationDeadline) : "Not set"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-xs text-foreground">{drive.openPositions ?? 1}</TableCell>
                    <TableCell className="text-right tabular-nums text-xs font-semibold text-foreground">{drive.applicationCount ?? 0}</TableCell>
                    <TableCell className="text-right tabular-nums text-xs text-foreground">{interviewed}</TableCell>
                    <TableCell className="text-right tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400">{drive.hiredCount ?? 0}</TableCell>
                    <TableCell>
                      <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}>
                        {meta.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild variant="outline" size="sm" className="h-8 gap-1 text-xs">
                        <Link href={`/recruiter/drives/${drive._id}`}>
                          Manage <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Spacious 5-Step Drive Creation Wizard */}
      <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
        <DialogContent className="w-[95vw] sm:max-w-3xl max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="border-b border-border px-6 py-4 text-left shrink-0">
            <DialogTitle>Create Hiring Drive</DialogTitle>
            <DialogDescription className="text-xs">
              Step {wizardStep + 1} of {WIZARD_STEPS.length} — {WIZARD_STEPS[wizardStep]}
            </DialogDescription>
            <div className="flex flex-wrap gap-1.5 pt-3">
              {WIZARD_STEPS.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setWizardStep(idx)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    idx === wizardStep
                      ? "border-[#6D28D9] bg-[#6D28D9] text-[#ffffff]"
                      : idx < wizardStep
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "border-border bg-muted/30 text-muted-foreground"
                  }`}
                >
                  {idx + 1}. {label}
                </button>
              ))}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {wizardStep === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Drive Title *</Label>
                  <Input placeholder="e.g., 2026 Campus Software Engineer Drive" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Job Role</Label>
                  <Input placeholder="e.g., Software Development Engineer" value={form.roleTitle} onChange={(e) => setForm((f) => ({ ...f, roleTitle: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Employment Type</Label>
                  <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
                    <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Full-time">Full-time</SelectItem>
                      <SelectItem value="Internship">Internship</SelectItem>
                      <SelectItem value="Contract">Contract</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Location *</Label>
                  <Input placeholder="e.g., Bengaluru / Hybrid / Remote" value={form.location} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Open Positions</Label>
                    <Input type="number" min={1} value={form.openPositions} onChange={(e) => setForm((f) => ({ ...f, openPositions: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Compensation</Label>
                    <Input placeholder="e.g., 10 LPA" value={form.salary} onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))} />
                  </div>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Role Description</Label>
                  <Textarea rows={3} placeholder="Summarize role expectations and team context..." value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                </div>
              </div>
            )}

            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Participating College Codes (comma-separated, leave blank for all)</Label>
                  <Input placeholder="e.g., NITK2026, RVCE01" value={form.collegeCodes} onChange={(e) => setForm((f) => ({ ...f, collegeCodes: e.target.value }))} />
                  <p className="text-xs text-muted-foreground">Shared records automatically connect with authorized college placement portals.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Eligible Departments</Label>
                    <Input placeholder="e.g., CSE, IT, ECE" value={form.branches} onChange={(e) => setForm((f) => ({ ...f, branches: e.target.value }))} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Graduation Batches</Label>
                    <Input placeholder="e.g., 2026, 2027" value={form.graduationYears} onChange={(e) => setForm((f) => ({ ...f, graduationYears: e.target.value }))} />
                  </div>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Relevant Qualifications / Degrees</Label>
                  <Input placeholder="e.g., B.Tech, B.E., MCA" value={form.degrees} onChange={(e) => setForm((f) => ({ ...f, degrees: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Academic Requirement (Min CGPA)</Label>
                  <Input type="number" step="0.1" min={0} max={10} placeholder="e.g., 7.0" value={form.minCGPA} onChange={(e) => setForm((f) => ({ ...f, minCGPA: e.target.value }))} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Required Skills (comma-separated)</Label>
                  <Input placeholder="e.g., Java, SQL, Data Structures, React" value={form.requiredSkills} onChange={(e) => setForm((f) => ({ ...f, requiredSkills: e.target.value }))} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Additional Instructions</Label>
                  <Textarea rows={3} placeholder="Optional eligibility notes for students and placement officers..." value={form.additionalInstructions} onChange={(e) => setForm((f) => ({ ...f, additionalInstructions: e.target.value }))} />
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Application Deadline</Label>
                  <Input type="date" value={form.applicationDeadline} onChange={(e) => setForm((f) => ({ ...f, applicationDeadline: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Assessment Date</Label>
                  <Input type="date" value={form.assessmentDate} onChange={(e) => setForm((f) => ({ ...f, assessmentDate: e.target.value }))} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Assessment Rounds (comma-separated)</Label>
                  <Input value={form.assessmentRounds} onChange={(e) => setForm((f) => ({ ...f, assessmentRounds: e.target.value }))} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Interview Rounds (comma-separated)</Label>
                  <Input value={form.interviewRounds} onChange={(e) => setForm((f) => ({ ...f, interviewRounds: e.target.value }))} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Expected Hiring Timeline</Label>
                  <Input placeholder="e.g., 3–4 weeks after application close" value={form.hiringTimeline} onChange={(e) => setForm((f) => ({ ...f, hiringTimeline: e.target.value }))} />
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className="rounded-xl border border-border bg-muted/20 p-5 space-y-3 text-xs">
                <p className="text-sm font-semibold text-foreground">{form.title || "Untitled Hiring Drive"}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <span><strong>Role / Type:</strong> {form.roleTitle || "—"} ({form.type})</span>
                  <span><strong>Location:</strong> {form.location || "—"}</span>
                  <span><strong>Positions:</strong> {form.openPositions}</span>
                  <span><strong>Compensation:</strong> {form.salary || "Not disclosed"}</span>
                  <span><strong>Institutions:</strong> {form.collegeCodes || "All eligible colleges"}</span>
                  <span><strong>Batches:</strong> {form.graduationYears || "All batches"}</span>
                  <span><strong>Deadline:</strong> {form.applicationDeadline || "Not set"}</span>
                  <span><strong>Min CGPA:</strong> {form.minCGPA || "Not specified"}</span>
                </div>
                <p><strong>Selection Process:</strong> {[form.assessmentRounds, form.interviewRounds].filter(Boolean).join(", ")}</p>
                <p className="text-muted-foreground pt-2 border-t border-border">
                  Publishing makes this drive live across connected student and college portals immediately.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-6 py-4 bg-card shrink-0">
            <Button
              variant="outline"
              onClick={() => (wizardStep === 0 ? setWizardOpen(false) : setWizardStep((s) => s - 1))}
            >
              {wizardStep === 0 ? "Cancel" : "Back"}
            </Button>
            <div className="flex items-center gap-2">
              {wizardStep < WIZARD_STEPS.length - 1 ? (
                <Button
                  onClick={() => setWizardStep((s) => s + 1)}
                  className="bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
                >
                  Next Step
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    disabled={creating}
                    onClick={() => void handleWizardSubmit("draft")}
                  >
                    Save Draft
                  </Button>
                  <Button
                    disabled={creating}
                    onClick={() => void handleWizardSubmit("applications_open")}
                    className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
                  >
                    {creating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                    Publish Drive
                  </Button>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
