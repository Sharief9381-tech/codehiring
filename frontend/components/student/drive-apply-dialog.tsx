"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Textarea } from "@/frontend/components/ui/textarea"
import { Loader2, FileText, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react"

interface DriveApplyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  drive: {
    id: string
    title: string
    companyName?: string
    requiresResume?: boolean
  } | null
  onSubmitted: () => void | Promise<void>
}

export function DriveApplyDialog({
  open,
  onOpenChange,
  drive,
  onSubmitted,
}: DriveApplyDialogProps) {
  const [loadingProfile, setLoadingProfile] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [hasResumeFile, setHasResumeFile] = useState(false)
  const [resumeFileName, setResumeFileName] = useState("")
  const [form, setForm] = useState({
    phone: "",
    rollNumber: "",
    branch: "",
    graduationYear: "",
    cgpa: "",
    resumeUrl: "",
    coverNote: "",
  })

  useEffect(() => {
    if (!open) return
    setLoadingProfile(true)
    fetch("/api/student/profile", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const u = data?.user
        if (!u) return
        setHasResumeFile(Boolean(u.resumeFile?.fileName))
        setResumeFileName(u.resumeFile?.fileName || "")
        setForm({
          phone: u.phone || "",
          rollNumber: u.rollNumber || "",
          branch: u.branch || "",
          graduationYear: u.graduationYear ? String(u.graduationYear) : "",
          cgpa: typeof u.cgpa === "number" ? String(u.cgpa) : "",
          resumeUrl: u.resumeUrl || "",
          coverNote: "",
        })
      })
      .catch(() => {})
      .finally(() => setLoadingProfile(false))
  }, [open])

  if (!drive) return null

  const resumeRequired = drive.requiresResume !== false
  const hasAnyResume = hasResumeFile || /^https?:\/\//i.test(form.resumeUrl.trim())

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (resumeRequired && !hasAnyResume) {
      toast.error("Please upload your resume in Resume Studio or paste a valid resume URL (https://...).")
      return
    }
    const cgpaNum = Number(form.cgpa)
    if (form.cgpa.trim() === "" || Number.isNaN(cgpaNum) || cgpaNum < 0 || cgpaNum > 10) {
      toast.error("Please enter a valid CGPA between 0 and 10.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/drives/${drive.id}/apply`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: form.phone.trim(),
          rollNumber: form.rollNumber.trim().toUpperCase(),
          branch: form.branch.trim(),
          graduationYear: Number(form.graduationYear) || undefined,
          cgpa: cgpaNum,
          resumeUrl: form.resumeUrl.trim(),
          coverNote: form.coverNote.trim(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Could not submit application.")
        return
      }
      toast.success(`Applied to ${drive.title}${drive.companyName ? ` at ${drive.companyName}` : ""}!`)
      onOpenChange(false)
      await onSubmitted()
    } catch {
      toast.error("Network error while applying.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg w-[95vw] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Apply for {drive.title}</DialogTitle>
          <DialogDescription>
            {drive.companyName ? `${drive.companyName} · ` : ""}Confirm your required details and resume before submitting.
          </DialogDescription>
        </DialogHeader>

        {loadingProfile ? (
          <div className="flex items-center justify-center py-10 gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your saved details...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            {/* Resume Status */}
            <div
              className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                hasAnyResume
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  : resumeRequired
                    ? "border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                    : "border-border bg-muted/30 text-muted-foreground"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {hasAnyResume ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {hasResumeFile
                        ? `Uploaded resume attached: ${resumeFileName}`
                        : /^https?:\/\//i.test(form.resumeUrl.trim())
                          ? "Resume link provided"
                          : resumeRequired
                            ? "Resume required for this drive"
                            : "Resume optional"}
                    </p>
                    {!hasResumeFile && (
                      <p className="opacity-90 mt-0.5">
                        Upload a PDF/DOCX in Resume Studio or paste a public resume link below.
                      </p>
                    )}
                  </div>
                </div>
                <Link
                  href="/student/resume"
                  className="inline-flex items-center gap-1 font-semibold underline shrink-0"
                >
                  <FileText className="h-3.5 w-3.5" /> Resume
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="da-phone" className="text-xs font-medium">Phone Number *</Label>
                <Input
                  id="da-phone"
                  placeholder="+91 9876543210"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="da-roll" className="text-xs font-medium">Roll / Enrollment No. *</Label>
                <Input
                  id="da-roll"
                  placeholder="e.g., Y22CS174"
                  value={form.rollNumber}
                  onChange={(e) => setForm((p) => ({ ...p, rollNumber: e.target.value.toUpperCase() }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="da-branch" className="text-xs font-medium">Branch *</Label>
                <Input
                  id="da-branch"
                  placeholder="e.g., CSE"
                  value={form.branch}
                  onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="da-year" className="text-xs font-medium">Graduation Year *</Label>
                <Input
                  id="da-year"
                  type="number"
                  placeholder="2026"
                  value={form.graduationYear}
                  onChange={(e) => setForm((p) => ({ ...p, graduationYear: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="da-cgpa" className="text-xs font-medium">Current CGPA (0–10) *</Label>
                <Input
                  id="da-cgpa"
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  placeholder="e.g., 8.4"
                  value={form.cgpa}
                  onChange={(e) => setForm((p) => ({ ...p, cgpa: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="da-resume" className="text-xs font-medium">
                Resume Link {hasResumeFile ? "(optional — uploaded resume already attached)" : resumeRequired ? "*" : "(optional)"}
              </Label>
              <Input
                id="da-resume"
                type="url"
                placeholder="https://drive.google.com/..."
                value={form.resumeUrl}
                onChange={(e) => setForm((p) => ({ ...p, resumeUrl: e.target.value }))}
                required={resumeRequired && !hasResumeFile}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="da-note" className="text-xs font-medium">Note for Recruiter / Placement Cell (optional)</Label>
              <Textarea
                id="da-note"
                rows={2}
                placeholder="Briefly highlight relevant projects or availability..."
                value={form.coverNote}
                onChange={(e) => setForm((p) => ({ ...p, coverNote: e.target.value }))}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting || (resumeRequired && !hasAnyResume)}
                className="gap-1.5 bg-violet-600 hover:bg-violet-700 text-[#ffffff] border-0"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Submit Application
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
