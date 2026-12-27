"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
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
  CalendarDays,
  Video,
  MapPin,
  Trash2,
  RefreshCw,
  Loader2,
  ExternalLink,
  History,
  AlertCircle,
  Search,
  CalendarClock,
  XCircle,
} from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import {
  INTERVIEW_ROUND_TYPES,
  INTERVIEW_TIMEZONES,
  formatRecruiterDate,
} from "@/shared/recruiter-utils"

interface StatusHistoryEntry {
  status: string
  at: string
  by?: string
  note?: string
}

interface Interview {
  id: string
  candidateId: string
  jobId: string
  applicationId: string
  candidateName: string
  candidateEmail: string
  jobTitle: string
  roundType: string
  mode: string
  interviewer: string
  meetingLink: string
  venue: string
  timezone: string
  scheduledAt: string
  durationMinutes: number
  status: string
  instructions: string
  notes: string
  feedback: string
  statusHistory: StatusHistoryEntry[]
}

interface JobOption {
  id: string
  title: string
  status: string
}

interface ApplicationOption {
  id: string
  jobId: string
  jobTitle: string
  studentId: string
  candidateName: string
  email: string
  college: string
  branch: string
  stage: string
}

const EMPTY_FORM = {
  jobId: "",
  applicationId: "",
  candidateId: "",
  candidateName: "",
  candidateEmail: "",
  jobTitle: "",
  roundType: "Technical interview" as string,
  mode: "Video",
  interviewer: "",
  meetingLink: "",
  venue: "",
  timezone: "Asia/Kolkata",
  scheduledAt: "",
  durationMinutes: "60",
  instructions: "",
  notes: "",
}

export function InterviewsClient() {
  const [interviews, setInterviews] = useState<Interview[]>([])
  const [jobs, setJobs] = useState<JobOption[]>([])
  const [applications, setApplications] = useState<ApplicationOption[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")

  // Schedule dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [candidateFilter, setCandidateFilter] = useState("")
  const [form, setForm] = useState(EMPTY_FORM)

  // Reschedule dialog
  const [rescheduleTarget, setRescheduleTarget] = useState<Interview | null>(null)
  const [rescheduleAt, setRescheduleAt] = useState("")
  const [rescheduleNote, setRescheduleNote] = useState("")
  const [rescheduleError, setRescheduleError] = useState<string | null>(null)
  const [rescheduling, setRescheduling] = useState(false)

  // Cancel confirmation
  const [cancelTarget, setCancelTarget] = useState<Interview | null>(null)
  const [cancelReason, setCancelReason] = useState("")

  // History & Feedback
  const [historyTarget, setHistoryTarget] = useState<Interview | null>(null)
  const [feedbackTarget, setFeedbackTarget] = useState<Interview | null>(null)
  const [feedbackText, setFeedbackText] = useState("")

  const loadInterviews = useCallback(async () => {
    setLoading(true)
    try {
      const [intRes, pipeRes, jobRes] = await Promise.all([
        fetch("/api/recruiter/interviews", { cache: "no-store" }),
        fetch("/api/recruiter/pipeline", { cache: "no-store" }).catch(() => null),
        fetch("/api/recruiter/jobs", { cache: "no-store" }).catch(() => null),
      ])
      if (intRes.ok) setInterviews((await intRes.json()).interviews ?? [])
      if (pipeRes && pipeRes.ok) {
        const pj = await pipeRes.json().catch(() => null)
        setApplications(Array.isArray(pj?.items) ? pj.items : [])
      }
      if (jobRes && jobRes.ok) {
        const jj = await jobRes.json().catch(() => null)
        setJobs(
          (jj?.jobs ?? []).map((j: any) => ({
            id: String(j._id),
            title: String(j.title || "Untitled Job"),
            status: String(j.status || "open"),
          })),
        )
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInterviews()
  }, [loadInterviews])

  // Eligible applicants scoped to the selected job posting
  const applicantsForSelectedJob = useMemo(() => {
    if (!form.jobId) return []
    const q = candidateFilter.trim().toLowerCase()
    return applications.filter((a) => {
      if (a.jobId !== form.jobId) return false
      if (!q) return true
      return (
        a.candidateName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.college.toLowerCase().includes(q)
      )
    })
  }, [applications, form.jobId, candidateFilter])

  const filteredInterviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return interviews.filter((iv) => {
      if (statusFilter !== "all" && iv.status !== statusFilter) return false
      if (!q) return true
      return (
        iv.candidateName.toLowerCase().includes(q) ||
        iv.jobTitle.toLowerCase().includes(q) ||
        iv.roundType.toLowerCase().includes(q) ||
        iv.interviewer.toLowerCase().includes(q)
      )
    })
  }, [interviews, statusFilter, searchQuery])

  const handleSelectJob = (jobId: string) => {
    const job = jobs.find((j) => j.id === jobId)
    setForm((f) => ({
      ...f,
      jobId,
      jobTitle: job?.title ?? "",
      applicationId: "",
      candidateId: "",
      candidateName: "",
      candidateEmail: "",
    }))
    setCandidateFilter("")
    setFormError(null)
  }

  const handleSelectApplicant = (applicationId: string) => {
    const app = applicantsForSelectedJob.find((a) => a.id === applicationId)
    if (!app) return
    setForm((f) => ({
      ...f,
      applicationId: app.id,
      candidateId: app.studentId,
      candidateName: app.candidateName,
      candidateEmail: app.email,
      jobTitle: app.jobTitle || f.jobTitle,
    }))
    setFormError(null)
  }

  const handleCreate = async () => {
    setFormError(null)
    if (!form.jobId) {
      setFormError("Please select an existing job posting first.")
      return
    }
    if (!form.applicationId || !form.candidateId) {
      setFormError("Please select a candidate who has applied to this job posting.")
      return
    }
    if (!form.scheduledAt) {
      setFormError("Please choose an interview date and time.")
      return
    }
    if (form.mode === "Video" && form.meetingLink && !/^https?:\/\//i.test(form.meetingLink.trim())) {
      setFormError("Meeting link must start with https:// or http://.")
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          durationMinutes: Number(form.durationMinutes) || 60,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.error || "Could not schedule interview.")
        return
      }
      toast.success(`${form.roundType} scheduled for ${form.candidateName}.`)
      setCreateOpen(false)
      setForm(EMPTY_FORM)
      setCandidateFilter("")
      void loadInterviews()
    } catch {
      setFormError("Network error while scheduling interview. Please retry.")
    } finally {
      setSaving(false)
    }
  }

  const handleReschedule = async () => {
    if (!rescheduleTarget || !rescheduleAt) {
      setRescheduleError("Choose a new date and time.")
      return
    }
    setRescheduling(true)
    setRescheduleError(null)
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: rescheduleTarget.id,
          scheduledAt: rescheduleAt,
          status: "rescheduled",
          statusNote: rescheduleNote.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setRescheduleError(data.error || "Could not reschedule interview.")
        return
      }
      toast.success("Interview rescheduled.")
      setRescheduleTarget(null)
      setRescheduleAt("")
      setRescheduleNote("")
      void loadInterviews()
    } catch {
      setRescheduleError("Network error while rescheduling.")
    } finally {
      setRescheduling(false)
    }
  }

  const handleCancelConfirm = async () => {
    if (!cancelTarget) return
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cancelTarget.id,
          status: "cancelled",
          statusNote: cancelReason.trim() || "Cancelled by recruiter",
        }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Interview cancelled.")
      setCancelTarget(null)
      setCancelReason("")
      void loadInterviews()
    } catch {
      toast.error("Could not cancel interview.")
    }
  }

  const handleSaveFeedback = async () => {
    if (!feedbackTarget) return
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: feedbackTarget.id,
          feedback: feedbackText.trim(),
          status: "completed",
          statusNote: "Completed with evaluation feedback",
        }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Evaluation feedback saved. Final hiring decision remains with the recruiter.")
      setFeedbackTarget(null)
      setFeedbackText("")
      void loadInterviews()
    } catch {
      toast.error("Could not save feedback.")
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/recruiter/interviews?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setInterviews((prev) => prev.filter((iv) => iv.id !== id))
      toast.success("Interview record removed.")
    } catch {
      toast.error("Could not remove interview.")
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Interviews"
        description="Schedule job-linked rounds, prevent duplicate or overlapping bookings, and maintain an audit trail synchronized with your applicant pipeline."
        meta={
          <span>
            {interviews.filter((i) => i.status === "scheduled" || i.status === "rescheduled").length} upcoming ·{" "}
            {interviews.filter((i) => i.status === "completed").length} completed ·{" "}
            {interviews.filter((i) => i.status === "completed" && !i.feedback).length} pending feedback
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadInterviews()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setFormError(null)
                setCreateOpen(true)
              }}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Schedule Interview
            </Button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {["all", "scheduled", "rescheduled", "completed", "cancelled"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                statusFilter === st
                  ? "border-[#6D28D9] bg-[#6D28D9] text-[#ffffff]"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            placeholder="Search candidate, job, or round..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 bg-card text-xs"
          />
        </div>
      </div>

      {/* Interviews table */}
      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg bg-muted/60 animate-pulse" />)}
          </div>
        ) : filteredInterviews.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <CalendarDays className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {interviews.length === 0 ? "No interviews scheduled yet" : "No interviews match your filter"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Select a published job posting and eligible applicant to schedule a linked interview round.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="text-xs font-semibold">Candidate</TableHead>
                <TableHead className="text-xs font-semibold">Job &amp; Round</TableHead>
                <TableHead className="text-xs font-semibold">Schedule &amp; Mode</TableHead>
                <TableHead className="text-xs font-semibold">Interviewer</TableHead>
                <TableHead className="text-xs font-semibold">Status</TableHead>
                <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredInterviews.map((iv) => (
                <TableRow key={iv.id}>
                  <TableCell>
                    <p className="font-medium text-sm text-foreground">{iv.candidateName}</p>
                    <p className="text-xs text-muted-foreground">{iv.candidateEmail || "Not recorded"}</p>
                  </TableCell>
                  <TableCell>
                    <p className="text-sm text-foreground">{iv.jobTitle}</p>
                    <p className="text-xs text-muted-foreground">{iv.roundType}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    <p className="font-medium text-foreground">
                      {formatRecruiterDate(iv.scheduledAt)}
                    </p>
                    <p className="inline-flex items-center gap-1 mt-0.5">
                      {iv.mode === "On Campus" || iv.mode === "In Person" ? (
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Video className="h-3 w-3" aria-hidden="true" />
                      )}
                      {iv.mode} · {iv.durationMinutes} min · {iv.timezone}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs text-foreground">{iv.interviewer || "Unassigned"}</TableCell>
                  <TableCell><StatusBadge status={iv.status} /></TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                      {iv.meetingLink && (
                        <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1">
                          <a href={iv.meetingLink} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3 w-3" aria-hidden="true" /> Join
                          </a>
                        </Button>
                      )}
                      {(iv.status === "scheduled" || iv.status === "rescheduled") && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1"
                            onClick={() => {
                              setRescheduleTarget(iv)
                              setRescheduleAt(iv.scheduledAt ? iv.scheduledAt.slice(0, 16) : "")
                              setRescheduleNote("")
                              setRescheduleError(null)
                            }}
                          >
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" /> Reschedule
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1 text-rose-600 hover:text-rose-700"
                            onClick={() => {
                              setCancelTarget(iv)
                              setCancelReason("")
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Cancel
                          </Button>
                        </>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => {
                          setFeedbackTarget(iv)
                          setFeedbackText(iv.feedback || "")
                        }}
                      >
                        {iv.feedback ? "Feedback" : "Evaluate"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`View history for ${iv.candidateName}`}
                        onClick={() => setHistoryTarget(iv)}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDelete(iv.id)}
                        aria-label={`Delete interview for ${iv.candidateName}`}
                        className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Data-connected Schedule Interview Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="w-[94vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Schedule Interview</DialogTitle>
            <DialogDescription>
              Select an existing job posting and linked applicant to prevent disconnected or duplicate interview records.
            </DialogDescription>
          </DialogHeader>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-foreground">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {jobs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center space-y-2">
              <p className="text-sm font-medium text-foreground">No job postings available</p>
              <p className="text-xs text-muted-foreground">
                Publish a job posting first so interviews remain linked to an active role and applicant record.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-2">
                <Link href="/recruiter/jobs">Go to Job Postings</Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 py-2 sm:grid-cols-2">
              {/* Step 1: Select Job Posting */}
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-medium">1. Job Posting *</Label>
                <Select value={form.jobId} onValueChange={handleSelectJob}>
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Choose an existing job posting..." />
                  </SelectTrigger>
                  <SelectContent>
                    {jobs.map((j) => (
                      <SelectItem key={j.id} value={j.id} className="text-xs">
                        {j.title} ({j.status})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Step 2: Select Applicant for that Job */}
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-xs font-medium">2. Applicant for Selected Job *</Label>
                {!form.jobId ? (
                  <p className="rounded-lg border border-dashed border-border bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
                    Select a job posting above to load eligible applicants.
                  </p>
                ) : applicantsForSelectedJob.length === 0 && !candidateFilter ? (
                  <div className="rounded-lg border border-dashed border-border bg-muted/20 px-4 py-4 text-xs text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground">No eligible applicants for this job yet.</p>
                    <p>
                      Once students apply to <strong>{form.jobTitle}</strong>, they will appear here and automatically link their application ID.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <Input
                        value={candidateFilter}
                        onChange={(e) => setCandidateFilter(e.target.value)}
                        placeholder="Filter applicants by name, email, or institution..."
                        className="pl-8 h-8 text-xs"
                      />
                    </div>
                    <Select value={form.applicationId} onValueChange={handleSelectApplicant}>
                      <SelectTrigger className="text-xs">
                        <SelectValue placeholder="Choose an applicant..." />
                      </SelectTrigger>
                      <SelectContent>
                        {applicantsForSelectedJob.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-muted-foreground">No matching applicants.</div>
                        ) : (
                          applicantsForSelectedJob.map((a) => (
                            <SelectItem key={a.id} value={a.id} className="text-xs">
                              {a.candidateName} — {a.college} ({a.stage})
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    {form.candidateId && (
                      <div className="rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs flex flex-wrap gap-x-4 gap-y-1">
                        <span><strong>Candidate:</strong> {form.candidateName}</span>
                        <span><strong>Email:</strong> {form.candidateEmail || "Not recorded"}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Round & Mode */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Interview Round *</Label>
                <Select value={form.roundType} onValueChange={(v) => setForm((f) => ({ ...f, roundType: v }))}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INTERVIEW_ROUND_TYPES.map((r) => (
                      <SelectItem key={r} value={r} className="text-xs">{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Interview Mode</Label>
                <Select value={form.mode} onValueChange={(v) => setForm((f) => ({ ...f, mode: v }))}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Video" className="text-xs">Video Call</SelectItem>
                    <SelectItem value="Phone" className="text-xs">Phone</SelectItem>
                    <SelectItem value="On Campus" className="text-xs">On Campus</SelectItem>
                    <SelectItem value="In Person" className="text-xs">In Person (Office)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Date, Time Zone, Duration */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Date &amp; Time *</Label>
                <Input
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                  className="text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Time Zone</Label>
                  <Select value={form.timezone} onValueChange={(v) => setForm((f) => ({ ...f, timezone: v }))}>
                    <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {INTERVIEW_TIMEZONES.map((tz) => (
                        <SelectItem key={tz} value={tz} className="text-xs">{tz}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Duration (min)</Label>
                  <Input
                    type="number"
                    min={15}
                    max={480}
                    value={form.durationMinutes}
                    onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))}
                    className="text-xs"
                  />
                </div>
              </div>

              {/* Interviewer & Link/Venue */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Assigned Interviewer</Label>
                <Input
                  placeholder="Name or panel"
                  value={form.interviewer}
                  onChange={(e) => setForm((f) => ({ ...f, interviewer: e.target.value }))}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {form.mode === "On Campus" || form.mode === "In Person"
                    ? "Physical Venue"
                    : "Meeting Link (https://)"}
                </Label>
                {form.mode === "On Campus" || form.mode === "In Person" ? (
                  <Input
                    placeholder="Building, room, or campus seminar hall"
                    value={form.venue}
                    onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
                    className="text-xs"
                  />
                ) : (
                  <Input
                    placeholder="https://meet.google.com/..."
                    value={form.meetingLink}
                    onChange={(e) => setForm((f) => ({ ...f, meetingLink: e.target.value }))}
                    className="text-xs"
                  />
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-medium">Candidate Instructions</Label>
                <Textarea
                  rows={2}
                  placeholder="Topics to prepare, IDE setup, documents to bring..."
                  value={form.instructions}
                  onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs font-medium">Internal Recruiter Notes</Label>
                <Textarea
                  rows={2}
                  placeholder="Visible only to the hiring team..."
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Close</Button>
            {jobs.length > 0 && (
              <Button
                onClick={() => void handleCreate()}
                disabled={saving || !form.applicationId}
                className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Schedule Round
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Reschedule Dialog */}
      <Dialog open={Boolean(rescheduleTarget)} onOpenChange={(o) => !o && setRescheduleTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reschedule Interview</DialogTitle>
            <DialogDescription>
              {rescheduleTarget?.candidateName} · {rescheduleTarget?.roundType} ({rescheduleTarget?.jobTitle})
            </DialogDescription>
          </DialogHeader>
          {rescheduleError && (
            <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-foreground">
              {rescheduleError}
            </div>
          )}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">New Date &amp; Time *</Label>
              <Input type="datetime-local" value={rescheduleAt} onChange={(e) => setRescheduleAt(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Reason / Note</Label>
              <Textarea rows={2} value={rescheduleNote} onChange={(e) => setRescheduleNote(e.target.value)} placeholder="Optional note added to status history" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button onClick={() => void handleReschedule()} disabled={rescheduling} className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              {rescheduling && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Save New Time
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Interview</DialogTitle>
            <DialogDescription>
              Confirm cancelling {cancelTarget?.roundType} for {cancelTarget?.candidateName}. This records an audit entry and does not reject the candidate.
            </DialogDescription>
          </DialogHeader>
          <Textarea rows={2} placeholder="Cancellation reason (optional)..." value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep Interview</Button>
            <Button variant="destructive" onClick={() => void handleCancelConfirm()}>Cancel Interview</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Status History Dialog */}
      <Dialog open={Boolean(historyTarget)} onOpenChange={(o) => !o && setHistoryTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Interview Status History</DialogTitle>
            <DialogDescription>
              {historyTarget?.candidateName} · {historyTarget?.roundType}
            </DialogDescription>
          </DialogHeader>
          {historyTarget?.statusHistory?.length ? (
            <ul className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {historyTarget.statusHistory.map((h, idx) => (
                <li key={idx} className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={h.status} />
                    <span className="text-muted-foreground">{formatRecruiterDate(h.at)}</span>
                  </div>
                  {h.note && <p className="text-foreground">{h.note}</p>}
                  {h.by && <p className="text-muted-foreground">Updated by {h.by}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground py-4 text-center">No status history recorded yet.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Evaluation Feedback Dialog */}
      <Dialog open={Boolean(feedbackTarget)} onOpenChange={(o) => !o && setFeedbackTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Evaluation Feedback</DialogTitle>
            <DialogDescription>
              {feedbackTarget?.candidateName} · {feedbackTarget?.roundType} ({feedbackTarget?.jobTitle})
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Saving feedback marks this round complete. Hiring decisions remain under human recruiter control in the Applicant Pipeline.
          </p>
          <Textarea
            rows={4}
            placeholder="Record technical observations, communication clarity, strengths, and recommended next step..."
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFeedbackTarget(null)}>Close</Button>
            <Button onClick={() => void handleSaveFeedback()} className="bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              Save Feedback
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
