"use client"

import { useCallback, useEffect, useState } from "react"
import { BadgeCheck, Plus, AlertTriangle, CheckCircle2, XCircle } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { DashboardHeader } from "@/frontend/components/dashboard/header"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"

interface OfferItem {
  offerId: string
  studentId: string
  roleTitle: string
  packageLpa: number | null
  compensationNote?: string | null
  joiningDate?: string | null
  expiresAt?: string | null
  status: string
  createdAt: string
}

export function RecruiterOffersClient() {
  const [offers, setOffers] = useState<OfferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [formOpen, setFormOpen] = useState(false)

  const [studentId, setStudentId] = useState("")
  const [roleTitle, setRoleTitle] = useState("")
  const [packageLpa, setPackageLpa] = useState("")
  const [joiningDate, setJoiningDate] = useState("")
  const [expiresAt, setExpiresAt] = useState("")
  const [compensationNote, setCompensationNote] = useState("")
  const [withdrawTargetId, setWithdrawTargetId] = useState<string | null>(null)
  const [withdrawReason, setWithdrawReason] = useState("")
  const [withdrawBusy, setWithdrawBusy] = useState(false)

  const loadOffers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/recruiter/offers")
      if (res.ok) {
        const data = await res.json()
        setOffers(Array.isArray(data.offers) ? data.offers : [])
      } else {
        const err = await res.json().catch(() => ({}))
        setError(err.error || "Unable to load offers.")
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch("/api/recruiter/offers")
      .then(async (res) => {
        if (!active) return
        if (res.ok) {
          const data = await res.json()
          setOffers(Array.isArray(data.offers) ? data.offers : [])
        } else {
          const err = await res.json().catch(() => ({}))
          setError(err.error || "Unable to load offers.")
        }
      })
      .catch(() => {
        if (active) setError("Unable to load offers. Please try again.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const issueOffer = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError("")
    setMessage("")
    try {
      const res = await fetch("/api/recruiter/offers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: studentId.trim(),
          roleTitle: roleTitle.trim(),
          packageLpa: packageLpa ? Number(packageLpa) : null,
          joiningDate: joiningDate || undefined,
          expiresAt: expiresAt || undefined,
          compensationNote: compensationNote.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Failed to issue offer.")
        return
      }
      setMessage(`Offer ${data.offer?.offerId ?? ""} issued.`)
      setStudentId("")
      setRoleTitle("")
      setPackageLpa("")
      setJoiningDate("")
      setExpiresAt("")
      setCompensationNote("")
      setFormOpen(false)
      void loadOffers()
    } finally {
      setSubmitting(false)
    }
  }

  const openWithdrawDialog = (offerId: string) => {
    setWithdrawTargetId(offerId)
    setWithdrawReason("")
    setError("")
    setMessage("")
  }

  const confirmWithdrawOffer = async () => {
    if (!withdrawTargetId) return
    const reason = withdrawReason.trim()
    if (reason.length < 5) {
      setError("Please enter a withdrawal reason of at least 5 characters.")
      return
    }
    setWithdrawBusy(true)
    setError("")
    setMessage("")
    try {
      const res = await fetch("/api/recruiter/offers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId: withdrawTargetId, reason }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Could not withdraw offer.")
        return
      }
      const id = withdrawTargetId
      setWithdrawTargetId(null)
      setWithdrawReason("")
      setMessage(`Offer ${id} withdrawn.`)
      void loadOffers()
    } finally {
      setWithdrawBusy(false)
    }
  }

  return (
    <div className="flex flex-col">
      <DashboardHeader
        title="Offers"
        description="Issue, track, and manage formal job offers linked to verified records"
      />
      <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full space-y-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {loading ? "Loading..." : `${offers.length} offer${offers.length === 1 ? "" : "s"}`}
          </p>
          <Button onClick={() => setFormOpen((o) => !o)} className="gap-1.5">
            <Plus className="h-4 w-4" aria-hidden="true" /> {formOpen ? "Close Form" : "Issue Offer"}
          </Button>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {message}
          </div>
        )}

        {formOpen && (
          <form onSubmit={issueOffer} className="rounded-xl border border-border bg-card p-6 grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="ofr-student">Candidate Student ID</label>
              <input id="ofr-student" required value={studentId} onChange={(e) => setStudentId(e.target.value)}
                placeholder="Authorized candidate ID" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="ofr-role">Role Title</label>
              <input id="ofr-role" required minLength={2} value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g., Software Development Engineer" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="ofr-lpa">Annual Package (LPA, optional)</label>
              <input id="ofr-lpa" type="number" step="0.1" min="0" value={packageLpa} onChange={(e) => setPackageLpa(e.target.value)}
                placeholder="e.g., 8.5" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="ofr-join">Joining Date (optional)</label>
              <input id="ofr-join" type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="ofr-exp">Offer Expiry (optional)</label>
              <input id="ofr-exp" type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground" htmlFor="ofr-note">Compensation Breakdown / Notes</label>
              <input id="ofr-note" value={compensationNote} onChange={(e) => setCompensationNote(e.target.value)}
                placeholder="Fixed + variable breakdown (never ask for fees/OTPs)" className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground" />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? "Issuing..." : "Issue Offer"}</Button>
            </div>
          </form>
        )}

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading offers...</p>
          ) : offers.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <BadgeCheck className="h-8 w-8 text-muted-foreground mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No offers issued yet.</p>
              <p className="text-xs text-muted-foreground">Select Issue Offer once a verified candidate completes your hiring process.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                  <tr>
                    <th className="p-3">Offer ID</th>
                    <th className="p-3">Role</th>
                    <th className="p-3">Candidate ID</th>
                    <th className="p-3">Package</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {offers.map((o) => (
                    <tr key={o.offerId}>
                      <td className="p-3 font-mono font-semibold text-foreground">{o.offerId}</td>
                      <td className="p-3 font-medium text-foreground">{o.roleTitle}</td>
                      <td className="p-3 font-mono text-muted-foreground">{o.studentId}</td>
                      <td className="p-3">{typeof o.packageLpa === "number" ? `₹${o.packageLpa} LPA` : "—"}</td>
                      <td className="p-3 capitalize font-medium">{o.status}</td>
                      <td className="p-3">
                        {o.status === "issued" && (
                          <Button size="sm" variant="outline" onClick={() => openWithdrawDialog(o.offerId)} className="gap-1 text-rose-600 dark:text-rose-400">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Withdraw
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Dialog open={withdrawTargetId !== null} onOpenChange={(open) => { if (!open) setWithdrawTargetId(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Withdraw Offer</DialogTitle>
            <DialogDescription>
              Provide a documented reason to withdraw offer <span className="font-mono font-medium">{withdrawTargetId}</span>. This action is audit logged.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="withdraw-reason" className="text-xs font-medium text-foreground">
              Withdrawal reason (minimum 5 characters)
            </label>
            <textarea
              id="withdraw-reason"
              rows={3}
              maxLength={500}
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
              placeholder="Explain why this offer is being withdrawn..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={withdrawBusy} onClick={() => setWithdrawTargetId(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={withdrawBusy || withdrawReason.trim().length < 5} onClick={() => void confirmWithdrawOffer()}>
              {withdrawBusy ? "Withdrawing..." : "Confirm Withdraw"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
