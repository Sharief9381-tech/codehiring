"use client"

import { useState } from "react"
import { Flag, Ban, CheckCircle2, AlertTriangle } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/frontend/components/ui/dialog"
import { Button } from "@/frontend/components/ui/button"

const CATEGORIES = [
  { value: "payment_demand", label: "Payment / Fee Demand" },
  { value: "fake_job", label: "Fake Job Listing" },
  { value: "fake_company", label: "Fake Company / Impersonation" },
  { value: "impersonation", label: "Account Impersonation" },
  { value: "spam_message", label: "Spam Message or Call" },
  { value: "harassment", label: "Harassment or Abuse" },
  { value: "recruiter", label: "Suspicious Recruiter" },
  { value: "student", label: "Student Misconduct" },
  { value: "college", label: "Institution Issue" },
  { value: "other", label: "Other Safety Concern" },
]

export interface ReportDialogProps {
  targetEntityType: "user" | "recruiter" | "student" | "college" | "company" | "job" | "drive" | "message" | "conversation"
  targetEntityId: string
  targetLabel?: string
  defaultCategory?: string
  triggerLabel?: string
  showBlockOption?: boolean
}

export function ReportDialog({
  targetEntityType,
  targetEntityId,
  targetLabel,
  defaultCategory = "fake_job",
  triggerLabel = "Report",
  showBlockOption = false,
}: ReportDialogProps) {
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState(defaultCategory)
  const [description, setDescription] = useState("")
  const [evidenceUrl, setEvidenceUrl] = useState("")
  const [alsoBlock, setAlsoBlock] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [reportRef, setReportRef] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (description.trim().length < 10) {
      setError("Please describe the issue in at least 10 characters.")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/safety/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          description: description.trim(),
          targetEntityType,
          targetEntityId,
          targetLabel,
          evidenceUrls: evidenceUrl.trim() ? [evidenceUrl.trim()] : [],
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Unable to submit report right now.")
        return
      }
      if (alsoBlock && showBlockOption) {
        await fetch("/api/safety/blocks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId: targetEntityId, reason: "Blocked while reporting" }),
        }).catch(() => {})
      }
      setReportRef(String(data.reportRef || "SUBMITTED"))
    } catch {
      setError("Network error while submitting report.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) { setError(""); setReportRef(null) } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 text-rose-600 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/10">
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Report {targetLabel ? `“${targetLabel}”` : targetEntityType}</DialogTitle>
          <DialogDescription>
            Your identity is kept confidential from the reported party and visible only to authorized moderators.
          </DialogDescription>
        </DialogHeader>

        {reportRef ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Report Submitted
            </div>
            <p className="text-muted-foreground">
              Reference ID: <span className="font-mono font-semibold text-foreground">{reportRef}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Our Trust &amp; Safety moderators will review your report. Never share OTPs, banking credentials, or payments.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="report-category">Category</label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="report-desc">Description</label>
              <textarea
                id="report-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, including any fee request, suspicious link, or impersonation detail..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="report-evidence">
                Supporting evidence URL <span className="text-xs text-muted-foreground">(optional)</span>
              </label>
              <input
                id="report-evidence"
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            {showBlockOption && (
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="rounded border-border"
                />
                <Ban className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                Also block this user and revoke future contact permissions
              </label>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting} className="bg-rose-600 hover:bg-rose-700 text-white">
                {submitting ? "Submitting..." : "Submit Report"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
