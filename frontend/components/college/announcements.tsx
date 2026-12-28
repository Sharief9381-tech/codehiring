"use client"

import { useState, useEffect, useCallback } from "react"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import { toast } from "sonner"
import {
  Plus,
  Megaphone,
  Pin,
  Trash2,
  RefreshCw,
  AlertCircle,
  Loader2,
  Clock,
  Search,
  Pencil,
  Archive,
} from "lucide-react"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { CollegePageHeader } from "@/frontend/components/college/college-page-header"
import { formatReadableDate } from "@/shared/college-utils"

interface Announcement {
  id: string
  title: string
  message: string
  type: "general" | "drive" | "training" | "alert"
  audience: "all" | "year" | "branch" | "branches"
  branch: string | null
  branches: string[]
  year: string | null
  years: string[]
  status: "published" | "draft" | "archived"
  pinned: boolean
  scheduledFor?: string | null
  createdAt: string
}

const DEFAULT_BRANCHES = ["CSE", "IT", "ECE", "EEE", "MECH", "CIVIL", "AI&DS", "AIML", "CSD", "CSM"]
const DEFAULT_YEARS = ["2025", "2026", "2027", "2028", "2029"]

const CATEGORY_LABEL: Record<string, string> = {
  drive: "Campus Drive",
  alert: "Deadline Alert",
  training: "Training & Workshop",
  general: "General Circular",
}

const EMPTY_FORM = {
  title: "",
  message: "",
  type: "general" as Announcement["type"],
  audience: "all" as Announcement["audience"],
  branch: "",
  branches: [] as string[],
  customBranch: "",
  year: "",
  years: [] as string[],
  status: "published" as Announcement["status"],
  scheduledFor: "",
}

export function Announcements() {
  const [list, setList] = useState<Announcement[]>([])
  const [availableBranches, setAvailableBranches] = useState<string[]>([])
  const [branchesConfigured, setBranchesConfigured] = useState(false)
  const [availableYears, setAvailableYears] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null)
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [search, setSearch] = useState("")

  const loadAnnouncements = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/college/announcements", { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setList(Array.isArray(data.announcements) ? data.announcements : [])
      setAvailableBranches(Array.isArray(data.availableBranches) ? data.availableBranches : [])
      setBranchesConfigured(Boolean(data.branchesConfigured))
      setAvailableYears(Array.isArray(data.availableYears) ? data.availableYears : [])
    } catch {
      setError("Unable to load announcements right now. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAnnouncements()
  }, [loadAnnouncements])

  const handleCreate = async () => {
    if (!form.title.trim() || !form.message.trim()) {
      toast.error("Please enter both a title and announcement message.")
      return
    }
    if (form.audience === "branch" && !form.branch.trim()) {
      toast.error("Please select a branch.")
      return
    }
    if (form.audience === "branches" && form.branches.length === 0) {
      toast.error("Please select at least one branch.")
      return
    }
    if (form.audience === "year" && form.years.length === 0) {
      toast.error("Please select at least one graduation year.")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/college/announcements", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          title: form.title.trim(),
          message: form.message.trim(),
          type: form.type,
          audience: form.audience,
          branch: form.audience === "branch" ? form.branch.trim() : null,
          branches:
            form.audience === "branches"
              ? form.branches
              : form.audience === "branch" && form.branch.trim()
                ? [form.branch.trim()]
                : [],
          year: form.audience === "year" ? (form.years[0] || null) : null,
          years: form.years,
          status: form.status,
          scheduledFor: form.scheduledFor || null,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => null)
        throw new Error(d?.error || "Failed to save")
      }
      toast.success(
        editingId
          ? "Announcement updated."
          : form.status === "draft"
            ? "Saved as draft."
            : "Announcement published.",
      )
      setForm(EMPTY_FORM)
      setEditingId(null)
      setShowForm(false)
      void loadAnnouncements()
    } catch (e: any) {
      toast.error(e?.message || "Could not save announcement.")
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (ann: Announcement) => {
    setEditingId(ann.id)
    setForm({
      title: ann.title,
      message: ann.message,
      type: ann.type,
      audience: ann.audience,
      branch: ann.branch || "",
      branches: Array.isArray(ann.branches) && ann.branches.length > 0 ? ann.branches : ann.branch ? [ann.branch] : [],
      customBranch: "",
      year: ann.year || "",
      years: Array.isArray(ann.years) && ann.years.length > 0 ? ann.years : ann.year ? [ann.year] : [],
      status: ann.status,
      scheduledFor: ann.scheduledFor || "",
    })
    setShowForm(true)
  }

  const handleArchive = async (ann: Announcement) => {
    try {
      const res = await fetch("/api/college/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ann.id, status: "archived" }),
      })
      if (!res.ok) throw new Error("Failed")
      setList((prev) => prev.map((a) => (a.id === ann.id ? { ...a, status: "archived" } : a)))
      toast.success("Announcement archived.")
    } catch {
      toast.error("Could not archive announcement.")
    }
  }

  const handleTogglePin = async (ann: Announcement) => {
    const nextPinned = !ann.pinned
    setList((prev) => prev.map((a) => (a.id === ann.id ? { ...a, pinned: nextPinned } : a)))
    try {
      const res = await fetch("/api/college/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ann.id, pinned: nextPinned }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(nextPinned ? "Announcement pinned to top." : "Announcement unpinned.")
    } catch {
      setList((prev) => prev.map((a) => (a.id === ann.id ? { ...a, pinned: !nextPinned } : a)))
      toast.error("Could not update pin status.")
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      const res = await fetch(`/api/college/announcements?id=${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setList((prev) => prev.filter((a) => a.id !== target.id))
      toast.success("Announcement deleted.")
    } catch {
      toast.error("Could not delete announcement.")
    }
  }

  const visible = [...list]
    .filter((a) => categoryFilter === "all" || a.type === categoryFilter)
    .filter((a) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return a.title.toLowerCase().includes(q) || a.message.toLowerCase().includes(q)
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))

  const branchOptions = branchesConfigured
    ? availableBranches
    : Array.from(new Set([...availableBranches, ...DEFAULT_BRANCHES])).sort((a, b) => a.localeCompare(b))
  const yearOptions = Array.from(new Set([...availableYears, ...DEFAULT_YEARS])).sort()

  const toggleBranch = (b: string) => {
    setForm((p) => ({
      ...p,
      branches: p.branches.includes(b) ? p.branches.filter((x) => x !== b) : [...p.branches, b],
    }))
  }

  const toggleYear = (y: string) => {
    setForm((p) => ({
      ...p,
      years: p.years.includes(y) ? p.years.filter((x) => x !== y) : [...p.years, y],
    }))
  }

  const addCustomBranch = () => {
    const val = form.customBranch.trim().toUpperCase()
    if (!val) return
    setForm((p) => ({
      ...p,
      branches: p.branches.includes(val) ? p.branches : [...p.branches, val],
      customBranch: "",
    }))
  }

  const audienceLabel = (a: Announcement) => {
    const yrList = Array.isArray(a.years) && a.years.length > 0 ? a.years : a.year ? [a.year] : []
    const brList = Array.isArray(a.branches) && a.branches.length > 0 ? a.branches : a.branch ? [a.branch] : []
    const yrSuffix = yrList.length > 0 ? ` · Batch ${yrList.join(", ")}` : ""
    if (a.audience === "branches" && brList.length > 0) return `Branches: ${brList.join(", ")}${yrSuffix}`
    if (a.audience === "branch" && brList.length > 0) return `Branch: ${brList[0]}${yrSuffix}`
    if (a.audience === "year" && yrList.length > 0) return `Year: ${yrList.join(", ")}`
    return "All Students"
  }

  return (
    <div className="space-y-6 pb-10">
      <CollegePageHeader
        title="Announcements"
        description="Publish official circulars, campus drive notices, deadlines, and training schedules to students."
        meta={
          <span>
            {visible.length} announcement{visible.length === 1 ? "" : "s"} · {list.filter((a) => a.pinned).length} pinned
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadAnnouncements()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null)
                setForm(EMPTY_FORM)
                setShowForm(true)
              }}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Announcement
            </Button>
          </>
        }
      />

      {/* Category Filter + Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "all", label: "All" },
            { key: "drive", label: "Campus Drive" },
            { key: "alert", label: "Deadline Alert" },
            { key: "training", label: "Training & Workshop" },
            { key: "general", label: "General Circular" },
          ].map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategoryFilter(c.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                categoryFilter === c.key
                  ? "border-[#6D28D9] bg-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6] text-[#ffffff]"
                  : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            placeholder="Search announcements..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 bg-card text-sm"
            aria-label="Search announcements"
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadAnnouncements()}>
            Retry
          </Button>
        </div>
      )}

      {/* Announcement List */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 w-full rounded-lg bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2.5">
            <Megaphone className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {categoryFilter !== "all" ? "No announcements in this category" : "No announcements published yet"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Create your first official placement circular to keep students informed about drives, deadlines, and preparation sessions.
            </p>
            <Button size="sm" onClick={() => setShowForm(true)} className="mt-2 gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Announcement
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {visible.map((ann) => (
              <li key={ann.id} className="p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between hover:bg-muted/20 transition-colors">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {ann.pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-400">
                        <Pin className="h-3 w-3" aria-hidden="true" />
                        Pinned
                      </span>
                    )}
                    <span className="rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs font-medium text-foreground">
                      {CATEGORY_LABEL[ann.type] ?? ann.type}
                    </span>
                    <StatusBadge status={ann.status} />
                    <span className="text-xs text-muted-foreground">{audienceLabel(ann)}</span>
                  </div>
                  <h2 className="text-base font-semibold text-foreground">{ann.title}</h2>
                  <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                    {ann.message}
                  </p>
                  <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5 pt-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Posted {formatReadableDate(ann.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEdit(ann)}
                    aria-label={`Edit ${ann.title}`}
                    title="Edit"
                    className="h-8 gap-1 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleTogglePin(ann)}
                    aria-label={ann.pinned ? `Unpin ${ann.title}` : `Pin ${ann.title}`}
                    title={ann.pinned ? "Unpin" : "Pin to top"}
                    className="h-8 gap-1 text-xs"
                  >
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    {ann.pinned ? "Unpin" : "Pin"}
                  </Button>
                  {ann.status !== "archived" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleArchive(ann)}
                      aria-label={`Archive ${ann.title}`}
                      title="Archive"
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                    >
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setDeleteTarget(ann)}
                    aria-label={`Delete ${ann.title}`}
                    title="Delete"
                    className="h-8 w-8 p-0 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Create Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-xl w-[95vw] max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Institutional Announcement</DialogTitle>
            <DialogDescription>
              Compose an official notice for your students. Published notices appear on the student dashboard immediately.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ann-title" className="text-xs font-medium">Title *</Label>
              <Input
                id="ann-title"
                placeholder="e.g., Campus Drive Registration Open — 2026 Batch"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ann-msg" className="text-xs font-medium">Message *</Label>
              <Textarea
                id="ann-msg"
                placeholder="Include eligibility requirements, reporting venue, deadline, and contact instructions..."
                rows={4}
                value={form.message}
                onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Category</Label>
                <Select value={form.type} onValueChange={(v) => setForm((p) => ({ ...p, type: v as Announcement["type"] }))}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="general">General Circular</SelectItem>
                    <SelectItem value="drive">Campus Drive</SelectItem>
                    <SelectItem value="training">Training &amp; Workshop</SelectItem>
                    <SelectItem value="alert">Deadline Alert</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Audience</Label>
                <Select value={form.audience} onValueChange={(v) => setForm((p) => ({ ...p, audience: v as Announcement["audience"] }))}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Students</SelectItem>
                    <SelectItem value="year">Year-wise (Graduation Batch)</SelectItem>
                    <SelectItem value="branch">Branch-wise (Single Branch)</SelectItem>
                    <SelectItem value="branches">Selected Branches</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm((p) => ({ ...p, status: v as Announcement["status"] }))}>
                  <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Publish Now</SelectItem>
                    <SelectItem value="draft">Save as Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {form.audience === "branch" && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ann-branch" className="text-xs font-medium">Target Branch</Label>
                  <Input
                    id="ann-branch"
                    list="college-branch-options"
                    placeholder="Select or type branch (e.g., CSE)"
                    value={form.branch}
                    onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
                  />
                  <datalist id="college-branch-options">
                    {branchOptions.map((b) => <option key={b} value={b} />)}
                  </datalist>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Optional: Filter by graduation year(s)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {yearOptions.map((y) => {
                      const active = form.years.includes(y)
                      return (
                        <button
                          key={y}
                          type="button"
                          onClick={() => toggleYear(y)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#6D28D9] bg-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6] text-[#ffffff]"
                              : "border-border bg-card text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {y}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
            {form.audience === "branches" && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label className="text-xs font-medium">Select Branches ({form.branches.length} selected)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(new Set([...branchOptions, ...form.branches])).map((b) => {
                      const active = form.branches.includes(b)
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => toggleBranch(b)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#6D28D9] bg-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6] text-[#ffffff]"
                              : "border-border bg-card text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {b}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add another branch (e.g., BIO)"
                      value={form.customBranch}
                      onChange={(e) => setForm((p) => ({ ...p, customBranch: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomBranch() } }}
                      className="h-8 text-xs"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={addCustomBranch} className="h-8 text-xs shrink-0">
                      Add
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Optional: Filter by graduation year(s)</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {yearOptions.map((y) => {
                      const active = form.years.includes(y)
                      return (
                        <button
                          key={y}
                          type="button"
                          onClick={() => toggleYear(y)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#6D28D9] bg-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6] text-[#ffffff]"
                              : "border-border bg-card text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {y}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
            {form.audience === "year" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Select Graduation Year(s)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {yearOptions.map((y) => {
                    const active = form.years.includes(y)
                    return (
                      <button
                        key={y}
                        type="button"
                        onClick={() => toggleYear(y)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? "border-[#6D28D9] bg-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6] text-[#ffffff]"
                            : "border-border bg-card text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Batch {y}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <strong className="text-foreground">Audience preview:</strong>{" "}
              {form.audience === "all"
                ? "All registered students in your institution"
                : form.audience === "branches"
                  ? `${form.branches.length > 0 ? `Selected branches: ${form.branches.join(", ")}` : "Select one or more branches"}${form.years.length > 0 ? ` · Batch ${form.years.join(", ")}` : ""}`
                  : form.audience === "branch"
                    ? `Students in branch "${form.branch || "…"}"${form.years.length > 0 ? ` · Batch ${form.years.join(", ")}` : ""}`
                    : `Students in graduation batch "${form.years.length > 0 ? form.years.join(", ") : "…"}"`}
              {form.scheduledFor ? ` · Scheduled for ${formatReadableDate(form.scheduledFor)}` : ""}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button
                onClick={handleCreate}
                disabled={saving}
                className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {editingId ? "Save Changes" : form.status === "draft" ? "Save Draft" : "Publish Announcement"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete announcement?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; will be permanently removed and will no longer be visible to students.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button
              onClick={handleConfirmDelete}
              className="bg-rose-600 hover:bg-rose-700 text-[#ffffff] border-0"
            >
              Confirm Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
