"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ShieldAlert, ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"

const TABS = [
  "Overview",
  "Reports",
  "Suspicious Activity",
  "Recruiter Verification",
  "College Verification",
  "Reported Jobs",
  "Spam Management",
  "Suspended Accounts",
  "Appeals",
  "Audit History",
] as const

type Tab = (typeof TABS)[number]

interface PendingModerationAction {
  actionType: string
  reportRef?: string
  targetUserId?: string
  appealId?: string
}

interface TrustSafetyRecord {
  reportRef?: string
  category?: string
  targetLabel?: string
  targetEntityId?: string
  priority?: string
  status?: string
  alertId?: string
  summary?: string
  severity?: string
  eventType?: string
  createdAt?: string
  companyId?: string
  legalName?: string
  corporateEmailDomain?: string
  verificationStatus?: string
  collegeId?: string
  officialName?: string
  emailDomain?: string
  userId?: string
  name?: string
  role?: string
  reason?: string
  appealId?: string
  action?: string
  entityType?: string
  entityId?: string
}

interface TrustSafetyPayload {
  metrics: Record<string, number>
  reports: TrustSafetyRecord[]
  alerts: TrustSafetyRecord[]
  appeals: TrustSafetyRecord[]
  suspendedAccounts: TrustSafetyRecord[]
  auditLogs: TrustSafetyRecord[]
  colleges: TrustSafetyRecord[]
  companies: TrustSafetyRecord[]
}

export default function AdminTrustSafetyPage() {
  const [tab, setTab] = useState<Tab>("Overview")
  const [data, setData] = useState<TrustSafetyPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [actionMsg, setActionMsg] = useState("")
  const [reasonDraft, setReasonDraft] = useState("")
  const [pendingAction, setPendingAction] = useState<PendingModerationAction | null>(null)
  const [actionBusy, setActionBusy] = useState(false)

  const load = useCallback(async (q = "") => {
    setLoading(true)
    setError("")
    try {
      const url = q.trim() ? `/api/admin/trust-safety?q=${encodeURIComponent(q.trim())}` : "/api/admin/trust-safety"
      const res = await fetch(url)
      if (res.status === 401 || res.status === 403) {
        setError("Administrator access required.")
        return
      }
      if (!res.ok) {
        setError("Failed to load Trust & Safety data.")
        return
      }
      setData(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch("/api/admin/trust-safety")
      .then(async (res) => {
        if (!active) return
        if (res.status === 401 || res.status === 403) {
          setError("Administrator access required.")
          return
        }
        if (!res.ok) {
          setError("Failed to load Trust & Safety data.")
          return
        }
        setData(await res.json())
      })
      .catch(() => {
        if (active) setError("Failed to load Trust & Safety data.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const runModerationAction = (payload: PendingModerationAction) => {
    setError("")
    setActionMsg("")
    setPendingAction(payload)
  }

  const confirmModerationAction = async () => {
    if (!pendingAction) return
    const reason = reasonDraft.trim()
    if (reason.length < 5) {
      setError("A documented reason of at least 5 characters is required.")
      return
    }
    setActionBusy(true)
    setError("")
    setActionMsg("")
    try {
      const res = await fetch("/api/admin/trust-safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...pendingAction, reason, confirmed: true }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(body.error || "Moderation action failed.")
        return
      }
      const type = pendingAction.actionType
      setPendingAction(null)
      setReasonDraft("")
      setActionMsg(`Action "${type}" recorded.`)
      void load(search)
    } finally {
      setActionBusy(false)
    }
  }

  const m = data?.metrics ?? {}
  const metricCards = [
    ["Pending Reports", m.pendingReports ?? 0],
    ["Reports Today", m.reportsToday ?? 0],
    ["Awaiting Review", m.awaitingReview ?? 0],
    ["Reported Recruiters", m.reportedRecruiters ?? 0],
    ["Reported Companies", m.reportedCompanies ?? 0],
    ["Reported Jobs", m.reportedJobs ?? 0],
    ["Spam Complaints", m.spamComplaints ?? 0],
    ["Suspended Accounts", m.suspendedAccounts ?? 0],
    ["Pending Appeals", m.pendingAppeals ?? 0],
    ["Resolved Reports", m.resolvedReports ?? 0],
  ]

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Admin Portal
          </Link>
          <span className="text-xs text-muted-foreground">Real database-backed moderation console</span>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-6 py-8 space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <ShieldAlert className="h-4 w-4" /> Admin
          </div>
          <h1 className="text-3xl font-bold text-foreground">Trust &amp; Safety</h1>
          <p className="text-sm text-muted-foreground">
            Review abuse reports, scam alerts, verifications, appeals, suspensions, and immutable audit history.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </div>
        )}
        {actionMsg && (
          <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {actionMsg}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading Trust &amp; Safety records...</p>
        ) : !data ? null : (
          <>
            {tab === "Overview" && (
              <div className="grid gap-4 grid-cols-2 md:grid-cols-5">
                {metricCards.map(([label, val]) => (
                  <div key={String(label)} className="rounded-xl border border-border bg-card p-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-2xl font-bold text-foreground mt-1">{val}</p>
                  </div>
                ))}
              </div>
            )}

            {(tab === "Reports" || tab === "Reported Jobs" || tab === "Spam Management") && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search report ID or category..."
                    className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground w-64"
                  />
                  <Button size="sm" variant="outline" onClick={() => void load(search)}>Search</Button>
                </div>
                {data.reports.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No reports found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-4">Report ID</th>
                          <th className="py-2 pr-4">Category</th>
                          <th className="py-2 pr-4">Entity</th>
                          <th className="py-2 pr-4">Priority</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.reports
                          .filter((r) =>
                            tab === "Reported Jobs"
                              ? r.category === "fake_job"
                              : tab === "Spam Management"
                                ? r.category === "spam_message"
                                : true,
                          )
                          .map((r) => (
                            <tr key={r.reportRef}>
                              <td className="py-2.5 pr-4 font-mono font-semibold text-foreground">{r.reportRef}</td>
                              <td className="py-2.5 pr-4 capitalize">{String(r.category).replace(/_/g, " ")}</td>
                              <td className="py-2.5 pr-4">{r.targetLabel || r.targetEntityId}</td>
                              <td className="py-2.5 pr-4 capitalize">{r.priority}</td>
                              <td className="py-2.5 pr-4 capitalize">{String(r.status).replace(/_/g, " ")}</td>
                              <td className="py-2.5 flex flex-wrap gap-1.5">
                                <Button size="sm" variant="outline" onClick={() => runModerationAction({ actionType: "resolve_report", reportRef: r.reportRef })}>Resolve</Button>
                                <Button size="sm" variant="outline" onClick={() => runModerationAction({ actionType: "reject_report", reportRef: r.reportRef })}>Dismiss</Button>
                                <Button size="sm" variant="outline" onClick={() => runModerationAction({ actionType: "request_clarification", reportRef: r.reportRef })}>Clarify</Button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === "Suspicious Activity" && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                {data.alerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No active safety alerts.</p>
                ) : (
                  data.alerts.map((a) => (
                    <div key={a.alertId} className="rounded-lg border border-border p-3.5 flex flex-wrap justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">{a.summary}</p>
                        <p className="text-muted-foreground capitalize">{a.alertId} · {a.severity} · {a.eventType}</p>
                      </div>
                      <span className="text-muted-foreground">{a.createdAt ? new Date(a.createdAt).toLocaleString() : "—"}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "Recruiter Verification" && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                {data.companies.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No registered companies.</p>
                ) : (
                  data.companies.map((c) => (
                    <div key={c.companyId} className="rounded-lg border border-border p-3.5 flex justify-between text-xs">
                      <div>
                        <p className="font-semibold text-foreground">{c.legalName}</p>
                        <p className="text-muted-foreground">{c.corporateEmailDomain}</p>
                      </div>
                      <span className="capitalize font-medium">{String(c.verificationStatus).replace(/_/g, " ")}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "College Verification" && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                {data.colleges.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No registered colleges.</p>
                ) : (
                  data.colleges.map((c) => (
                    <div key={c.collegeId} className="rounded-lg border border-border p-3.5 flex justify-between text-xs">
                      <div>
                        <p className="font-semibold text-foreground">{c.officialName}</p>
                        <p className="text-muted-foreground">{c.emailDomain}</p>
                      </div>
                      <span className="capitalize font-medium">{String(c.verificationStatus).replace(/_/g, " ")}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "Suspended Accounts" && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                {data.suspendedAccounts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No suspended accounts.</p>
                ) : (
                  data.suspendedAccounts.map((u) => (
                    <div key={u.userId} className="rounded-lg border border-border p-3.5 flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">{u.name} ({u.role})</p>
                        <p className="text-muted-foreground">Reason: {u.reason || "Not recorded"}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => runModerationAction({ actionType: "restore_account", targetUserId: u.userId })}>
                        Restore Account
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "Appeals" && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                {data.appeals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No moderation appeals submitted.</p>
                ) : (
                  data.appeals.map((ap) => (
                    <div key={ap.appealId} className="rounded-lg border border-border p-3.5 flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-foreground">{ap.appealId} (Report {ap.reportRef})</p>
                        <p className="text-muted-foreground">{ap.reason}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => runModerationAction({ actionType: "review_appeal", appealId: ap.appealId, reportRef: ap.reportRef })}>
                        Record Review
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === "Audit History" && (
              <div className="rounded-xl border border-border bg-card p-5 space-y-2">
                {data.auditLogs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
                ) : (
                  data.auditLogs.map((l, i) => (
                    <div key={`${l.createdAt}-${i}`} className="border-b border-border/60 pb-2 text-xs flex flex-wrap justify-between gap-2">
                      <span><strong>{l.action}</strong> · {l.entityType} ({l.entityId})</span>
                      <span className="text-muted-foreground">{l.createdAt ? new Date(l.createdAt).toLocaleString() : "—"}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      <Dialog open={pendingAction !== null} onOpenChange={(open) => { if (!open) setPendingAction(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Moderation Action</DialogTitle>
            <DialogDescription>
              Document the reason for <span className="font-mono font-semibold">{pendingAction?.actionType}</span>. Every moderation decision is permanently audit logged.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="moderation-reason" className="text-xs font-medium text-foreground">
              Moderation reason (minimum 5 characters)
            </label>
            <textarea
              id="moderation-reason"
              rows={3}
              maxLength={500}
              value={reasonDraft}
              onChange={(e) => setReasonDraft(e.target.value)}
              placeholder="Document the evidence or review outcome..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={actionBusy} onClick={() => setPendingAction(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={actionBusy || reasonDraft.trim().length < 5} onClick={() => void confirmModerationAction()}>
              {actionBusy ? "Recording..." : "Confirm & Audit Log"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
