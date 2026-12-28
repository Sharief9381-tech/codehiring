"use client"

import { useState, useEffect } from "react"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Textarea } from "@/frontend/components/ui/textarea"
import { toast } from "sonner"
import { Loader2, Save, CheckCircle2, AlertTriangle } from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"

export function CompanyProfileClient() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [form, setForm] = useState({
    designation: "",
    companyName: "",
    companyWebsite: "",
    industry: "",
    companySize: "",
    headquarters: "",
    companyDescription: "",
  })

  useEffect(() => {
    fetch("/api/recruiter/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.profile) {
          setForm({
            designation: d.profile.designation || "",
            companyName: d.profile.companyName || "",
            companyWebsite: d.profile.companyWebsite || "",
            industry: d.profile.industry || "",
            companySize: d.profile.companySize || "",
            headquarters: d.profile.headquarters || "",
            companyDescription: d.profile.companyDescription || "",
          })
        }
        setMissingFields(Array.isArray(d?.missingFields) ? d.missingFields : [])
      })
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/recruiter/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error || "Failed to save")
      setMissingFields(Array.isArray(json?.missingFields) ? json.missingFields : [])
      if (json?.isComplete) {
        toast.success("Company profile saved. All hiring and posting actions are unlocked.")
      } else {
        toast.warning(`Profile saved. Still missing: ${(json?.missingFields || []).join(", ")}`)
      }
    } catch (e: any) {
      toast.error(e?.message || "Could not save company profile.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Company Profile"
        description="Complete all required company details below before posting jobs, creating hiring drives, scheduling interviews, or building talent pools."
        actions={
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || loading}
            className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
            Save Profile
          </Button>
        }
      />

      {!loading && (
        missingFields.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 max-w-3xl">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            All required company profile details are saved. Hiring actions are enabled.
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300 max-w-3xl">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Required before posting or hiring</p>
              <p className="text-xs mt-0.5">Missing: {missingFields.join(", ")}</p>
            </div>
          </div>
        )
      )}

      <div className="rounded-xl border border-border bg-card p-6 max-w-3xl space-y-5">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-10 rounded-lg bg-muted/60 animate-pulse" />)}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cp-name" className="text-xs font-medium">Company Name *</Label>
              <Input id="cp-name" value={form.companyName} onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-designation" className="text-xs font-medium">Your Designation *</Label>
              <Input id="cp-designation" placeholder="e.g., Talent Acquisition Lead" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-industry" className="text-xs font-medium">Industry *</Label>
              <Input id="cp-industry" placeholder="e.g., Software / Fintech" value={form.industry} onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-size" className="text-xs font-medium">Company Size</Label>
              <Input id="cp-size" placeholder="e.g., 500–1,000 employees" value={form.companySize} onChange={(e) => setForm((f) => ({ ...f, companySize: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-website" className="text-xs font-medium">Website *</Label>
              <Input id="cp-website" placeholder="https://..." value={form.companyWebsite} onChange={(e) => setForm((f) => ({ ...f, companyWebsite: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cp-hq" className="text-xs font-medium">Headquarters *</Label>
              <Input id="cp-hq" placeholder="e.g., Bengaluru, India" value={form.headquarters} onChange={(e) => setForm((f) => ({ ...f, headquarters: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cp-desc" className="text-xs font-medium">Company Description *</Label>
              <Textarea id="cp-desc" rows={4} value={form.companyDescription} onChange={(e) => setForm((f) => ({ ...f, companyDescription: e.target.value }))} placeholder="Summarize your organization, engineering culture, and hiring focus..." />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
