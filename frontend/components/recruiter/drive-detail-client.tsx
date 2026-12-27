"use client"

import { useEffect, useState, useCallback } from "react"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { toast } from "sonner"
import {
  Users,
  FileText,
  Calendar,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Mail,
  ArrowRight,
  Briefcase,
  Building2,
  MapPin,
  XCircle,
  BarChart3,
  History,
  Award,
} from "lucide-react"
import {
  DRIVE_STATUS_OPTIONS,
  getDriveStatusMeta,
  normalizeDriveStatus,
  formatRecruiterDate,
} from "@/shared/recruiter-utils"

const TABS = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "institutions", label: "Institutions", icon: Building2 },
  { id: "applicants", label: "Applicants", icon: Users },
  { id: "assessments", label: "Assessments", icon: FileText },
  { id: "interviews", label: "Interviews", icon: Calendar },
  { id: "offers", label: "Offers", icon: Award },
  { id: "history", label: "Activity History", icon: History },
] as const

type TabId = (typeof TABS)[number]["id"]

export function DriveDetailClient({ driveId }: { driveId: string }) {
  const [drive, setDrive] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<TabId>("overview")
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const fetchDrive = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/drives/${driveId}`, { cache: "no-store" })
      if (res.ok) {
        const d = await res.json()
        setDrive(d.drive)
      }
    } finally {
      setLoading(false)
    }
  }, [driveId])

  useEffect(() => {
    void fetchDrive()
  }, [fetchDrive])

  const changeDriveStatus = async (status: string) => {
    setUpdatingStatus(true)
    try {
      const res = await fetch(`/api/drives/${driveId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note: `Stage changed to ${getDriveStatusMeta(status).label}` }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(`Drive status updated to ${getDriveStatusMeta(status).label}.`)
      void fetchDrive()
    } catch {
      toast.error("Failed to update drive status.")
    } finally {
      setUpdatingStatus(false)
    }
  }

  const updateApplicant = async (studentId: string, status: string) => {
    try {
      const res = await fetch(`/api/drives/${driveId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicantUpdate: { studentId, status } }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(`Applicant updated to ${status.replace("_", " ")}.`)
      void fetchDrive()
    } catch {
      toast.error("Failed to update applicant.")
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    )
  }

  if (!drive) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card py-20 text-center text-sm text-muted-foreground">
        Hiring drive not found.
      </div>
    )
  }

  const statusMeta = getDriveStatusMeta(drive.status)
  const applicants: any[] = Array.isArray(drive.applicants) ? drive.applicants : []
  const offerCandidates = applicants.filter((a) => a.status === "offer_sent" || a.status === "hired")
  const institutions: string[] = Array.from(
    new Set([
      ...(drive.eligibility?.collegeCodes ?? []),
      ...applicants.map((a) => a.college).filter(Boolean),
    ]),
  )

  return (
    <div className="space-y-6 pb-10">
      {/* Header Summary Card */}
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl border border-border bg-muted/40 flex items-center justify-center shrink-0">
              <Building2 className="h-6 w-6 text-foreground" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-foreground">{drive.title}</h1>
                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                  {statusMeta.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" aria-hidden="true" />{drive.type}</span>
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{drive.location}</span>
                <span>Compensation: {drive.salary || "Not disclosed"}</span>
                <span>{drive.openPositions ?? 1} open position{(drive.openPositions ?? 1) === 1 ? "" : "s"}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Select
              value={normalizeDriveStatus(drive.status)}
              onValueChange={(v) => void changeDriveStatus(v)}
              disabled={updatingStatus}
            >
              <SelectTrigger className="h-9 w-[180px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DRIVE_STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-border text-xs">
          <div>
            <p className="text-muted-foreground">Applications</p>
            <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">{drive.applicationCount ?? applicants.length}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Shortlisted</p>
            <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">{drive.shortlistedCount ?? applicants.filter((a) => a.status === "shortlisted").length}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Offers / Hired</p>
            <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">{offerCandidates.length}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Application Deadline</p>
            <p className="text-sm font-semibold text-foreground mt-1">
              {drive.applicationDeadline ? formatRecruiterDate(drive.applicationDeadline) : "Not set"}
            </p>
          </div>
        </div>
      </div>

      {/* 7 Dedicated Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-border pb-px">
        {TABS.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-medium transition-colors border-b-2 -mb-px ${
                active
                  ? "border-[#6D28D9] text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 space-y-2">
            <h2 className="text-sm font-semibold text-foreground">Role &amp; Drive Description</h2>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">{drive.description}</p>
          </div>
          {drive.selectionProcess?.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Selection Process</h2>
              <div className="flex items-center gap-2 flex-wrap">
                {drive.selectionProcess.map((step: string, i: number) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="rounded-md border border-border bg-muted/40 px-3 py-1 text-xs font-medium text-foreground">{step}</span>
                    {i < drive.selectionProcess.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
                  </div>
                ))}
              </div>
            </div>
          )}
          {drive.eligibility && (
            <div className="rounded-xl border border-border bg-card p-5 space-y-2 text-xs sm:text-sm">
              <h2 className="text-sm font-semibold text-foreground mb-2">Eligibility Criteria</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <span><strong className="text-muted-foreground">Batches:</strong> {drive.eligibility.graduationYears?.join(", ") || "All"}</span>
                <span><strong className="text-muted-foreground">Departments:</strong> {drive.eligibility.branches?.join(", ") || "All"}</span>
                <span><strong className="text-muted-foreground">Degrees:</strong> {drive.eligibility.degrees?.join(", ") || "All"}</span>
                <span><strong className="text-muted-foreground">Min CGPA:</strong> {drive.eligibility.minCGPA ?? "Not specified"}</span>
              </div>
              {drive.eligibility.requiredSkills?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {drive.eligibility.requiredSkills.map((sk: string) => (
                    <span key={sk} className="rounded-md border border-border bg-muted/30 px-2 py-0.5 text-xs">{sk}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* INSTITUTIONS */}
      {activeTab === "institutions" && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Participating Institutions ({institutions.length})</h2>
          {institutions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
              Open to all eligible institutions on CodeHiring. Specify college codes when editing eligibility to restrict scope.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {institutions.map((inst) => {
                const count = applicants.filter((a) => a.college === inst).length
                return (
                  <div key={inst} className="rounded-lg border border-border bg-muted/15 p-4">
                    <p className="font-semibold text-sm text-foreground">{inst}</p>
                    <p className="text-xs text-muted-foreground mt-1 tabular-nums">{count} applicant{count === 1 ? "" : "s"}</p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* APPLICANTS */}
      {activeTab === "applicants" && (
        <div className="space-y-3">
          {applicants.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center space-y-1">
              <Users className="h-9 w-9 mx-auto text-muted-foreground/45" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No applications yet</p>
              <p className="text-xs text-muted-foreground">Eligible students from participating colleges will appear here when they apply.</p>
            </div>
          ) : (
            applicants.map((a) => (
              <div key={a.studentId} className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm text-foreground">{a.name}</p>
                    <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium capitalize">
                      {String(a.status || "applied").replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {[a.college, a.branch, a.graduationYear].filter(Boolean).join(" · ") || "Institution not recorded"}
                  </p>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span>Problems solved: {a.totalProblems != null ? a.totalProblems : "Not Available"}</span>
                    {a.assessmentScore != null && <span>Assessment score: {a.assessmentScore}%</span>}
                    {a.interviewStage && <span>Stage: {a.interviewStage}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => void updateApplicant(a.studentId, "shortlisted")}>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Shortlist
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => void updateApplicant(a.studentId, "offer_sent")}>
                    <Award className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" /> Extend Offer
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1 text-rose-600" onClick={() => void updateApplicant(a.studentId, "rejected")}>
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Reject
                  </Button>
                  {a.email && (
                    <a href={`mailto:${a.email}`} aria-label={`Email ${a.name}`} className="rounded-md border border-border p-1.5 text-muted-foreground hover:text-foreground">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ASSESSMENTS */}
      {activeTab === "assessments" && <AssessmentTab driveId={driveId} drive={drive} onRefresh={fetchDrive} />}

      {/* INTERVIEWS */}
      {activeTab === "interviews" && <DriveInterviewTab driveId={driveId} candidates={applicants} />}

      {/* OFFERS */}
      {activeTab === "offers" && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Offers &amp; Final Selections ({offerCandidates.length})</h2>
          {offerCandidates.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
              No offers extended yet. Move candidates to Offer Sent from the Applicants tab to track offer outcomes.
            </div>
          ) : (
            <div className="space-y-2.5">
              {offerCandidates.map((a) => (
                <div key={a.studentId} className="rounded-lg border border-border bg-muted/15 p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-sm text-foreground">{a.name}</p>
                    <p className="text-xs text-muted-foreground">{[a.college, a.branch].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium capitalize">
                      {String(a.status).replace("_", " ")}
                    </span>
                    {a.status === "offer_sent" && (
                      <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => void updateApplicant(a.studentId, "hired")}>
                        Mark Hired
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACTIVITY HISTORY */}
      {activeTab === "history" && (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Drive Activity History</h2>
          {!drive.statusHistory || drive.statusHistory.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">No status transitions recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {drive.statusHistory.map((h: any, idx: number) => (
                <li key={idx} className="rounded-lg border border-border bg-muted/20 p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${getDriveStatusMeta(h.status).className}`}>
                      {getDriveStatusMeta(h.status).label}
                    </span>
                    <span className="text-muted-foreground">{formatRecruiterDate(h.at)}</span>
                  </div>
                  {h.note && <p className="text-foreground">{h.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function AssessmentTab({ driveId, drive, onRefresh }: { driveId: string; drive: any; onRefresh: () => void }) {
  const [assessment, setAssessment] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ title: "", totalTime: "90", passingScore: "60" })

  useEffect(() => {
    fetch(`/api/drives/${driveId}/assessment`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.assessment) setAssessment(d.assessment) })
      .finally(() => setLoading(false))
  }, [driveId])

  const createAssessment = async () => {
    setCreating(true)
    try {
      const res = await fetch(`/api/drives/${driveId}/assessment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title || `${drive.title} Assessment`,
          totalTime: parseInt(form.totalTime, 10) || 90,
          passingScore: parseInt(form.passingScore, 10) || 60,
          sections: [
            { name: "Aptitude", type: "aptitude", timeLimit: 20, questions: [] },
            { name: "Technical MCQ", type: "mcq", timeLimit: 25, questions: [] },
            { name: "Coding", type: "coding", timeLimit: 45, questions: [] },
          ],
        }),
      })
      if (!res.ok) throw new Error("Failed")
      const d = await res.json()
      setAssessment(d.assessment)
      toast.success("Assessment created.")
      onRefresh()
    } catch {
      toast.error("Failed to create assessment.")
    } finally {
      setCreating(false)
    }
  }

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>

  if (!assessment) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-8 space-y-4">
        <div className="text-center space-y-1">
          <FileText className="h-10 w-10 mx-auto text-muted-foreground/40" aria-hidden="true" />
          <p className="text-sm font-semibold text-foreground">No assessment configured</p>
          <p className="text-xs text-muted-foreground">Create an assessment linked to this drive to track candidate rounds.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 max-w-2xl mx-auto">
          <Input placeholder="Assessment title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="text-xs" />
          <Input type="number" placeholder="Duration (min)" value={form.totalTime} onChange={(e) => setForm((f) => ({ ...f, totalTime: e.target.value }))} className="text-xs" />
          <Input type="number" placeholder="Passing %" value={form.passingScore} onChange={(e) => setForm((f) => ({ ...f, passingScore: e.target.value }))} className="text-xs" />
        </div>
        <div className="flex justify-center">
          <Button onClick={() => void createAssessment()} disabled={creating} size="sm" className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
            {creating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Create Assessment
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{assessment.title}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{assessment.totalTime} min · {assessment.passingScore}% passing score</p>
        </div>
        <span className="rounded-md border border-border bg-muted/40 px-2.5 py-0.5 text-xs font-medium capitalize">{assessment.status}</span>
      </div>
      <div className="space-y-2">
        {(assessment.sections ?? []).map((s: any, i: number) => (
          <div key={i} className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-3 text-xs">
            <span className="font-medium text-foreground">{i + 1}. {s.name}</span>
            <span className="text-muted-foreground">{s.timeLimit} min · {s.questions?.length ?? 0} questions</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function DriveInterviewTab({ driveId, candidates }: { driveId: string; candidates: any[] }) {
  const [interviews, setInterviews] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [scheduling, setScheduling] = useState(false)
  const [form, setForm] = useState({ studentId: "", scheduledAt: "", type: "Technical interview", durationMinutes: "45", meetLink: "", interviewerName: "" })

  const load = useCallback(() => {
    setLoading(true)
    fetch(`/api/drives/${driveId}/interview`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { interviews: [] }))
      .then((d) => setInterviews(d.interviews ?? []))
      .finally(() => setLoading(false))
  }, [driveId])

  useEffect(() => { load() }, [load])

  const schedule = async () => {
    if (!form.studentId || !form.scheduledAt) {
      toast.error("Select an applicant and schedule time.")
      return
    }
    setScheduling(true)
    try {
      const candidate = candidates.find((c) => c.studentId === form.studentId)
      const res = await fetch(`/api/drives/${driveId}/interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: form.studentId,
          studentName: candidate?.name,
          studentEmail: candidate?.email,
          scheduledAt: form.scheduledAt,
          durationMinutes: parseInt(form.durationMinutes, 10) || 45,
          type: form.type,
          meetLink: form.meetLink,
          interviewerName: form.interviewerName,
        }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Interview scheduled.")
      setForm({ studentId: "", scheduledAt: "", type: "Technical interview", durationMinutes: "45", meetLink: "", interviewerName: "" })
      load()
    } catch {
      toast.error("Could not schedule interview.")
    } finally {
      setScheduling(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Schedule Drive Interview</h2>
        {candidates.length === 0 ? (
          <p className="text-xs text-muted-foreground">No applicants available yet for this drive.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
              value={form.studentId}
              onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}
            >
              <option value="">Select applicant</option>
              {candidates.map((c) => <option key={c.studentId} value={c.studentId}>{c.name}</option>)}
            </select>
            <Input type="datetime-local" value={form.scheduledAt} onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))} className="h-9 text-xs" />
            <Input placeholder="Interviewer name" value={form.interviewerName} onChange={(e) => setForm((f) => ({ ...f, interviewerName: e.target.value }))} className="h-9 text-xs" />
            <Input placeholder="Meeting link (https://)" value={form.meetLink} onChange={(e) => setForm((f) => ({ ...f, meetLink: e.target.value }))} className="h-9 text-xs sm:col-span-2" />
            <Button onClick={() => void schedule()} disabled={scheduling} size="sm" className="h-9 gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              {scheduling && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />} Schedule
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : interviews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center text-xs text-muted-foreground">No drive interviews scheduled yet.</div>
      ) : (
        <div className="space-y-2.5">
          {interviews.map((iv, i) => (
            <div key={iv._id || i} className="rounded-xl border border-border bg-card p-4 flex items-center justify-between gap-4 text-xs">
              <div>
                <p className="font-semibold text-sm text-foreground">{iv.studentName}</p>
                <p className="text-muted-foreground">{iv.type} · {formatRecruiterDate(iv.scheduledAt)}</p>
                {iv.meetLink && (
                  <a href={iv.meetLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400 hover:underline mt-0.5">
                    <ExternalLink className="h-3 w-3" aria-hidden="true" /> Join link
                  </a>
                )}
              </div>
              <span className="rounded-md border border-border bg-muted/40 px-2.5 py-0.5 font-medium capitalize">{iv.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
