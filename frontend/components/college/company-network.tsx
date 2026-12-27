"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Link from "next/link"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Textarea } from "@/frontend/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/frontend/components/ui/tabs"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { toast } from "sonner"
import {
  Building2,
  Handshake,
  Search,
  FileText,
  Calendar,
  Award,
  RefreshCw,
  AlertCircle,
  Plus,
  Trash2,
  Eye,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
} from "lucide-react"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { CollegePageHeader } from "@/frontend/components/college/college-page-header"
import { formatReadableDate } from "@/shared/college-utils"

interface CompanyRecord {
  id: string
  name: string
  industry: string
  website: string
  location: string
  contactName: string
  contactEmail: string
  contactPhone: string
  relationshipManager: string
  status: string
  nextAction: string
  nextActionDate: string
  notes: string
  interactions: Array<{ id: string; type: string; summary: string; date: string; loggedBy: string }>
}

interface MouRecord {
  id: string
  companyName: string
  title: string
  purpose: string
  effectiveDate: string
  expiryDate: string
  documentUrl: string
  status: string
  renewalNotes: string
}

interface TrainingRecord {
  id: string
  title: string
  provider: string
  category: string
  eligibleGroups: string
  capacity: number
  enrolled: number
  completedCount: number
  startDate: string
  endDate: string
  status: string
  notes: string
}

const EMPTY_COMPANY = {
  name: "",
  industry: "",
  website: "",
  location: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  relationshipManager: "",
  status: "prospect",
  nextAction: "",
  nextActionDate: "",
  notes: "",
}

const EMPTY_MOU = {
  companyName: "",
  title: "",
  purpose: "",
  effectiveDate: "",
  expiryDate: "",
  documentUrl: "",
  status: "draft",
  renewalNotes: "",
}

const EMPTY_TRAINING = {
  title: "",
  provider: "",
  category: "Workshop",
  eligibleGroups: "All Students",
  capacity: "100",
  enrolled: "0",
  completedCount: "0",
  startDate: "",
  endDate: "",
  status: "upcoming",
  notes: "",
}

export function CompanyNetwork() {
  const [companies, setCompanies] = useState<CompanyRecord[]>([])
  const [mous, setMous] = useState<MouRecord[]>([])
  const [programs, setPrograms] = useState<TrainingRecord[]>([])
  const [hiring, setHiring] = useState<Array<{ company: string; hired: number }>>([])
  const [drives, setDrives] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")

  // Dialogs & saving
  const [companyDialogOpen, setCompanyDialogOpen] = useState(false)
  const [companyForm, setCompanyForm] = useState(EMPTY_COMPANY)
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null)
  const [savingCompany, setSavingCompany] = useState(false)
  const [inspectCompany, setInspectCompany] = useState<CompanyRecord | null>(null)
  const [noteType, setNoteType] = useState("Meeting")
  const [noteText, setNoteText] = useState("")
  const [savingNote, setSavingNote] = useState(false)

  const [mouDialogOpen, setMouDialogOpen] = useState(false)
  const [mouForm, setMouForm] = useState(EMPTY_MOU)
  const [savingMou, setSavingMou] = useState(false)

  const [trainingDialogOpen, setTrainingDialogOpen] = useState(false)
  const [trainingForm, setTrainingForm] = useState(EMPTY_TRAINING)
  const [savingTraining, setSavingTraining] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [cRes, mRes, tRes, dRes, drRes] = await Promise.all([
        fetch("/api/college/companies", { cache: "no-store" }),
        fetch("/api/college/mous", { cache: "no-store" }),
        fetch("/api/college/training", { cache: "no-store" }),
        fetch("/api/college/dashboard", { cache: "no-store" }),
        fetch("/api/drives", { cache: "no-store" }),
      ])
      const [cJson, mJson, tJson, dJson, drJson] = await Promise.all([
        cRes.ok ? cRes.json() : { companies: [] },
        mRes.ok ? mRes.json() : { mous: [] },
        tRes.ok ? tRes.json() : { programs: [] },
        dRes.ok ? dRes.json() : null,
        drRes.ok ? drRes.json() : null,
      ])
      setCompanies(Array.isArray(cJson.companies) ? cJson.companies : [])
      setMous(Array.isArray(mJson.mous) ? mJson.mous : [])
      setPrograms(Array.isArray(tJson.programs) ? tJson.programs : [])
      setHiring(Array.isArray(dJson?.companyHiring) ? dJson.companyHiring : [])
      setDrives(Array.isArray(drJson?.drives) ? drJson.drives : [])
    } catch {
      setError("Unable to load company network records. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q),
    )
  }, [companies, search])

  const handleSaveCompany = async () => {
    if (!companyForm.name.trim()) {
      toast.error("Company name is required.")
      return
    }
    setSavingCompany(true)
    try {
      const res = await fetch("/api/college/companies", {
        method: editingCompanyId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingCompanyId ? { id: editingCompanyId, ...companyForm } : companyForm),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(editingCompanyId ? "Company record updated." : "Company added to directory.")
      setCompanyDialogOpen(false)
      setEditingCompanyId(null)
      setCompanyForm(EMPTY_COMPANY)
      void loadAll()
    } catch {
      toast.error("Could not save company record.")
    } finally {
      setSavingCompany(false)
    }
  }

  const handleDeleteCompany = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/college/companies?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      setCompanies((prev) => prev.filter((c) => c.id !== id))
      toast.success(`Removed "${name}" from directory.`)
    } catch {
      toast.error("Could not remove company.")
    }
  }

  const handleAddInteraction = async () => {
    if (!inspectCompany || !noteText.trim()) return
    setSavingNote(true)
    try {
      const res = await fetch("/api/college/companies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: inspectCompany.id,
          interaction: { type: noteType, summary: noteText.trim(), date: new Date().toISOString().slice(0, 10) },
        }),
      })
      if (!res.ok) throw new Error("Failed")
      const json = await res.json()
      const updated = { ...inspectCompany, interactions: [json.interaction, ...(inspectCompany.interactions || [])] }
      setInspectCompany(updated)
      setCompanies((prev) => prev.map((c) => (c.id === updated.id ? updated : c)))
      setNoteText("")
      toast.success("Interaction logged.")
    } catch {
      toast.error("Could not log interaction.")
    } finally {
      setSavingNote(false)
    }
  }

  const handleSaveMou = async () => {
    if (!mouForm.companyName.trim() || !mouForm.title.trim()) {
      toast.error("Company name and agreement title are required.")
      return
    }
    setSavingMou(true)
    try {
      const res = await fetch("/api/college/mous", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mouForm),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("MoU record saved.")
      setMouDialogOpen(false)
      setMouForm(EMPTY_MOU)
      void loadAll()
    } catch {
      toast.error("Could not save MoU record.")
    } finally {
      setSavingMou(false)
    }
  }

  const handleDeleteMou = async (id: string) => {
    try {
      const res = await fetch(`/api/college/mous?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      setMous((prev) => prev.filter((m) => m.id !== id))
      toast.success("MoU record removed.")
    } catch {
      toast.error("Could not remove MoU record.")
    }
  }

  const handleSaveTraining = async () => {
    if (!trainingForm.title.trim()) {
      toast.error("Program title is required.")
      return
    }
    setSavingTraining(true)
    try {
      const res = await fetch("/api/college/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...trainingForm,
          capacity: Number(trainingForm.capacity) || 0,
          enrolled: Number(trainingForm.enrolled) || 0,
          completedCount: Number(trainingForm.completedCount) || 0,
        }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success("Training program created.")
      setTrainingDialogOpen(false)
      setTrainingForm(EMPTY_TRAINING)
      void loadAll()
    } catch {
      toast.error("Could not save training program.")
    } finally {
      setSavingTraining(false)
    }
  }

  const handleDeleteTraining = async (id: string) => {
    try {
      const res = await fetch(`/api/college/training?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      setPrograms((prev) => prev.filter((p) => p.id !== id))
      toast.success("Training program removed.")
    } catch {
      toast.error("Could not remove training program.")
    }
  }

  const openEditCompany = (c: CompanyRecord) => {
    setEditingCompanyId(c.id)
    setCompanyForm({
      name: c.name,
      industry: c.industry,
      website: c.website,
      location: c.location,
      contactName: c.contactName,
      contactEmail: c.contactEmail,
      contactPhone: c.contactPhone,
      relationshipManager: c.relationshipManager,
      status: c.status,
      nextAction: c.nextAction,
      nextActionDate: c.nextActionDate,
      notes: c.notes,
    })
    setCompanyDialogOpen(true)
  }

  const hiresForCompany = (name: string) =>
    hiring.find((h) => h.company.toLowerCase() === name.toLowerCase())?.hired ?? 0
  const drivesForCompany = (name: string) =>
    drives.filter((d) => String(d.companyName || "").toLowerCase() === name.toLowerCase()).length

  return (
    <div className="space-y-6 pb-10">
      <CollegePageHeader
        title="Company Network"
        description="Manage recruiting organizations, CRM interactions, MoU agreements, and industry training programs."
        meta={
          <span>
            {companies.length} registered {companies.length === 1 ? "company" : "companies"} · {mous.length} MoU{mous.length === 1 ? "" : "s"} · {programs.length} training program{programs.length === 1 ? "" : "s"}
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingCompanyId(null)
                setCompanyForm(EMPTY_COMPANY)
                setCompanyDialogOpen(true)
              }}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Company
            </Button>
          </>
        }
      />

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadAll()}>
            Retry
          </Button>
        </div>
      )}

      <Tabs defaultValue="directory" className="space-y-4">
        <TabsList className="h-auto flex-wrap p-1">
          <TabsTrigger value="directory" className="gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Directory &amp; CRM ({companies.length})
          </TabsTrigger>
          <TabsTrigger value="mou" className="gap-1.5 text-xs">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            MoU Register ({mous.length})
          </TabsTrigger>
          <TabsTrigger value="training" className="gap-1.5 text-xs">
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            Training Programs ({programs.length})
          </TabsTrigger>
          <TabsTrigger value="outcomes" className="gap-1.5 text-xs">
            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
            Hiring Outcomes ({hiring.length})
          </TabsTrigger>
        </TabsList>

        {/* 1. COMPANY DIRECTORY & CRM */}
        <TabsContent value="directory" className="space-y-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search company, industry, location, or contact..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 bg-card text-sm"
            />
          </div>

          <SectionCard
            title="Registered Companies"
            description="Companies can be registered before their first campus drive to track outreach, contacts, and interactions."
            loading={loading}
          >
            {filteredCompanies.length === 0 ? (
              <EmptyState
                icon={Building2}
                title={search.trim() ? "No matching companies" : "No recruiting companies registered yet"}
                description="Add partner organizations with contact details, relationship owners, and scheduled follow-ups."
                action={
                  !search.trim() ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingCompanyId(null)
                        setCompanyForm(EMPTY_COMPANY)
                        setCompanyDialogOpen(true)
                      }}
                      className="gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add First Company
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Company</TableHead>
                      <TableHead className="text-xs font-semibold">Contact</TableHead>
                      <TableHead className="text-xs font-semibold">Next Action</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Drives / Hires</TableHead>
                      <TableHead className="text-xs font-semibold">Status</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCompanies.map((c) => (
                      <TableRow key={c.id} className="hover:bg-muted/30">
                        <TableCell>
                          <p className="font-medium text-sm text-foreground">{c.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {[c.industry, c.location].filter(Boolean).join(" · ") || "Details not added"}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <p className="text-foreground font-medium">{c.contactName || "—"}</p>
                          <p>{c.contactEmail || c.contactPhone || ""}</p>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[180px]">
                          <p className="truncate text-foreground">{c.nextAction || "—"}</p>
                          {c.nextActionDate && <p>{formatReadableDate(c.nextActionDate)}</p>}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                          {drivesForCompany(c.name)} / <strong className="text-emerald-700 dark:text-emerald-400">{hiresForCompany(c.name)}</strong>
                        </TableCell>
                        <TableCell><StatusBadge status={c.status} /></TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button variant="ghost" size="sm" onClick={() => setInspectCompany(c)} className="h-8 text-xs gap-1" title="View CRM log">
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              CRM
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => openEditCompany(c)} className="h-8 text-xs">
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleDeleteCompany(c.id, c.name)}
                              aria-label={`Delete ${c.name}`}
                              title={`Delete ${c.name}`}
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
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* 2. MOU REGISTER */}
        <TabsContent value="mou">
          <SectionCard
            title="MoU Register"
            description="Track formal agreements, effective dates, expiry dates, and renewal follow-ups."
            loading={loading}
            action={
              <Button size="sm" variant="outline" onClick={() => setMouDialogOpen(true)} className="gap-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add MoU
              </Button>
            }
          >
            {mous.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No MoU agreements recorded yet"
                description="Document institutional memoranda of understanding with validity dates and renewal reminders."
                action={
                  <Button size="sm" variant="outline" onClick={() => setMouDialogOpen(true)} className="gap-1.5">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Record First MoU
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Agreement &amp; Company</TableHead>
                      <TableHead className="text-xs font-semibold">Validity</TableHead>
                      <TableHead className="text-xs font-semibold">Status</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Document / Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mous.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell>
                          <p className="font-medium text-sm text-foreground">{m.title}</p>
                          <p className="text-xs text-muted-foreground">{m.companyName}{m.purpose ? ` · ${m.purpose}` : ""}</p>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {m.effectiveDate ? formatReadableDate(m.effectiveDate) : "—"} to{" "}
                          {m.expiryDate ? formatReadableDate(m.expiryDate) : "No expiry"}
                        </TableCell>
                        <TableCell><StatusBadge status={m.status} /></TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {m.documentUrl && (
                              <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1">
                                <a href={m.documentUrl} target="_blank" rel="noopener noreferrer">
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                  Open
                                </a>
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleDeleteMou(m.id)}
                              aria-label={`Delete ${m.title}`}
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
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* 3. TRAINING PROGRAMS */}
        <TabsContent value="training">
          <SectionCard
            title="Training Programs"
            description="Plan workshops, bootcamps, and certification drives with capacity, enrollment, and completion tracking."
            loading={loading}
            action={
              <Button size="sm" variant="outline" onClick={() => setTrainingDialogOpen(true)} className="gap-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Program
              </Button>
            }
          >
            {programs.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No training programs created yet"
                description="Track partner-led workshops, aptitude sessions, and technical bootcamps independently from announcements."
                action={
                  <Button size="sm" variant="outline" onClick={() => setTrainingDialogOpen(true)} className="gap-1.5">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Create Training Program
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Program &amp; Provider</TableHead>
                      <TableHead className="text-xs font-semibold">Audience</TableHead>
                      <TableHead className="text-xs font-semibold">Schedule</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Enrolled / Capacity</TableHead>
                      <TableHead className="text-xs font-semibold">Status</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Remove</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {programs.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <p className="font-medium text-sm text-foreground">{p.title}</p>
                          <p className="text-xs text-muted-foreground">{p.category}{p.provider ? ` · ${p.provider}` : ""}</p>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{p.eligibleGroups}</TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {p.startDate ? formatReadableDate(p.startDate) : "TBD"}
                          {p.endDate ? ` – ${formatReadableDate(p.endDate)}` : ""}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-foreground">
                          {p.enrolled} / {p.capacity || "—"}
                          {p.completedCount > 0 && (
                            <p className="text-muted-foreground">{p.completedCount} completed</p>
                          )}
                        </TableCell>
                        <TableCell><StatusBadge status={p.status} /></TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDeleteTraining(p.id)}
                            aria-label={`Delete ${p.title}`}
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
          </SectionCard>
        </TabsContent>

        {/* 4. VERIFIED HIRING OUTCOMES */}
        <TabsContent value="outcomes">
          <SectionCard
            title="Verified Campus Hiring Outcomes"
            description="Employer hire counts aggregated directly from students marked as Placed."
            loading={loading}
          >
            {hiring.length === 0 ? (
              <EmptyState
                icon={Handshake}
                title="No verified hires recorded yet"
                description="Employer totals appear automatically when placed students include their company name."
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link href="/college/students">Review Student Directory</Link>
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Employer</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Students Placed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {hiring.map((h) => (
                      <TableRow key={h.company}>
                        <TableCell className="font-medium text-sm text-foreground">{h.company}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {h.hired}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>
      </Tabs>

      {/* Add / Edit Company Dialog */}
      <Dialog open={companyDialogOpen} onOpenChange={setCompanyDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCompanyId ? "Edit Company Record" : "Register Company"}</DialogTitle>
            <DialogDescription>Store verified organization and recruiter contact details for your placement office.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Company Name *</Label>
              <Input value={companyForm.name} onChange={(e) => setCompanyForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g., Acme Systems Pvt. Ltd." />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Industry</Label>
              <Input value={companyForm.industry} onChange={(e) => setCompanyForm((f) => ({ ...f, industry: e.target.value }))} placeholder="e.g., Software / Fintech" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Location</Label>
              <Input value={companyForm.location} onChange={(e) => setCompanyForm((f) => ({ ...f, location: e.target.value }))} placeholder="e.g., Hyderabad" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Website</Label>
              <Input value={companyForm.website} onChange={(e) => setCompanyForm((f) => ({ ...f, website: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Relationship Status</Label>
              <Select value={companyForm.status} onValueChange={(v) => setCompanyForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prospect">Prospect</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Primary Contact Name</Label>
              <Input value={companyForm.contactName} onChange={(e) => setCompanyForm((f) => ({ ...f, contactName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Contact Email</Label>
              <Input type="email" value={companyForm.contactEmail} onChange={(e) => setCompanyForm((f) => ({ ...f, contactEmail: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Contact Phone</Label>
              <Input value={companyForm.contactPhone} onChange={(e) => setCompanyForm((f) => ({ ...f, contactPhone: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Relationship Manager</Label>
              <Input value={companyForm.relationshipManager} onChange={(e) => setCompanyForm((f) => ({ ...f, relationshipManager: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Next Scheduled Action</Label>
              <Input value={companyForm.nextAction} onChange={(e) => setCompanyForm((f) => ({ ...f, nextAction: e.target.value }))} placeholder="e.g., Follow up on drive dates" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Action Date</Label>
              <Input type="date" value={companyForm.nextActionDate} onChange={(e) => setCompanyForm((f) => ({ ...f, nextActionDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Internal Notes</Label>
              <Textarea rows={3} value={companyForm.notes} onChange={(e) => setCompanyForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={() => setCompanyDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={handleSaveCompany}
              disabled={savingCompany}
              className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
            >
              {savingCompany && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Save Company
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* CRM Interaction Drawer/Dialog */}
      <Dialog open={Boolean(inspectCompany)} onOpenChange={(open) => !open && setInspectCompany(null)}>
        <DialogContent className="max-w-xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{inspectCompany?.name} — CRM Log</DialogTitle>
            <DialogDescription>
              Log meetings, calls, emails, and follow-up outcomes for institutional continuity.
            </DialogDescription>
          </DialogHeader>
          {inspectCompany && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Select value={noteType} onValueChange={setNoteType}>
                    <SelectTrigger className="h-8 w-[125px] text-xs bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Meeting">Meeting</SelectItem>
                      <SelectItem value="Call">Call</SelectItem>
                      <SelectItem value="Email">Email</SelectItem>
                      <SelectItem value="Note">Internal Note</SelectItem>
                    </SelectContent>
                  </Select>
                  <span className="text-xs text-muted-foreground">Log a new interaction</span>
                </div>
                <Textarea rows={2} placeholder="Summarize discussion, decisions, or next steps..." value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                <Button size="sm" onClick={handleAddInteraction} disabled={savingNote || !noteText.trim()} className="gap-1.5 text-xs">
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingNote ? "Saving…" : "Log Interaction"}
                </Button>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-foreground">Interaction History ({inspectCompany.interactions?.length ?? 0})</p>
                {(inspectCompany.interactions ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center border border-dashed border-border rounded-lg">
                    No interactions logged yet for {inspectCompany.name}.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {[...(inspectCompany.interactions ?? [])].reverse().map((item) => (
                      <li key={item.id} className="rounded-lg border border-border bg-card p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span className="font-semibold text-foreground">{item.type}</span>
                          <span>{formatReadableDate(item.date)} · {item.loggedBy}</span>
                        </div>
                        <p className="text-foreground leading-relaxed">{item.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add MoU Dialog */}
      <Dialog open={mouDialogOpen} onOpenChange={setMouDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record MoU Agreement</DialogTitle>
            <DialogDescription>Track partnership agreements, dates, and renewal reminders.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Company Name *</Label>
              <Input value={mouForm.companyName} onChange={(e) => setMouForm((f) => ({ ...f, companyName: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Agreement Title *</Label>
              <Input value={mouForm.title} onChange={(e) => setMouForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g., Campus Placement & Training MoU" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Effective Date</Label>
              <Input type="date" value={mouForm.effectiveDate} onChange={(e) => setMouForm((f) => ({ ...f, effectiveDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Expiry Date</Label>
              <Input type="date" value={mouForm.expiryDate} onChange={(e) => setMouForm((f) => ({ ...f, expiryDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Status</Label>
              <Select value={mouForm.status} onValueChange={(v) => setMouForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="expiring">Expiring Soon</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Document URL (https://)</Label>
              <Input value={mouForm.documentUrl} onChange={(e) => setMouForm((f) => ({ ...f, documentUrl: e.target.value }))} placeholder="https://drive.google.com/..." />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Purpose &amp; Renewal Notes</Label>
              <Textarea rows={2} value={mouForm.purpose} onChange={(e) => setMouForm((f) => ({ ...f, purpose: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={() => setMouDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveMou} disabled={savingMou} className="bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0">
              {savingMou ? "Saving…" : "Save MoU"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Training Program Dialog */}
      <Dialog open={trainingDialogOpen} onOpenChange={setTrainingDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Training Program</DialogTitle>
            <DialogDescription>Schedule workshops, bootcamps, and certification cohorts with enrollment tracking.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-medium">Program Title *</Label>
              <Input value={trainingForm.title} onChange={(e) => setTrainingForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g., DSA & System Design Bootcamp" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Company / Provider</Label>
              <Input value={trainingForm.provider} onChange={(e) => setTrainingForm((f) => ({ ...f, provider: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Category</Label>
              <Select value={trainingForm.category} onValueChange={(v) => setTrainingForm((f) => ({ ...f, category: v }))}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Workshop">Workshop</SelectItem>
                  <SelectItem value="Bootcamp">Bootcamp</SelectItem>
                  <SelectItem value="Certification">Certification</SelectItem>
                  <SelectItem value="Mock Interviews">Mock Interviews</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Eligible Students</Label>
              <Input value={trainingForm.eligibleGroups} onChange={(e) => setTrainingForm((f) => ({ ...f, eligibleGroups: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Status</Label>
              <Select value={trainingForm.status} onValueChange={(v) => setTrainingForm((f) => ({ ...f, status: v }))}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="upcoming">Upcoming</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Start Date</Label>
              <Input type="date" value={trainingForm.startDate} onChange={(e) => setTrainingForm((f) => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">End Date</Label>
              <Input type="date" value={trainingForm.endDate} onChange={(e) => setTrainingForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Capacity</Label>
              <Input type="number" min={0} value={trainingForm.capacity} onChange={(e) => setTrainingForm((f) => ({ ...f, capacity: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Enrolled</Label>
              <Input type="number" min={0} value={trainingForm.enrolled} onChange={(e) => setTrainingForm((f) => ({ ...f, enrolled: e.target.value }))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" onClick={() => setTrainingDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveTraining} disabled={savingTraining} className="bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0">
              {savingTraining ? "Saving…" : "Create Program"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
