"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/frontend/components/ui/button"
import { Textarea } from "@/frontend/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import { toast } from "sonner"
import {
  ShieldCheck,
  Building2,
  Briefcase,
  AlertTriangle,
  History,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Ban,
  Loader2,
} from "lucide-react"

interface VerificationPayload {
  colleges: any[]
  companies: any[]
  recruiterMemberships: any[]
  duplicateColleges: Array<{ reason: string; key: string; ids: string[]; names: string[] }>
  auditLogs: any[]
}

const STATUS_BADGE: Record<string, string> = {
  verified: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  pending_verification: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  under_review: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25",
  additional_info_required: "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
  suspended: "bg-rose-600/15 text-rose-800 dark:text-rose-300 border-rose-600/30",
}

function StatusPill({ status }: { status: string }) {
  const s = status || "pending_verification"
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[s] ?? "border-border bg-muted text-muted-foreground"}`}>
      {s === "verified" && <ShieldCheck className="h-3 w-3" aria-hidden="true" />}
      {s.replace(/_/g, " ")}
    </span>
  )
}

export function VerificationConsole() {
  const [data, setData] = useState<VerificationPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [actionTarget, setActionTarget] = useState<{
    entityType: "college" | "company" | "recruiter_membership"
    entityId: string
    name: string
    nextStatus: "verified" | "additional_info_required" | "rejected" | "suspended"
  } | null>(null)
  const [reason, setReason] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/verifications", { cache: "no-store" })
      if (!res.ok) throw new Error("Failed")
      setData(await res.json())
    } catch {
      toast.error("Could not load verification console.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const submitAction = async () => {
    if (!actionTarget) return
    const needsReason = ["rejected", "suspended", "additional_info_required"].includes(actionTarget.nextStatus)
    if (needsReason && reason.trim().length < 5) {
      toast.error("Please provide a reason (minimum 5 characters).")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/admin/verifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType: actionTarget.entityType,
          entityId: actionTarget.entityId,
          status: actionTarget.nextStatus,
          reason: reason.trim(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || "Failed to update verification status.")
        return
      }
      toast.success(`${actionTarget.name} marked ${actionTarget.nextStatus.replace(/_/g, " ")}.`)
      setActionTarget(null)
      setReason("")
      void load()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Verification Console</h2>
          <p className="text-xs text-muted-foreground">
            Review college registrations, company identities, recruiter authorizations, duplicate alerts, and audit logs.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} className="gap-1.5">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Duplicate Institution Alerts */}
      {data && data.duplicateColleges.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2">
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Duplicate Institution Detection ({data.duplicateColleges.length})
          </p>
          <ul className="space-y-1 text-xs text-foreground">
            {data.duplicateColleges.map((d, i) => (
              <li key={i}>
                <strong>{d.reason}:</strong> {d.key} — {d.names.join(", ")} ({d.ids.join(", ")})
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-14"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="space-y-6">
          {/* Colleges */}
          <section className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground inline-flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              College Verification Requests ({data?.colleges.length ?? 0})
            </h3>
            {!data || data.colleges.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No college verification records submitted yet.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {data.colleges.map((c) => (
                  <div key={c.collegeId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{c.officialName}</span>
                        <StatusPill status={c.verificationStatus} />
                      </div>
                      <p className="text-muted-foreground">ID: {c.collegeId} · Domain: {c.emailDomain} · Website: {c.website}</p>
                      {c.affiliationId && <p className="text-muted-foreground">Affiliation: {c.affiliationId}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => { setReason(""); setActionTarget({ entityType: "college", entityId: c.collegeId, name: c.officialName, nextStatus: "verified" }) }}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Approve
                      </Button>
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => { setReason(""); setActionTarget({ entityType: "college", entityId: c.collegeId, name: c.officialName, nextStatus: "rejected" }) }}>
                        <XCircle className="h-3.5 w-3.5 text-rose-600" /> Reject
                      </Button>
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => { setReason(""); setActionTarget({ entityType: "college", entityId: c.collegeId, name: c.officialName, nextStatus: "suspended" }) }}>
                        <Ban className="h-3.5 w-3.5 text-rose-700" /> Suspend
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Companies */}
          <section className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground inline-flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Company Verification Requests ({data?.companies.length ?? 0})
            </h3>
            {!data || data.companies.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No company verification records submitted yet.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {data.companies.map((c) => (
                  <div key={c.companyId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{c.legalName}</span>
                        <StatusPill status={c.verificationStatus} />
                        {c.requiresManualPersonalEmailReview && (
                          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400">
                            Personal Email Flag
                          </span>
                        )}
                      </div>
                      <p className="text-muted-foreground">ID: {c.companyId} · Domain: {c.corporateEmailDomain} · Website: {c.website}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => { setReason(""); setActionTarget({ entityType: "company", entityId: c.companyId, name: c.legalName, nextStatus: "verified" }) }}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Approve
                      </Button>
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => { setReason(""); setActionTarget({ entityType: "company", entityId: c.companyId, name: c.legalName, nextStatus: "rejected" }) }}>
                        <XCircle className="h-3.5 w-3.5 text-rose-600" /> Reject
                      </Button>
                      <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => { setReason(""); setActionTarget({ entityType: "company", entityId: c.companyId, name: c.legalName, nextStatus: "suspended" }) }}>
                        <Ban className="h-3.5 w-3.5 text-rose-700" /> Suspend
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Audit Logs */}
          <section className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground inline-flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Administrative Audit Logs ({data?.auditLogs.length ?? 0})
            </h3>
            {!data || data.auditLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No administrative actions recorded yet.</p>
            ) : (
              <div className="divide-y divide-border/60 max-h-72 overflow-y-auto">
                {data.auditLogs.map((a) => (
                  <div key={a._id} className="py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong className="text-foreground">{a.action}</strong> on {a.entityType} ({a.entityId})
                      {a.reason ? ` — "${a.reason}"` : ""}
                    </span>
                    <span className="text-muted-foreground">
                      {a.createdAt ? new Date(a.createdAt).toLocaleString("en-US") : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Recorded Reason Confirmation Dialog */}
      <Dialog open={Boolean(actionTarget)} onOpenChange={(o) => !o && setActionTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {actionTarget?.nextStatus.replace(/_/g, " ")} — {actionTarget?.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              This action is permanently recorded in the administrative audit log. A reason is mandatory for rejections and suspensions.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            placeholder="Record verification evidence or reason for rejection/suspension..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionTarget(null)}>Cancel</Button>
            <Button onClick={() => void submitAction()} disabled={submitting} className="gap-1.5">
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Confirm Action
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
