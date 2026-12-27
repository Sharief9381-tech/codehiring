"use client"

import { useState, useEffect, useCallback } from "react"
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
import { Plus, CalendarDays, Video, Trash2, RefreshCw, Loader2, ExternalLink } from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { formatRecruiterDate } from "@/shared/recruiter-utils"

interface Interview {
  id: string
  candidateName: string
  candidateEmail: string
  jobTitle: string
  mode: string
  interviewer: string
  meetingLink: string
  scheduledAt: string
  durationMinutes: number
  status: string
  notes: string
  feedback: string
}

const EMPTY_FORM = {
  candidateName: "",
  candidateEmail: "",
  jobTitle: "",
  mode: "Video",
  interviewer: "",
  meetingLink: "",
  scheduledAt: "",
  durationMinutes: "60",
  notes: "",
}

export function InterviewsClient() {
  const [interviews, setInterviews] = useState<Interview[]>([])
  const [candidateOptions, setCandidateOptions] = useState<Array<{ key: string; name: string; email: string; jobTitle: string; source: string }>>([])
  const [jobOptions, setJobOptions] = useState<Array<{ id: string; title: string }>>([])
  const [manualCandidate, setManualCandidate] = useState(false)
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState("all")
  const [createOpen, setCreateOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [feedbackTarget, setFeedbackTarget] = useState<Interview | null>(null)
  const [feedbackText, setFeedbackText] = useState("")

  const loadInterviews = useCallback(async () => {
    setLoading(true)
    try {
      const [intRes, pipeRes, jobRes, poolRes] = await Promise.all([
        fetch("/api/recruiter/interviews", { cache: "no-store" }),
        fetch("/api/recruiter/pipeline", { cache: "no-store" }).catch(() => null),
        fetch("/api/recruiter/jobs", { cache: "no-store" }).catch(() => null),
        fetch("/api/recruiter/shortlists", { cache: "no-store" }).catch(() => null),
      ])
      if (intRes.ok) setInterviews((await intRes.json()).interviews ?? [])
      const opts: Array<{ key: string; name: string; email: string; jobTitle: string; source: string }> = []
      const seen = new Set<string>()
      if (pipeRes && pipeRes.ok) {
        const pj = await pipeRes.json().catch(() => null)
        for (const it of pj?.items ?? []) {
          const k = `app:${it.id}`
          if (!seen.has(k)) {
            seen.add(k)
            opts.push({ key: k, name: it.candidateName, email: it.email || "", jobTitle: it.jobTitle || "", source: "Application" })
          }
        }
      }
      if (poolRes && poolRes.ok) {
        const sj = await poolRes.json().catch(() => null)
        for (const pool of sj?.shortlists ?? []) {
          for (const c of pool?.candidates ?? []) {
            const k = `pool:${c.studentId}`
            if (!seen.has(k)) {
              seen.add(k)
              opts.push({ key: k, name: c.name, email: "", jobTitle: pool.name || "", source: "Talent Pool" })
            }
          }
        }
      }
      setCandidateOptions(opts)
      if (jobRes && jobRes.ok) {
        const jj = await jobRes.json().catch(() => null)
        setJobOptions((jj?.jobs ?? []).map((j: any) => ({ id: j._id, title: j.title })))
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInterviews()
  }, [loadInterviews])

  const activeList = interviews
  const filtered = activeList.filter((i) => statusFilter === "all" || i.status === statusFilter)

  const handleCreate = async () => {
    if (!form.candidateName.trim() || !form.jobTitle.trim() || !form.scheduledAt) {
      toast.error("Candidate name, job role, and schedule date/time are required.")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, durationMinutes: Number(form.durationMinutes) || 60 }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Interview scheduled.")
      setCreateOpen(false)
      setForm(EMPTY_FORM)
      void loadInterviews()
    } catch {
      toast.error("Could not schedule interview.")
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateStatus = async (id: string, status: string) => {
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) throw new Error("Failed")
      setInterviews((prev) => prev.map((iv) => (iv.id === id ? { ...iv, status } : iv)))
      toast.success(`Interview marked ${status}.`)
    } catch {
      toast.error("Could not update interview.")
    }
  }

  const handleSaveFeedback = async () => {
    if (!feedbackTarget) return
    try {
      const res = await fetch("/api/recruiter/interviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: feedbackTarget.id, feedback: feedbackText.trim(), status: "completed" }),
      })
      if (!res.ok) throw new Error("Failed")
      setInterviews((prev) =>
        prev.map((iv) =>
          iv.id === feedbackTarget.id ? { ...iv, feedback: feedbackText.trim(), status: "completed" } : iv,
        ),
      )
      toast.success("Evaluation feedback saved.")
      setFeedbackTarget(null)
      setFeedbackText("")
    } catch {
      toast.error("Could not save feedback.")
    }
  }

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/recruiter/interviews?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      setInterviews((prev) => prev.filter((iv) => iv.id !== id))
      toast.success("Interview removed.")
    } catch {
      toast.error("Could not remove interview.")
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Interviews"
        description="Schedule candidate rounds, assign interviewers, share meeting links, and record structured evaluation feedback."
        meta={
          <span>
            {activeList.filter((i) => i.status === "scheduled").length} scheduled ·{" "}
            {activeList.filter((i) => i.status === "completed").length} completed ·{" "}
            {activeList.filter((i) => i.status === "completed" && !i.feedback).length} pending feedback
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
              onClick={() => setCreateOpen(true)}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Schedule Interview
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {["all", "scheduled", "completed", "rescheduled", "cancelled"].map((st) => (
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

      <div className="rounded-xl border border-border bg-card overflow-x-auto">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-lg bg-muted/60 animate-pulse" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <CalendarDays className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No interviews scheduled yet</p>
            <p className="text-xs text-muted-foreground">Schedule technical or HR rounds to keep your team aligned.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="text-xs font-semibold">Candidate</TableHead>
                <TableHead className="text-xs font-semibold">Job Role</TableHead>
                <TableHead className="text-xs font-semibold">Date &amp; Mode</TableHead>
                <TableHead className="text-xs font-semibold">Interviewer</TableHead>
                <TableHead className="text-xs font-semibold">Status</TableHead>
                <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((iv) => (
                <TableRow key={iv.id}>
                  <TableCell>
                    <p className="font-medium text-sm text-foreground">{iv.candidateName}</p>
                    <p className="text-xs text-muted-foreground">{iv.candidateEmail || "—"}</p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{iv.jobTitle}</TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    <p className="font-medium text-foreground">{formatRecruiterDate(iv.scheduledAt)}</p>
                    <p className="inline-flex items-center gap-1">
                      <Video className="h-3 w-3" aria-hidden="true" /> {iv.mode} · {iv.durationMinutes} min
                    </p>
                  </TableCell>
                  <TableCell className="text-xs text-foreground">{iv.interviewer || "Unassigned"}</TableCell>
                  <TableCell>
                    <Select value={iv.status} onValueChange={(v) => void handleUpdateStatus(iv.id, v)}>
                      <SelectTrigger className="h-8 w-[130px] text-xs"><StatusBadge status={iv.status} /></SelectTrigger>
                      <SelectContent>
                        {["scheduled", "completed", "rescheduled", "cancelled"].map((st) => (
                          <SelectItem key={st} value={st} className="text-xs capitalize">{st}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      {iv.meetingLink && (
                        <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1">
                          <a href={iv.meetingLink} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3 w-3" aria-hidden="true" /> Join
                          </a>
                        </Button>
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
                        {iv.feedback ? "View Feedback" : "Add Feedback"}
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

      {/* Schedule Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule Interview</DialogTitle>
            <DialogDescription>Record interview logistics and meeting details for your hiring panel.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 sm:grid-cols-2">
            {candidateOptions.length > 0 && !manualCandidate && (
              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium">Select Candidate &amp; Application *</Label>
                  <button
                    type="button"
                    onClick={() => setManualCandidate(true)}
                    className="text-xs text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Enter manually
                  </button>
                </div>
                <Select
                  onValueChange={(key) => {
                    const found = candidateOptions.find((o) => o.key === key)
                    if (found) {
                      setForm((f) => ({
                        ...f,
                        candidateName: found.name,
                        candidateEmail: found.email || f.candidateEmail,
                        jobTitle: found.jobTitle || f.jobTitle,
                      }))
                    }
                  }}
                >
                  <SelectTrigger className="text-xs">
                    <SelectValue placeholder="Choose from applicants or talent pools..." />
                  </SelectTrigger>
                  <SelectContent>
                    {candidateOptions.map((o) => (
                      <SelectItem key={o.key} value={o.key} className="text-xs">
                        {o.name} — {o.jobTitle || o.source} ({o.source})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium">Candidate Name *</Label>
                {candidateOptions.length > 0 && manualCandidate && (
                  <button
                    type="button"
                    onClick={() => setManualCandidate(false)}
                    className="text-xs text-violet-700 dark:text-violet-400 hover:underline"
                  >
                    Pick existing
                  </button>
                )}
              </div>
              <Input value={form.candidateName} onChange={(e) => setForm((f) => ({ ...f, candidateName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Candidate Email</Label>
              <Input type="email" value={form.candidateEmail} onChange={(e) => setForm((f) => ({ ...f, candidateEmail: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Job Role *</Label>
              {jobOptions.length > 0 && !manualCandidate ? (
                <Select value={form.jobTitle} onValueChange={(v) => setForm((f) => ({ ...f, jobTitle: v }))}>
                  <SelectTrigger className="text-xs"><SelectValue placeholder="Select an existing job posting..." /></SelectTrigger>
                  <SelectContent>
                    {jobOptions.map((j) => (
                      <SelectItem key={j.id} value={j.title} className="text-xs">{j.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={form.jobTitle} onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))} />
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Date &amp; Time *</Label>
              <Input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Interview Mode</Label>
              <Select value={form.mode} onValueChange={(v) => setForm((f) => ({ ...f, mode: v }))}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Video">Video Call</SelectItem>
                  <SelectItem value="Technical Panel">Technical Panel</SelectItem>
                  <SelectItem value="HR Round">HR Round</SelectItem>
                  <SelectItem value="On Campus">On Campus</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Assigned Interviewer</Label>
              <Input value={form.interviewer} onChange={(e) => setForm((f) => ({ ...f, interviewer: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Duration (min)</Label>
              <Input type="number" min={15} value={form.durationMinutes} onChange={(e) => setForm((f) => ({ ...f, durationMinutes: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Meeting Link (https://)</Label>
              <Input value={form.meetingLink} onChange={(e) => setForm((f) => ({ ...f, meetingLink: e.target.value }))} placeholder="https://meet.google.com/..." />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Interviewer Notes</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving} className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Schedule
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Evaluation Feedback Dialog */}
      <Dialog open={Boolean(feedbackTarget)} onOpenChange={(o) => !o && setFeedbackTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Evaluation Feedback</DialogTitle>
            <DialogDescription>{feedbackTarget?.candidateName} · {feedbackTarget?.jobTitle}</DialogDescription>
          </DialogHeader>
          <Textarea rows={4} placeholder="Record strengths, technical readiness, communication, and hiring recommendation..." value={feedbackText} onChange={(e) => setFeedbackText(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFeedbackTarget(null)}>Close</Button>
            <Button onClick={handleSaveFeedback} className="bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              Save Feedback
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
