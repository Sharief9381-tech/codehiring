"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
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
import { CollegePageHeader } from "@/frontend/components/college/college-page-header"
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
  Building2,
  Calendar,
  Users,
  Search,
  Loader2,
  Mail,
  ArrowLeft,
  Download,
  RefreshCw,
  AlertCircle,
  Briefcase,
} from "lucide-react"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { downloadCsvFile, formatReadableDate } from "@/shared/college-utils"

const PRIMARY_STAGES = [
  { key: "all", label: "All" },
  { key: "active", label: "Open" },
  { key: "shortlisted", label: "Shortlisting" },
  { key: "assessment", label: "Assessments" },
  { key: "interviews", label: "Interviews" },
  { key: "completed", label: "Completed" },
] as const

const OVERFLOW_STAGES = [
  { key: "pending_review", label: "Draft / Review" },
  { key: "verified", label: "Upcoming" },
  { key: "evaluating", label: "Evaluating" },
  { key: "screening", label: "Screening" },
  { key: "cancelled", label: "Cancelled" },
] as const

const STAGE_LABEL: Record<string, string> = {
  pending_review: "Draft",
  verified: "Upcoming",
  upcoming: "Upcoming",
  active: "Applications Open",
  shortlisted: "Shortlisting",
  assessment: "Assessments",
  evaluating: "Evaluating",
  screening: "Screening",
  interviews: "Interviews",
  offers: "Offers",
  completed: "Completed",
  cancelled: "Cancelled",
}

const INITIAL_FORM = {
  title: "",
  companyName: "",
  type: "Full-time",
  description: "",
  location: "",
  salary: "",
  openPositions: "1",
  applicationDeadline: "",
  selectionProcess: "Applications Review, Online Assessment, Technical Interview, HR Interview",
  branches: "",
  graduationYears: "",
  minCGPA: "",
}

export function PlacementDrives() {
  const [drives, setDrives] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [stageFilter, setStageFilter] = useState<string>("all")
  const [search, setSearch] = useState("")
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)

  const [selectedDrive, setSelectedDrive] = useState<any | null>(null)
  const [applicants, setApplicants] = useState<any[]>([])
  const [loadingApps, setLoadingApps] = useState(false)

  const fetchDrives = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/drives", { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const d = await res.json()
      setDrives(Array.isArray(d.drives) ? d.drives : [])
    } catch {
      setError("Unable to load campus drives right now. Please try again.")
      setDrives([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchDrives()
  }, [fetchDrives])

  const openApplicants = async (drive: any) => {
    setSelectedDrive(drive)
    setLoadingApps(true)
    setApplicants([])
    try {
      const res = await fetch(`/api/drives/${drive._id}/applicants`, { cache: "no-store" })
      if (res.ok) {
        const d = await res.json()
        setApplicants(Array.isArray(d.applicants) ? d.applicants : [])
      } else {
        toast.error("Could not load applicants for this drive.")
      }
    } catch {
      toast.error("Network error while loading applicants.")
    } finally {
      setLoadingApps(false)
    }
  }

  const handleExportApplicants = () => {
    if (!selectedDrive || applicants.length === 0) return
    const safeTitle = String(selectedDrive.title || "drive").replace(/[^a-z0-9]+/gi, "_").toLowerCase()
    downloadCsvFile(
      `${safeTitle}_applicants_${new Date().toISOString().slice(0, 10)}.csv`,
      ["Student Name", "Email", "College", "Department", "Graduation Year", "Problems Solved", "Highest Rating"],
      applicants.map((a) => [
        a.name || "",
        a.email || "",
        a.college || "",
        a.branch || "",
        a.graduationYear ?? "",
        a.totalProblems ?? 0,
        a.highestRating || "Not recorded",
      ]),
    )
  }

  const handleCreate = async () => {
    if (!form.title.trim() || !form.description.trim() || !form.location.trim()) {
      toast.error("Please enter job title, location, and role description.")
      return
    }
    setCreating(true)
    try {
      const res = await fetch("/api/drives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          companyName: form.companyName.trim() || undefined,
          type: form.type,
          description: form.description.trim(),
          location: form.location.trim(),
          salary: form.salary.trim() || "Not disclosed",
          openPositions: Math.max(1, parseInt(form.openPositions, 10) || 1),
          applicationDeadline: form.applicationDeadline || undefined,
          selectionProcess: form.selectionProcess
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          postedByRole: "college",
          eligibility: {
            branches: form.branches
              ? form.branches.split(",").map((s) => s.trim()).filter(Boolean)
              : [],
            graduationYears: form.graduationYears
              ? form.graduationYears
                  .split(",")
                  .map((y) => parseInt(y.trim(), 10))
                  .filter((n) => Number.isFinite(n))
              : [],
            minCGPA: form.minCGPA ? parseFloat(form.minCGPA) : undefined,
          },
        }),
      })
      if (res.ok) {
        toast.success("Campus drive published and visible to eligible students.")
        setShowCreate(false)
        setForm(INITIAL_FORM)
        void fetchDrives()
      } else {
        const d = await res.json().catch(() => null)
        toast.error(d?.error || "Could not create campus drive.")
      }
    } catch {
      toast.error("Network error while creating campus drive.")
    } finally {
      setCreating(false)
    }
  }

  const handleStageChange = async (driveId: string, nextStatus: string) => {
    try {
      const res = await fetch(`/api/drives/${driveId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, note: `Updated via Campus Drives to ${STAGE_LABEL[nextStatus] ?? nextStatus}` }),
      })
      if (!res.ok) throw new Error("Failed")
      setDrives((prev) => prev.map((d) => (d._id === driveId ? { ...d, status: nextStatus } : d)))
      toast.success(`Drive stage updated to ${STAGE_LABEL[nextStatus] ?? nextStatus}.`)
    } catch {
      toast.error("Could not update drive stage.")
    }
  }

  const stageCounts = useMemo(() => {
    const map: Record<string, number> = { all: drives.length }
    for (const d of drives) {
      const k = String(d.status || "active").toLowerCase()
      map[k] = (map[k] ?? 0) + 1
    }
    return map
  }, [drives])

  const filteredDrives = useMemo(() => {
    const q = search.trim().toLowerCase()
    return drives.filter((d) => {
      if (stageFilter !== "all" && String(d.status || "active").toLowerCase() !== stageFilter) return false
      if (!q) return true
      return (
        String(d.title || "").toLowerCase().includes(q) ||
        String(d.companyName || "").toLowerCase().includes(q) ||
        String(d.location || "").toLowerCase().includes(q)
      )
    })
  }, [drives, stageFilter, search])

  const totalApplicants = drives.reduce((sum, d) => sum + (Number(d.applicationCount) || 0), 0)

  // ── Applicant detail view ──────────────────────────────────────────
  if (selectedDrive) {
    return (
      <div className="space-y-6 pb-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 pb-4">
          <div className="flex items-start gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedDrive(null)}
              className="gap-1.5 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Drives
            </Button>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">{selectedDrive.title}</h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                {selectedDrive.companyName} · {selectedDrive.type} · {applicants.length} applicant{applicants.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportApplicants}
            disabled={applicants.length === 0}
            className="gap-1.5 shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export Applicant List (CSV)
          </Button>
        </div>

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          {loadingApps ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading applicants…
            </div>
          ) : applicants.length === 0 ? (
            <div className="py-14 text-center space-y-2 px-6">
              <Users className="h-9 w-9 mx-auto text-muted-foreground/50" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No student applications received yet</p>
              <p className="text-xs text-muted-foreground">
                Share an announcement to notify eligible students about the deadline.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableHead className="text-xs font-semibold">Candidate</TableHead>
                    <TableHead className="text-xs font-semibold">Department</TableHead>
                    <TableHead className="text-xs font-semibold">Batch</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Problems Solved</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Rating</TableHead>
                    <TableHead className="text-right text-xs font-semibold">Contact</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applicants.map((a: any) => (
                    <TableRow key={a.studentId || a.email}>
                      <TableCell>
                        <p className="font-medium text-sm text-foreground">{a.name}</p>
                        <p className="text-xs text-muted-foreground">{a.email}</p>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{a.branch || "Unspecified"}</TableCell>
                      <TableCell className="text-sm tabular-nums text-muted-foreground">
                        {a.graduationYear ?? "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums text-foreground">
                        {a.totalProblems > 0 ? a.totalProblems : "—"}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                        {a.highestRating || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {a.email && (
                          <Button asChild variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                            <a href={`mailto:${a.email}`}>
                              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                              Email
                            </a>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── Drive registry view ────────────────────────────────────────────
  return (
    <div className="space-y-6 pb-10">
      <CollegePageHeader
        title="Campus Drives"
        description={`${drives.length} drive${drives.length === 1 ? "" : "s"} recorded · ${stageCounts.active ?? 0} open for applications · ${totalApplicants} total application${totalApplicants === 1 ? "" : "s"}.`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void fetchDrives()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => setShowCreate(true)}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Drive
            </Button>
          </>
        }
      />

      {/* Responsive non-scrolling stage filter toolbar + separate search */}
      <div className="space-y-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Primary recruitment stages">
            {PRIMARY_STAGES.map((stage) => {
              const count = stageCounts[stage.key] ?? 0
              const active = stageFilter === stage.key
              return (
                <button
                  key={stage.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStageFilter(stage.key)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                    active
                      ? "border-[#6D28D9] bg-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6] text-[#ffffff]"
                      : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
                >
                  {stage.label}
                  <span className={`ml-1.5 tabular-nums ${active ? "text-violet-100" : "text-muted-foreground"}`}>
                    {count}
                  </span>
                </button>
              )
            })}

            <Select
              value={OVERFLOW_STAGES.some((s) => s.key === stageFilter) ? stageFilter : ""}
              onValueChange={(v) => setStageFilter(v || "all")}
            >
              <SelectTrigger className="h-8 w-[155px] text-xs bg-background" aria-label="More recruitment stages">
                <SelectValue placeholder="More stages..." />
              </SelectTrigger>
              <SelectContent>
                {OVERFLOW_STAGES.map((s) => (
                  <SelectItem key={s.key} value={s.key} className="text-xs">
                    {s.label} ({stageCounts[s.key] ?? 0})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search role, company, or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-8 bg-background text-xs sm:text-sm"
              aria-label="Search campus drives"
            />
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void fetchDrives()}>
            Retry
          </Button>
        </div>
      )}

      {/* Structured Drives Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 w-full rounded-lg bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : filteredDrives.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2.5">
            <Briefcase className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {stageFilter !== "all" || search.trim()
                ? "No campus drives match the current filter"
                : "No campus drives scheduled yet"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Create a drive with eligibility criteria, deadlines, and selection stages to open applications for eligible students.
            </p>
            <Button size="sm" onClick={() => setShowCreate(true)} className="mt-2 gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Campus Drive
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableHead className="text-xs font-semibold">Role &amp; Organization</TableHead>
                  <TableHead className="text-xs font-semibold">Type &amp; Location</TableHead>
                  <TableHead className="text-xs font-semibold">Eligibility</TableHead>
                  <TableHead className="text-xs font-semibold">Deadline</TableHead>
                  <TableHead className="text-right text-xs font-semibold">Applicants</TableHead>
                  <TableHead className="text-xs font-semibold">Stage</TableHead>
                  <TableHead className="text-right text-xs font-semibold">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDrives.map((drive) => {
                  const eligBranches: string[] = drive.eligibility?.branches ?? []
                  const eligYears: number[] = drive.eligibility?.graduationYears ?? []
                  const minCgpa = drive.eligibility?.minCGPA
                  const stageText = STAGE_LABEL[String(drive.status || "active").toLowerCase()] ?? drive.status
                  return (
                    <TableRow key={drive._id} className="hover:bg-muted/30 transition-colors">
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                            <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground truncate">{drive.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {drive.companyName}
                              {drive.salary && drive.salary !== "Competitive" ? ` · ${drive.salary}` : ""}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        <p className="font-medium text-foreground">{drive.type || "Full-time"}</p>
                        <p>{drive.location || "On Campus"}</p>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[190px]">
                        {[
                          eligBranches.length > 0 ? eligBranches.join(", ") : "All branches",
                          eligYears.length > 0 ? `Batch ${eligYears.join(", ")}` : "",
                          minCgpa ? `Min ${minCgpa} CGPA` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {drive.applicationDeadline ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatReadableDate(drive.applicationDeadline)}
                          </span>
                        ) : (
                          "Not set"
                        )}
                      </TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums text-foreground">
                        {drive.applicationCount ?? 0}
                      </TableCell>
                      <TableCell>
                        <Select
                          value={String(drive.status || "active").toLowerCase()}
                          onValueChange={(v) => void handleStageChange(drive._id, v)}
                        >
                          <SelectTrigger className="h-8 w-[155px] text-xs" aria-label={`Update stage for ${drive.title}`}>
                            <StatusBadge status={stageText} />
                          </SelectTrigger>
                          <SelectContent>
                            {["active", "shortlisted", "assessment", "interviews", "completed", "cancelled"].map((st) => (
                              <SelectItem key={st} value={st} className="text-xs">
                                {STAGE_LABEL[st]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void openApplicants(drive)}
                          className="h-8 text-xs whitespace-nowrap"
                        >
                          View Applicants
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Create Campus Drive Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Publish New Campus Drive</DialogTitle>
            <DialogDescription>
              Provide role details, eligibility criteria, and deadline. Eligible students from your institution will see this drive immediately.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="drive-title" className="text-xs font-medium">Role Title *</Label>
              <Input
                id="drive-title"
                placeholder="e.g., Graduate Software Engineer"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-company" className="text-xs font-medium">Recruiting Company</Label>
              <Input
                id="drive-company"
                placeholder="e.g., Infosys, TCS, Acme Corp"
                value={form.companyName}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-type" className="text-xs font-medium">Engagement Type</Label>
              <select
                id="drive-type"
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="Full-time">Full-time</option>
                <option value="Internship">Internship</option>
                <option value="Internship + PPO">Internship + PPO</option>
                <option value="Contract">Contract</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-location" className="text-xs font-medium">Work Location *</Label>
              <Input
                id="drive-location"
                placeholder="e.g., Hyderabad / On Campus"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-salary" className="text-xs font-medium">Compensation Package</Label>
              <Input
                id="drive-salary"
                placeholder="e.g., ₹6.5 LPA"
                value={form.salary}
                onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-positions" className="text-xs font-medium">Open Positions</Label>
              <Input
                id="drive-positions"
                type="number"
                min={1}
                value={form.openPositions}
                onChange={(e) => setForm((f) => ({ ...f, openPositions: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-deadline" className="text-xs font-medium">Application Deadline</Label>
              <Input
                id="drive-deadline"
                type="date"
                value={form.applicationDeadline}
                onChange={(e) => setForm((f) => ({ ...f, applicationDeadline: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-cgpa" className="text-xs font-medium">Minimum CGPA</Label>
              <Input
                id="drive-cgpa"
                type="number"
                step="0.1"
                min={0}
                max={10}
                placeholder="e.g., 6.5"
                value={form.minCGPA}
                onChange={(e) => setForm((f) => ({ ...f, minCGPA: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-branches" className="text-xs font-medium">Eligible Departments</Label>
              <Input
                id="drive-branches"
                placeholder="e.g., CSE, IT, ECE (blank = all)"
                value={form.branches}
                onChange={(e) => setForm((f) => ({ ...f, branches: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drive-years" className="text-xs font-medium">Graduation Batches</Label>
              <Input
                id="drive-years"
                placeholder="e.g., 2026, 2027"
                value={form.graduationYears}
                onChange={(e) => setForm((f) => ({ ...f, graduationYears: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="drive-process" className="text-xs font-medium">Selection Stages (comma-separated)</Label>
              <Input
                id="drive-process"
                value={form.selectionProcess}
                onChange={(e) => setForm((f) => ({ ...f, selectionProcess: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="drive-desc" className="text-xs font-medium">Role Description &amp; Instructions *</Label>
              <Textarea
                id="drive-desc"
                rows={4}
                placeholder="Summarize role responsibilities, required preparation, and reporting instructions..."
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreate}
              disabled={creating}
              className="gap-1.5 bg-violet-700 hover:bg-violet-800 text-[#ffffff] border-0"
            >
              {creating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {creating ? "Publishing…" : "Publish Drive"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
