"use client"

import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
import {
  Building2,
  Save,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Plus,
  X,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Textarea } from "@/frontend/components/ui/textarea"

const STARTER_BRANCHES = ["CSE", "IT", "ECE", "EEE", "MECH", "CIVIL", "AI&DS", "CSM", "CSD"]

export function CollegeProfileClient() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [academicYear, setAcademicYear] = useState("")
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [newBranch, setNewBranch] = useState("")
  const [form, setForm] = useState({
    collegeName: "",
    collegeCode: "",
    location: "",
    website: "",
    placementOfficerName: "",
    placementOfficerEmail: "",
    phone: "",
    about: "",
    departments: [] as string[],
  })

  const loadProfile = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/college/profile", { cache: "no-store" })
      if (!res.ok) throw new Error("Failed")
      const data = await res.json()
      const p = data.profile || {}
      setForm({
        collegeName: p.collegeName || "",
        collegeCode: p.collegeCode || "",
        location: p.location || "",
        website: p.website || "",
        placementOfficerName: p.placementOfficerName || "",
        placementOfficerEmail: p.placementOfficerEmail || "",
        phone: p.phone || "",
        about: p.about || "",
        departments: Array.isArray(p.departments) ? p.departments : [],
      })
      setMissingFields(Array.isArray(data.missingFields) ? data.missingFields : [])
      setAcademicYear(data.academicYear || "")
    } catch {
      toast.error("Unable to load college profile.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  const addBranch = (raw?: string) => {
    const val = (raw ?? newBranch).trim().replace(/\s+/g, " ")
    if (!val) return
    if (form.departments.some((b) => b.toLowerCase() === val.toLowerCase())) return
    setForm((p) => ({ ...p, departments: [...p.departments, val] }))
    if (!raw) setNewBranch("")
  }

  const removeBranch = (branch: string) => {
    setForm((p) => ({ ...p, departments: p.departments.filter((b) => b !== branch) }))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/college/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to save profile")
      setMissingFields(Array.isArray(data.missingFields) ? data.missingFields : [])
      if (data.isComplete) {
        toast.success("College profile saved. All posting and drive actions are now unlocked.")
      } else {
        toast.warning(`Profile saved. Still missing: ${(data.missingFields || []).join(", ")}`)
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not save college profile.")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 gap-2 text-muted-foreground text-sm">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading college profile...
      </div>
    )
  }

  const isComplete = missingFields.length === 0

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6 pb-12">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Building2 className="h-6 w-6 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          College Profile
        </h1>
        <p className="text-sm text-muted-foreground">
          Complete all required institution details below before publishing drives, jobs, announcements, training programs, or company records.
        </p>
      </header>

      {isComplete ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          All required profile details are saved. Campus posting actions are enabled.
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">Required before posting</p>
            <p className="text-xs mt-0.5">Missing: {missingFields.join(", ")}</p>
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="cp-name" className="text-xs font-semibold">Official College Name *</Label>
            <Input
              id="cp-name"
              placeholder="e.g., RVR and JC College of Engineering"
              value={form.collegeName}
              onChange={(e) => setForm((p) => ({ ...p, collegeName: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-code" className="text-xs font-semibold">College Code *</Label>
            <Input
              id="cp-code"
              placeholder="e.g., RVRJC"
              value={form.collegeCode}
              onChange={(e) => setForm((p) => ({ ...p, collegeCode: e.target.value.toUpperCase() }))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-location" className="text-xs font-semibold">Campus Location *</Label>
            <Input
              id="cp-location"
              placeholder="City, State"
              value={form.location}
              onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-website" className="text-xs font-semibold">Official Website *</Label>
            <Input
              id="cp-website"
              placeholder="https://rvrjcce.ac.in"
              value={form.website}
              onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-tpo" className="text-xs font-semibold">Placement Officer (TPO) Name *</Label>
            <Input
              id="cp-tpo"
              placeholder="e.g., Dr. Ramesh Kumar"
              value={form.placementOfficerName}
              onChange={(e) => setForm((p) => ({ ...p, placementOfficerName: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-tpo-email" className="text-xs font-semibold">Placement Office Email</Label>
            <Input
              id="cp-tpo-email"
              type="email"
              value={form.placementOfficerEmail}
              onChange={(e) => setForm((p) => ({ ...p, placementOfficerEmail: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cp-phone" className="text-xs font-semibold">Contact Phone</Label>
            <Input
              id="cp-phone"
              placeholder="+91 ..."
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cp-about" className="text-xs font-semibold">About the Institution</Label>
          <Textarea
            id="cp-about"
            rows={3}
            placeholder="Brief overview for recruiters visiting your institutional profile..."
            value={form.about}
            onChange={(e) => setForm((p) => ({ ...p, about: e.target.value }))}
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-border/70">
          <Label className="text-xs font-semibold">
            Branches Offered {academicYear ? `(${academicYear})` : ""} * ({form.departments.length})
          </Label>
          {form.departments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {form.departments.map((b) => (
                <span
                  key={b}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-foreground"
                >
                  {b}
                  <button type="button" onClick={() => removeBranch(b)} aria-label={`Remove ${b}`} className="text-muted-foreground hover:text-rose-600">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <Input
              placeholder="Add branch (e.g., CSE, CSM, AI&DS, ECE)..."
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addBranch() } }}
              className="h-9 text-sm"
            />
            <Button type="button" variant="outline" onClick={() => addBranch()} className="gap-1 h-9 shrink-0">
              <Plus className="h-4 w-4" /> Add
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {STARTER_BRANCHES.filter((s) => !form.departments.some((d) => d.toLowerCase() === s.toLowerCase())).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => addBranch(b)}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60"
              >
                <Plus className="h-3 w-3" /> {b}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className="gap-2 bg-violet-600 hover:bg-violet-700 text-[#ffffff] border-0">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save College Profile
        </Button>
      </div>
    </form>
  )
}
