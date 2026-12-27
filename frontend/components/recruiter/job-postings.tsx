"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/frontend/components/ui/card"
import { Button } from "@/frontend/components/ui/button"
import { Badge } from "@/frontend/components/ui/badge"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Textarea } from "@/frontend/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/frontend/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import {
  Plus,
  Briefcase,
  MapPin,
  IndianRupee,
  Calendar,
  Users,
  Eye,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Loader2,
  Copy,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { toast } from "sonner"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { formatRecruiterDate } from "@/shared/recruiter-utils"

interface Job {
  _id: string
  title: string
  type: string
  location: string
  salary: string
  description: string
  skills: string[]
  deadline?: string
  minProblems?: number
  minRating?: number
  minCGPA?: number
  allowedBranches?: string[]
  allowedGradYears?: number[]
  allowedDegrees?: string[]
  allowedCollegeCodes?: string[]
  status: "active" | "draft" | "closed"
  applications: number
  views: number
  companyName: string
  createdAt: string
}

const EMPTY_FORM = {
  title: "",
  type: "Full-time",
  companyName: "",
  location: "",
  description: "",
  skills: "",
  salary: "",
  allowedBranches: "",
  allowedGradYears: "",
  allowedDegrees: "",
  minProblems: "",
  minRating: "",
  minCGPA: "",
  deadline: "",
  allowedCollegeCodes: "",
}

const WIZARD_STEPS = [
  "Job Info",
  "Description",
  "Compensation & Eligibility",
  "Process & Deadline",
  "Review & Publish",
]

export function JobPostings() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [editJob, setEditJob] = useState<Job | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [statusFilter, setStatusFilter] = useState("all")

  const fetchJobs = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/recruiter/jobs", { cache: "no-store" })
      const data = await res.json()
      setJobs(Array.isArray(data.jobs) ? data.jobs : [])
    } catch {
      toast.error("Failed to load job postings")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchJobs()
  }, [])

  const openCreate = () => {
    setEditJob(null)
    setForm(EMPTY_FORM)
    setStep(0)
    setDialogOpen(true)
  }

  const openEdit = (job: Job) => {
    setEditJob(job)
    setForm({
      title: job.title,
      type: job.type,
      companyName: job.companyName || "",
      location: job.location,
      description: job.description,
      skills: (job.skills ?? []).join(", "),
      salary: job.salary || "",
      allowedBranches: (job.allowedBranches ?? []).join(", "),
      allowedGradYears: (job.allowedGradYears ?? []).join(", "),
      allowedDegrees: (job.allowedDegrees ?? []).join(", "),
      minProblems: job.minProblems ? String(job.minProblems) : "",
      minRating: job.minRating ? String(job.minRating) : "",
      minCGPA: job.minCGPA ? String(job.minCGPA) : "",
      deadline: job.deadline ?? "",
      allowedCollegeCodes: (job.allowedCollegeCodes ?? []).join(", "),
    })
    setStep(0)
    setDialogOpen(true)
  }

  const handleDuplicate = (job: Job) => {
    setEditJob(null)
    setForm({
      title: `${job.title} (Copy)`,
      type: job.type,
      companyName: job.companyName || "",
      location: job.location,
      description: job.description,
      skills: (job.skills ?? []).join(", "),
      salary: job.salary || "",
      allowedBranches: (job.allowedBranches ?? []).join(", "),
      allowedGradYears: (job.allowedGradYears ?? []).join(", "),
      allowedDegrees: (job.allowedDegrees ?? []).join(", "),
      minProblems: job.minProblems ? String(job.minProblems) : "",
      minRating: job.minRating ? String(job.minRating) : "",
      minCGPA: job.minCGPA ? String(job.minCGPA) : "",
      deadline: "",
      allowedCollegeCodes: (job.allowedCollegeCodes ?? []).join(", "),
    })
    setStep(0)
    setDialogOpen(true)
  }

  const handleSubmit = async (publishStatus: "active" | "draft") => {
    if (!form.title.trim() || !form.location.trim() || !form.description.trim()) {
      toast.error("Job title, location, and description are required.")
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        status: publishStatus,
        skills: form.skills.split(",").map((s) => s.trim()).filter(Boolean),
        minProblems: form.minProblems ? Number(form.minProblems) : 0,
        minRating: form.minRating ? Number(form.minRating) : 0,
        minCGPA: form.minCGPA ? Number(form.minCGPA) : 0,
        allowedBranches: form.allowedBranches.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
        allowedGradYears: form.allowedGradYears.split(",").map((s) => Number(s.trim())).filter(Boolean),
        allowedDegrees: form.allowedDegrees.split(",").map((s) => s.trim()).filter(Boolean),
        allowedCollegeCodes: form.allowedCollegeCodes.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
      }
      const res = await fetch(editJob ? `/api/recruiter/jobs/${editJob._id}` : "/api/recruiter/jobs", {
        method: editJob ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(editJob ? "Job updated." : publishStatus === "active" ? "Job published!" : "Saved as draft.")
      setDialogOpen(false)
      void fetchJobs()
    } catch {
      toast.error("Could not save job posting.")
    } finally {
      setSaving(false)
    }
  }

  const handleStatusChange = async (id: string, status: "active" | "closed") => {
    try {
      await fetch(`/api/recruiter/jobs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      setJobs((prev) => prev.map((j) => (j._id === id ? { ...j, status } : j)))
      toast.success(`Job ${status === "active" ? "reopened" : "closed"}.`)
    } catch {
      toast.error("Failed to update status")
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await fetch(`/api/recruiter/jobs/${id}`, { method: "DELETE" })
      setJobs((prev) => prev.filter((j) => j._id !== id))
      toast.success("Job deleted.")
    } catch {
      toast.error("Failed to delete job")
    }
  }

  const filtered = jobs.filter((j) => statusFilter === "all" || j.status === statusFilter)
  const activeCount = jobs.filter((j) => j.status === "active").length
  const draftCount = jobs.filter((j) => j.status === "draft").length
  const closedCount = jobs.filter((j) => j.status === "closed").length
  const totalApps = jobs.reduce((s, j) => s + (j.applications || 0), 0)

  return (
    <div className="space-y-6">
      {/* Summary strip */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Postings", value: jobs.length },
          { label: "Published", value: activeCount },
          { label: "Drafts / Closed", value: `${draftCount} / ${closedCount}` },
          { label: "Total Applications", value: totalApps },
        ].map((m) => (
          <Card key={m.label} className="bg-card">
            <CardContent className="p-5">
              <p className="text-xs font-medium text-muted-foreground">{m.label}</p>
              <p className="text-2xl font-bold tabular-nums text-foreground mt-1">{m.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40 bg-card text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>

        <Button onClick={openCreate} className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Job Posting
        </Button>
      </div>

      {/* Job Cards / List */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-xl bg-muted/60 animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="bg-card border-dashed">
          <CardContent className="py-14 text-center space-y-2">
            <Briefcase className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No job postings found</p>
            <p className="text-xs text-muted-foreground">Use the guided 5-step wizard to publish your first role.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((job) => (
            <Card key={job._id} className="bg-card">
              <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-foreground">{job.title}</h3>
                    <StatusBadge status={job.status} />
                    <Badge variant="outline" className="text-xs">{job.type}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    {job.companyName && <span className="font-medium text-foreground">{job.companyName}</span>}
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{job.location}</span>
                    {job.salary && <span className="inline-flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />{job.salary}</span>}
                    {job.deadline && <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" aria-hidden="true" />Due {formatRecruiterDate(job.deadline)}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{job.description}</p>
                  {job.skills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {job.skills.map((s) => (
                        <span key={s} className="rounded-md border border-border bg-muted/30 px-2 py-0.5 text-xs text-foreground">{s}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
                  <div className="flex items-center gap-5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden="true" /><strong className="text-foreground tabular-nums">{job.views}</strong> views</span>
                    <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" /><strong className="text-foreground tabular-nums">{job.applications}</strong> apps</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                      <Link href="/recruiter/pipeline">Pipeline</Link>
                    </Button>
                    <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={() => openEdit(job)}>
                      <Edit className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </Button>
                    <Button variant="outline" size="sm" className="h-8 text-xs gap-1" onClick={() => handleDuplicate(job)}>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Duplicate
                    </Button>
                    {job.status === "active" ? (
                      <Button variant="outline" size="sm" className="h-8 text-xs gap-1 text-amber-700 dark:text-amber-400" onClick={() => void handleStatusChange(job._id, "closed")}>
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Close
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" className="h-8 text-xs gap-1 text-emerald-700 dark:text-emerald-400" onClick={() => void handleStatusChange(job._id, "active")}>
                        <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" /> Publish
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" aria-label={`Delete ${job.title}`} className="h-8 w-8 p-0 text-rose-600 hover:bg-rose-500/10" onClick={() => void handleDelete(job._id)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Spacious 5-Step Job Creation Wizard */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[92vw] sm:max-w-3xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
          <DialogHeader className="border-b border-border px-6 py-4">
            <DialogTitle>{editJob ? "Edit Job Posting" : "Create Job Posting"}</DialogTitle>
            <DialogDescription>Step {step + 1} of {WIZARD_STEPS.length}: {WIZARD_STEPS[step]}</DialogDescription>
            <div className="flex flex-wrap gap-1.5 pt-2">
              {WIZARD_STEPS.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(idx)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    step === idx
                      ? "border-[#6D28D9] bg-[#6D28D9] text-[#ffffff]"
                      : idx < step
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        : "border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  {idx + 1}. {label}
                </button>
              ))}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {step === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Job Title *</Label>
                  <Input placeholder="e.g., Software Development Engineer I" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Company Name</Label>
                  <Input placeholder="Your organization name" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Employment Type *</Label>
                  <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Full-time">Full-time</SelectItem>
                      <SelectItem value="Internship">Internship</SelectItem>
                      <SelectItem value="Contract">Contract</SelectItem>
                      <SelectItem value="Part-time">Part-time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Location / Work Arrangement *</Label>
                  <Input placeholder="e.g., Bengaluru / Hybrid / Remote" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Role Description &amp; Responsibilities *</Label>
                  <Textarea rows={6} placeholder="Describe day-to-day responsibilities, team scope, and required qualifications..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Required Skills (comma-separated)</Label>
                  <Input placeholder="TypeScript, React, Node.js, SQL, DSA" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-medium">Compensation / Stipend Range</Label>
                  <Input placeholder="e.g., ₹8–12 LPA or ₹40,000/month" value={form.salary} onChange={(e) => setForm({ ...form, salary: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Eligible Branches (optional)</Label>
                  <Input placeholder="e.g., CSE, IT, ECE" value={form.allowedBranches} onChange={(e) => setForm({ ...form, allowedBranches: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Graduation Batches (optional)</Label>
                  <Input placeholder="e.g., 2026, 2027" value={form.allowedGradYears} onChange={(e) => setForm({ ...form, allowedGradYears: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Degrees (optional)</Label>
                  <Input placeholder="e.g., B.Tech, MCA" value={form.allowedDegrees} onChange={(e) => setForm({ ...form, allowedDegrees: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Min CGPA (optional)</Label>
                  <Input type="number" step="0.1" placeholder="e.g., 7.0" value={form.minCGPA} onChange={(e) => setForm({ ...form, minCGPA: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Min Problems Solved (optional)</Label>
                  <Input type="number" placeholder="e.g., 100" value={form.minProblems} onChange={(e) => setForm({ ...form, minProblems: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Min Rating (optional)</Label>
                  <Input type="number" placeholder="e.g., 1400" value={form.minRating} onChange={(e) => setForm({ ...form, minRating: e.target.value })} />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Application Deadline</Label>
                  <Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Target College Codes (optional)</Label>
                  <Input placeholder="Blank = open to all colleges" value={form.allowedCollegeCodes} onChange={(e) => setForm({ ...form, allowedCollegeCodes: e.target.value })} />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="rounded-xl border border-border bg-muted/20 p-5 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-foreground">{form.title || "Untitled Role"}</h3>
                  <Badge variant="outline">{form.type}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {[form.companyName, form.location, form.salary].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm text-foreground whitespace-pre-line leading-relaxed">
                  {form.description || "No description provided yet."}
                </p>
                {form.skills && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {form.skills.split(",").map((s) => s.trim()).filter(Boolean).map((s) => (
                      <span key={s} className="rounded-md border border-border bg-background px-2 py-0.5 text-xs">{s}</span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-6 py-3.5">
            <Button variant="outline" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} className="gap-1">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
            </Button>

            <div className="flex items-center gap-2">
              {step < WIZARD_STEPS.length - 1 ? (
                <Button size="sm" onClick={() => setStep((s) => s + 1)} className="gap-1 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
                  Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <>
                  <Button variant="outline" size="sm" onClick={() => void handleSubmit("draft")} disabled={saving}>
                    Save Draft
                  </Button>
                  <Button size="sm" onClick={() => void handleSubmit("active")} disabled={saving} className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
                    {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {editJob ? "Update Posting" : "Publish Job"}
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
