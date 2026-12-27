"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Textarea } from "@/frontend/components/ui/textarea"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import { toast } from "sonner"
import {
  Search,
  RefreshCw,
  LayoutGrid,
  List,
  GitBranch,
  History,
  Download,
  AlertCircle,
} from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import {
  ATS_STAGES,
  ATS_STAGE_BAR_COLORS,
  downloadRecruiterCsv,
  formatRecruiterDate,
} from "@/shared/recruiter-utils"

interface PipelineItem {
  id: string
  jobId: string
  jobTitle: string
  studentId: string
  candidateName: string
  email?: string
  college: string
  branch: string
  stage: string
  appliedAt: string
  assignedTo: string
  notes?: string
  history: Array<{ stage: string; note?: string; changedBy: string; changedAt: string }>
}

const BOARD_STAGES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Assessment",
  "Technical Interview",
  "HR Interview",
  "Offer Issued",
  "Offer Accepted",
  "Rejected",
]

export function ApplicantPipelineClient() {
  const [items, setItems] = useState<PipelineItem[]>([])
  const [jobs, setJobs] = useState<Array<{ id: string; title: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [jobFilter, setJobFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [view, setView] = useState<"kanban" | "table">("kanban")
  const [inspect, setInspect] = useState<PipelineItem | null>(null)
  const [pendingMove, setPendingMove] = useState<{ item: PipelineItem; nextStage: string } | null>(null)
  const [moveNote, setMoveNote] = useState("")
  const [updating, setUpdating] = useState(false)

  const loadPipeline = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/recruiter/pipeline?jobId=${encodeURIComponent(jobFilter)}`, { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setItems(Array.isArray(json.items) ? json.items : [])
      setJobs(Array.isArray(json.jobs) ? json.jobs : [])
    } catch {
      setError("Could not load applicant pipeline. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [jobFilter])

  useEffect(() => {
    void loadPipeline()
  }, [loadPipeline])

  const activeItems = items

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return activeItems.filter((it) => {
      if (jobFilter !== "all" && it.jobId !== jobFilter) return false
      if (!q) return true
      return (
        it.candidateName.toLowerCase().includes(q) ||
        it.jobTitle.toLowerCase().includes(q) ||
        it.college.toLowerCase().includes(q)
      )
    })
  }, [activeItems, jobFilter, search])

  const confirmMove = async () => {
    if (!pendingMove) return
    const { item, nextStage } = pendingMove
    setUpdating(true)
    try {
      const res = await fetch("/api/recruiter/pipeline", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: item.jobId,
          studentId: item.studentId,
          stage: nextStage,
          note: moveNote.trim(),
        }),
      })
      if (!res.ok) throw new Error("Failed")
      const json = await res.json()
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? { ...it, stage: nextStage, notes: moveNote.trim() || it.notes, history: [...(it.history || []), json.historyEntry] }
            : it,
        ),
      )
      toast.success(`Moved ${item.candidateName} to ${nextStage}.`)
      setPendingMove(null)
      setMoveNote("")
    } catch {
      toast.error("Could not update candidate stage.")
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Applicant Pipeline"
        description="Track every formal job application manually across all recruitment stages with full audit history."
        meta={<span>{filtered.length} application{filtered.length === 1 ? "" : "s"} shown</span>}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setView("kanban")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${view === "kanban" ? "bg-[#6D28D9] text-[#ffffff]" : "text-muted-foreground hover:text-foreground"}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> Board
              </button>
              <button
                type="button"
                onClick={() => setView("table")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${view === "table" ? "bg-[#6D28D9] text-[#ffffff]" : "text-muted-foreground hover:text-foreground"}`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" /> Table
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                downloadRecruiterCsv(
                  "applicant_pipeline.csv",
                  ["Candidate", "Job", "College", "Department", "Stage", "Applied", "Assigned To"],
                  filtered.map((f) => [f.candidateName, f.jobTitle, f.college, f.branch, f.stage, f.appliedAt, f.assignedTo]),
                )
              }
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadPipeline()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input placeholder="Search candidate, job title, or college..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-9 bg-card text-sm" />
        </div>
        <Select value={jobFilter} onValueChange={setJobFilter}>
          <SelectTrigger className="h-9 w-[220px] bg-card text-xs">
            <SelectValue placeholder="All Job Postings" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Job Postings</SelectItem>
            {jobs.map((j) => (
              <SelectItem key={j.id} value={j.id} className="text-xs">{j.title}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadPipeline()}>Retry</Button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-48 rounded-xl bg-muted/60 animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-14 px-6 text-center space-y-2">
          <GitBranch className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">No applicants in the pipeline yet</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Applications submitted by students to your published job postings appear here automatically for manual review.
          </p>
          <Button asChild size="sm" variant="outline" className="mt-2">
            <Link href="/recruiter/jobs">View Job Postings</Link>
          </Button>
        </div>
      ) : view === "kanban" ? (
        <div className="overflow-x-auto pb-3">
          <div className="flex gap-3 min-w-max">
            {BOARD_STAGES.map((stage) => {
              const stageItems = filtered.filter((it) => it.stage === stage)
              const accent = ATS_STAGE_BAR_COLORS[stage] ?? "#64748B"
              return (
                <div key={stage} className="w-[260px] shrink-0 rounded-xl border border-border bg-card flex flex-col max-h-[65vh]">
                  <div className="flex items-center justify-between border-b border-border/70 px-3.5 py-2.5" style={{ borderTopWidth: 3, borderTopColor: accent }}>
                    <span className="text-xs font-semibold text-foreground">{stage}</span>
                    <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                      {stageItems.length}
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
                    {stageItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground/70 text-center py-4">Empty</p>
                    ) : (
                      stageItems.map((it) => (
                        <div key={it.id} className="rounded-lg border border-border bg-background p-3 space-y-2">
                          <div>
                            <p className="text-sm font-semibold text-foreground truncate">{it.candidateName}</p>
                            <p className="text-xs text-muted-foreground truncate">{it.jobTitle}</p>
                            <p className="text-xs text-muted-foreground truncate">{it.college} · {it.branch}</p>
                          </div>
                          <Select value={it.stage} onValueChange={(next) => next !== it.stage && setPendingMove({ item: it, nextStage: next })}>
                            <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {ATS_STAGES.map((st) => <SelectItem key={st} value={st} className="text-xs">{st}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <Button variant="ghost" size="sm" onClick={() => setInspect(it)} className="h-7 w-full text-xs gap-1">
                            <History className="h-3 w-3" aria-hidden="true" /> History &amp; Notes
                          </Button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="text-xs font-semibold">Candidate</TableHead>
                <TableHead className="text-xs font-semibold">Job Role</TableHead>
                <TableHead className="text-xs font-semibold">Institution</TableHead>
                <TableHead className="text-xs font-semibold">Applied</TableHead>
                <TableHead className="text-xs font-semibold">Stage</TableHead>
                <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((it) => (
                <TableRow key={it.id}>
                  <TableCell>
                    <p className="font-medium text-sm text-foreground">{it.candidateName}</p>
                    <p className="text-xs text-muted-foreground">{it.assignedTo}</p>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{it.jobTitle}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{it.college} · {it.branch}</TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{formatRecruiterDate(it.appliedAt)}</TableCell>
                  <TableCell><StatusBadge status={it.stage} /></TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => setInspect(it)} className="h-8 text-xs">
                      Audit Trail
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Stage Move Confirmation Dialog */}
      <Dialog open={Boolean(pendingMove)} onOpenChange={(o) => !o && setPendingMove(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm stage transition</DialogTitle>
            <DialogDescription>
              Move <strong>{pendingMove?.item.candidateName}</strong> from{" "}
              <strong>{pendingMove?.item.stage}</strong> to <strong>{pendingMove?.nextStage}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Textarea
              rows={3}
              placeholder="Optional audit note (reason, interview feedback, or next step)..."
              value={moveNote}
              onChange={(e) => setMoveNote(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPendingMove(null)}>Cancel</Button>
            <Button onClick={confirmMove} disabled={updating} className="bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              {updating ? "Updating…" : "Confirm Move"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Audit History Dialog */}
      <Dialog open={Boolean(inspect)} onOpenChange={(o) => !o && setInspect(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{inspect?.candidateName}</DialogTitle>
            <DialogDescription>{inspect?.jobTitle} · {inspect?.college}</DialogDescription>
          </DialogHeader>
          {inspect && (
            <div className="space-y-3 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Current Stage</span>
                <StatusBadge status={inspect.stage} />
              </div>
              {inspect.notes && (
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="font-medium text-foreground mb-0.5">Latest Note</p>
                  <p className="text-muted-foreground">{inspect.notes}</p>
                </div>
              )}
              <div className="space-y-2">
                <p className="font-semibold text-foreground">Stage Transition Audit Trail</p>
                {(inspect.history ?? []).length === 0 ? (
                  <p className="text-muted-foreground border border-dashed border-border rounded-lg p-4 text-center">
                    No stage transitions recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {[...inspect.history].reverse().map((h, i) => (
                      <li key={i} className="rounded-lg border border-border p-3 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <strong className="text-foreground">{h.stage}</strong>
                          <span className="text-muted-foreground">{formatRecruiterDate(h.changedAt)}</span>
                        </div>
                        <p className="text-muted-foreground">Updated by {h.changedBy}</p>
                        {h.note && <p className="text-foreground pt-1">{h.note}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
