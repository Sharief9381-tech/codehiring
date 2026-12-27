"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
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
import { Plus, Users, Trash2, Search, Download, RefreshCw, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { downloadRecruiterCsv, formatRecruiterDate } from "@/shared/recruiter-utils"

interface ShortlistCandidate {
  studentId: string
  name: string
  college: string
  branch?: string
  year?: number
  stage: string
  addedAt: string
}

interface TalentPool {
  _id: string
  name: string
  description?: string
  status: string
  candidates: ShortlistCandidate[]
  updatedAt: string
}

const STAGES = ["Screening", "Technical Interview", "HR Interview", "Offer Sent", "Accepted", "Rejected"]

export function ShortlistManager() {
  const [pools, setPools] = useState<TalentPool[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState("")
  const [newDesc, setNewDesc] = useState("")
  const [candidateSearch, setCandidateSearch] = useState("")

  const fetchPools = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/recruiter/shortlists", { cache: "no-store" })
      const data = await res.json()
      const lists: TalentPool[] = Array.isArray(data.shortlists) ? data.shortlists : []
      setPools(lists)
      if (lists.length > 0 && (!selectedId || !lists.some((l) => l._id === selectedId))) {
        setSelectedId(lists[0]._id)
      }
    } catch {
      toast.error("Failed to load talent pools")
    } finally {
      setLoading(false)
    }
  }, [selectedId])

  useEffect(() => {
    void fetchPools()
  }, [fetchPools])

  const selected = pools.find((p) => p._id === selectedId) ?? null

  const filteredCandidates = useMemo(() => {
    if (!selected) return []
    const q = candidateSearch.trim().toLowerCase()
    return (selected.candidates ?? []).filter((c) => {
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.college.toLowerCase().includes(q) ||
        String(c.branch || "").toLowerCase().includes(q)
      )
    })
  }, [selected, candidateSearch])

  const handleCreatePool = async () => {
    if (!newName.trim()) return toast.error("Pool name is required.")
    setCreating(true)
    try {
      const res = await fetch("/api/recruiter/shortlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDesc.trim() }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Talent pool created.")
      setNewName("")
      setNewDesc("")
      setCreateOpen(false)
      void fetchPools()
    } catch {
      toast.error("Could not create talent pool.")
    } finally {
      setCreating(false)
    }
  }

  const handleStageChange = async (studentId: string, stage: string) => {
    if (!selected) return
    try {
      const res = await fetch(`/api/recruiter/shortlists/${selected._id}/candidates`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, stage }),
      })
      if (!res.ok) throw new Error("Failed")
      setPools((prev) =>
        prev.map((p) =>
          p._id === selected._id
            ? { ...p, candidates: p.candidates.map((c) => (c.studentId === studentId ? { ...c, stage } : c)) }
            : p,
        ),
      )
      toast.success(`Stage updated to ${stage}.`)
    } catch {
      toast.error("Could not update candidate stage.")
    }
  }

  const handleRemoveCandidate = async (studentId: string) => {
    if (!selected) return
    try {
      const res = await fetch(`/api/recruiter/shortlists/${selected._id}/candidates?studentId=${encodeURIComponent(studentId)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setPools((prev) =>
        prev.map((p) =>
          p._id === selected._id
            ? { ...p, candidates: p.candidates.filter((c) => c.studentId !== studentId) }
            : p,
        ),
      )
      toast.success("Candidate removed from pool.")
    } catch {
      toast.error("Could not remove candidate.")
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Talent Pools"
        description="Organize sourced candidates into structured pools separate from formal job applications."
        meta={<span>{pools.length} pool{pools.length === 1 ? "" : "s"} · {pools.reduce((s, p) => s + (p.candidates?.length ?? 0), 0)} candidates total</span>}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void fetchPools()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Talent Pool
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4 h-64 rounded-xl bg-muted/60 animate-pulse" />
          <div className="lg:col-span-8 h-64 rounded-xl bg-muted/60 animate-pulse" />
        </div>
      ) : pools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center space-y-2">
          <Users className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">No talent pools created yet</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Create role-focused talent pools (e.g., Backend Engineers Q2) and add candidates directly from Search Talent.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Master pool list */}
          <div className="lg:col-span-4 space-y-2">
            {pools.map((pool) => {
              const active = pool._id === selected?._id
              return (
                <button
                  key={pool._id}
                  type="button"
                  onClick={() => setSelectedId(pool._id)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors ${
                    active ? "border-[#6D28D9] bg-[#6D28D9]/5" : "border-border bg-card hover:bg-muted/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground truncate">{pool.name}</p>
                    <StatusBadge status={pool.status} />
                  </div>
                  {pool.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{pool.description}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-2 tabular-nums">
                    {pool.candidates?.length ?? 0} candidate{(pool.candidates?.length ?? 0) === 1 ? "" : "s"}
                  </p>
                </button>
              )
            })}
          </div>

          {/* Detail candidate table */}
          <div className="lg:col-span-8 rounded-xl border border-border bg-card overflow-hidden">
            {selected && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">{selected.name}</h2>
                    <p className="text-xs text-muted-foreground">{selected.description || "Candidate sourcing pool"}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={filteredCandidates.length === 0}
                      onClick={() =>
                        downloadRecruiterCsv(
                          `${selected.name.replace(/[^a-z0-9]+/gi, "_")}.csv`,
                          ["Name", "College", "Department", "Year", "Stage", "Added"],
                          filteredCandidates.map((c) => [c.name, c.college, c.branch || "", c.year ?? "", c.stage, c.addedAt]),
                        )
                      }
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
                    </Button>
                    <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                      <Link href="/recruiter/search">Add Candidates</Link>
                    </Button>
                  </div>
                </div>

                <div className="px-5 py-3 border-b border-border/60 bg-muted/20">
                  <div className="relative max-w-sm">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                      placeholder="Search within pool..."
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                      className="pl-9 h-8 bg-background text-xs"
                    />
                  </div>
                </div>

                {filteredCandidates.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-12">
                    No candidates in this pool yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableHead className="text-xs font-semibold">Candidate</TableHead>
                          <TableHead className="text-xs font-semibold">Institution</TableHead>
                          <TableHead className="text-xs font-semibold">Added</TableHead>
                          <TableHead className="text-xs font-semibold">Stage</TableHead>
                          <TableHead className="text-right text-xs font-semibold">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredCandidates.map((c) => (
                          <TableRow key={c.studentId}>
                            <TableCell className="font-medium text-sm text-foreground">{c.name}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {[c.college, c.branch, c.year].filter(Boolean).join(" · ")}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              {formatRecruiterDate(c.addedAt)}
                            </TableCell>
                            <TableCell>
                              <Select value={c.stage} onValueChange={(v) => void handleStageChange(c.studentId, v)}>
                                <SelectTrigger className="h-8 w-[160px] text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {STAGES.map((st) => <SelectItem key={st} value={st} className="text-xs">{st}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Remove ${c.name}`}
                                onClick={() => void handleRemoveCandidate(c.studentId)}
                                className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Create Pool Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Talent Pool</DialogTitle>
            <DialogDescription>Group promising candidates for a role, batch, or upcoming drive.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Pool Name *</Label>
              <Input placeholder="e.g., Backend Engineers — Batch 2026" value={newName} onChange={(e) => setNewName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Description</Label>
              <Textarea rows={2} placeholder="Role notes or sourcing criteria..." value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreatePool} disabled={creating} className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
              {creating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Create Pool
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
