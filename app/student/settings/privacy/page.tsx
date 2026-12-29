"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Lock, ArrowLeft, ShieldCheck, AlertTriangle, EyeOff, Ban, Bell, Flag } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

const NOTIFICATION_TOGGLES: Array<{ key: string; label: string; desc: string }> = [
  { key: "messages", label: "Direct messages", desc: "Receive notifications for new in-platform messages." },
  { key: "connectionRequests", label: "Connection requests", desc: "Notify when verified recruiters send connection or hiring requests." },
  { key: "interviewInvitations", label: "Interview invitations", desc: "Notify when interviews are scheduled, updated, or cancelled." },
  { key: "securityAlerts", label: "Security alerts", desc: "Notify on new sign-ins, MFA changes, and account security events." },
  { key: "marketingCommunications", label: "Marketing updates", desc: "Optional product announcements and tips. Disabled by default." },
]

const TOGGLES: Array<{ key: string; label: string; desc: string }> = [
  { key: "allowPublicProfile", label: "Public profile visibility", desc: "Allow your coding summary (no contact details) to appear at your public profile URL." },
  { key: "allowRecruiterDiscovery", label: "Recruiter discoverability", desc: "Allow verified recruiters to discover your profile in Talent Search." },
  { key: "allowCodingStatsVisibility", label: "Coding statistics visibility", desc: "Show connected platform problem counts and ratings to authorized viewers." },
  { key: "allowPeerComparison", label: "Student comparison participation", desc: "Allow same-college students to compare coding stats with you." },
  { key: "allowCrossCollegeComparison", label: "Cross-college comparison", desc: "Allow students outside your college to include you in comparisons." },
  { key: "allowDirectMessages", label: "Direct recruiter messages", desc: "Allow verified recruiters to send you in-platform message requests." },
  { key: "allowInterviewInvitations", label: "Interview invitations", desc: "Allow verified recruiters to send interview invitations." },
  { key: "showPhoneToRecruiters", label: "Phone number sharing", desc: "Allow approved recruiters to request your phone number (never auto-disclosed)." },
  { key: "showEmailToRecruiters", label: "Email address sharing", desc: "Allow approved recruiters to request your email address (never auto-disclosed)." },
  { key: "showResumeToRecruiters", label: "Resume sharing", desc: "Allow approved recruiters to request access to your resume." },
  { key: "allowCollegeVisibility", label: "College visibility", desc: "Allow your verified college placement cell to view your institutional record." },
  { key: "allowMarketingCommunications", label: "Marketing communications", desc: "Receive optional product updates and tips. Disabled by default." },
]

interface PermissionItem {
  recipientId: string
  fields: string[]
  purpose: string
  status: string
  expiresAt?: string | null
}

interface ConsentLog {
  recipientId: string
  action: string
  fields?: string[]
  createdAt: string
}

interface ReportItem {
  reportRef: string
  category: string
  targetEntityType: string
  targetLabel?: string | null
  status: string
  priority?: string
  resolutionSummary?: string | null
  createdAt: string
}

interface AppealItem {
  appealId: string
  reportRef: string
  status: string
  decisionNote?: string | null
  createdAt: string
}

export default function StudentPrivacyCommunicationPage() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>({})
  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    messages: true,
    connectionRequests: true,
    interviewInvitations: true,
    securityAlerts: true,
    marketingCommunications: false,
  })
  const [permissions, setPermissions] = useState<PermissionItem[]>([])
  const [history, setHistory] = useState<ConsentLog[]>([])
  const [blocks, setBlocks] = useState<Array<{ blockedId: string; createdAt: string }>>([])
  const [reports, setReports] = useState<ReportItem[]>([])
  const [appeals, setAppeals] = useState<AppealItem[]>([])
  const [appealReportRef, setAppealReportRef] = useState("")
  const [appealReason, setAppealReason] = useState("")
  const [appealBusy, setAppealBusy] = useState(false)
  const [previewSample, setPreviewSample] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState("")
  const [error, setError] = useState("")

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [pRes, permRes, bRes, nRes, rRes, aRes] = await Promise.all([
        fetch("/api/student/privacy"),
        fetch("/api/safety/contact-permissions"),
        fetch("/api/safety/blocks"),
        fetch("/api/safety/notification-preferences"),
        fetch("/api/safety/reports"),
        fetch("/api/safety/appeals"),
      ])
      if (pRes.ok) {
        const pd = await pRes.json()
        setPrefs(pd.privacySettings ?? {})
      }
      if (permRes.ok) {
        const cd = await permRes.json()
        setPermissions(Array.isArray(cd.permissions) ? cd.permissions : [])
        setHistory(Array.isArray(cd.history) ? cd.history : [])
      }
      if (bRes.ok) {
        const bd = await bRes.json()
        setBlocks(Array.isArray(bd.blocks) ? bd.blocks : [])
      }
      if (nRes.ok) {
        const nd = await nRes.json()
        if (nd.preferences) setNotifPrefs(nd.preferences)
      }
      if (rRes.ok) {
        const rd = await rRes.json()
        setReports(Array.isArray(rd.reports) ? rd.reports : [])
      }
      if (aRes.ok) {
        const ad = await aRes.json()
        setAppeals(Array.isArray(ad.appeals) ? ad.appeals : [])
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      fetch("/api/student/privacy"),
      fetch("/api/safety/contact-permissions"),
      fetch("/api/safety/blocks"),
      fetch("/api/safety/notification-preferences"),
      fetch("/api/safety/reports"),
      fetch("/api/safety/appeals"),
    ])
      .then(async ([pRes, permRes, bRes, nRes, rRes, aRes]) => {
        if (!active) return
        if (pRes.ok) {
          const pd = await pRes.json()
          if (active) setPrefs(pd.privacySettings ?? {})
        }
        if (permRes.ok) {
          const cd = await permRes.json()
          if (active) {
            setPermissions(Array.isArray(cd.permissions) ? cd.permissions : [])
            setHistory(Array.isArray(cd.history) ? cd.history : [])
          }
        }
        if (bRes.ok) {
          const bd = await bRes.json()
          if (active) setBlocks(Array.isArray(bd.blocks) ? bd.blocks : [])
        }
        if (nRes.ok) {
          const nd = await nRes.json()
          if (active && nd.preferences) setNotifPrefs(nd.preferences)
        }
        if (rRes.ok) {
          const rd = await rRes.json()
          if (active) setReports(Array.isArray(rd.reports) ? rd.reports : [])
        }
        if (aRes.ok) {
          const ad = await aRes.json()
          if (active) setAppeals(Array.isArray(ad.appeals) ? ad.appeals : [])
        }
      })
      .catch(() => {
        if (active) setError("Could not load privacy settings. Please try again.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const togglePref = async (key: string) => {
    const next = !prefs[key]
    setPrefs((prev) => ({ ...prev, [key]: next }))
    setSaving(true)
    setError("")
    setStatusMsg("")
    try {
      const res = await fetch("/api/student/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      })
      if (!res.ok) {
        setPrefs((prev) => ({ ...prev, [key]: !next }))
        setError("Could not save preference.")
      } else {
        setStatusMsg("Privacy preference updated.")
      }
    } finally {
      setSaving(false)
    }
  }

  const toggleNotifPref = async (key: string) => {
    const next = !notifPrefs[key]
    setNotifPrefs((prev) => ({ ...prev, [key]: next }))
    setSaving(true)
    setError("")
    setStatusMsg("")
    try {
      const res = await fetch("/api/safety/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      })
      if (!res.ok) {
        setNotifPrefs((prev) => ({ ...prev, [key]: !next }))
        setError("Could not save notification preference.")
      } else {
        setStatusMsg("Notification preference updated.")
      }
    } finally {
      setSaving(false)
    }
  }

  const submitAppeal = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setStatusMsg("")
    if (appealReportRef.trim().length < 4 || appealReason.trim().length < 15) {
      setError("Enter a valid report reference (e.g., RPT-...) and explain your appeal (minimum 15 characters).")
      return
    }
    setAppealBusy(true)
    try {
      const res = await fetch("/api/safety/appeals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportRef: appealReportRef.trim(),
          reason: appealReason.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Could not submit appeal.")
        return
      }
      setAppealReportRef("")
      setAppealReason("")
      setStatusMsg(`Appeal ${data.appealId ?? ""} submitted for moderator review.`)
      void loadAll()
    } finally {
      setAppealBusy(false)
    }
  }

  const withdrawAll = async () => {
    setSaving(true)
    setError("")
    setStatusMsg("")
    try {
      const res = await fetch("/api/student/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ withdrawAllConsent: true }),
      })
      if (res.ok) {
        setStatusMsg("All optional visibility and active contact consents have been withdrawn.")
        void loadAll()
      } else {
        setError("Failed to withdraw consents.")
      }
    } finally {
      setSaving(false)
    }
  }

  const decidePermission = async (recipientId: string, action: "approve" | "reject" | "withdraw", fields?: string[]) => {
    setError("")
    setStatusMsg("")
    const res = await fetch("/api/safety/contact-permissions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipientId,
        action,
        approvedFields: action === "approve" ? fields : undefined,
        expiresInDays: action === "approve" ? 30 : undefined,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error || "Could not update permission.")
      return
    }
    setStatusMsg(data.note || `Permission ${action}d.`)
    void loadAll()
  }

  const unblock = async (blockedId: string) => {
    const res = await fetch("/api/safety/blocks", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: blockedId }),
    })
    if (res.ok) void loadAll()
  }

  const redactedPreview = previewSample
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[EMAIL REDACTED]")
    .replace(/(?:\+91[\s.-]?|\b0)?[6-9]\d{4}[\s.-]?\d{5}\b/g, "[PHONE REDACTED]")
    .replace(/https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[^\s]+/gi, "[WHATSAPP REDACTED]")

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-5xl px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/student/profile" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Profile
          </Link>
          <Link href="/settings/security" className="text-sm font-medium text-primary hover:underline">
            Account Security &amp; MFA
          </Link>
        </div>
      </div>

      <main className="mx-auto max-w-5xl px-6 py-10 space-y-8">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Lock className="h-4 w-4" aria-hidden="true" /> Student Settings
          </div>
          <h1 className="text-3xl font-bold text-foreground">Privacy &amp; Communication</h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            All personal contact details are private by default. Accepting a recruiter connection never automatically discloses your phone number, email, WhatsApp, address, or resume.
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            Withdrawing consent revokes <strong>all future access immediately</strong>. Please note that information previously downloaded by an authorized recipient cannot be automatically recalled.
          </span>
        </div>

        {statusMsg && (
          <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> {statusMsg}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-foreground">Independent Visibility &amp; Communication Controls</h2>
            <Button variant="outline" size="sm" disabled={saving || loading} onClick={withdrawAll} className="text-rose-600 dark:text-rose-400 border-rose-500/30">
              Withdraw All Optional Consent
            </Button>
          </div>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading preferences...</p>
          ) : (
            <div className="divide-y divide-border">
              {TOGGLES.map((t) => (
                <div key={t.key} className="flex items-start justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-foreground">{t.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(prefs[t.key])}
                    disabled={saving}
                    onClick={() => void togglePref(t.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      prefs[t.key] ? "bg-violet-600" : "bg-muted"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        prefs[t.key] ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-lg font-semibold text-foreground">Recipient-Specific Contact Permissions</h2>
          {permissions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No contact information requests or active grants yet.</p>
          ) : (
            <div className="space-y-3">
              {permissions.map((perm) => (
                <div key={perm.recipientId} className="rounded-lg border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">Recipient: <span className="font-mono text-xs">{perm.recipientId}</span></p>
                    <p className="text-xs text-muted-foreground">Fields: {perm.fields.join(", ")} · Purpose: {perm.purpose}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      Status: <strong>{perm.status}</strong>
                      {perm.expiresAt ? ` · Expires ${new Date(perm.expiresAt).toLocaleDateString()}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {perm.status === "pending" && (
                      <>
                        <Button size="sm" onClick={() => void decidePermission(perm.recipientId, "approve", perm.fields)}>Approve (30d)</Button>
                        <Button size="sm" variant="outline" onClick={() => void decidePermission(perm.recipientId, "reject")}>Reject</Button>
                      </>
                    )}
                    {perm.status === "approved" && (
                      <Button size="sm" variant="outline" className="text-rose-600 dark:text-rose-400" onClick={() => void decidePermission(perm.recipientId, "withdraw")}>
                        Revoke Access
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-foreground">Notification Preferences</h2>
          </div>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading notification preferences...</p>
          ) : (
            <div className="divide-y divide-border">
              {NOTIFICATION_TOGGLES.map((t) => (
                <div key={t.key} className="flex items-start justify-between gap-4 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-foreground">{t.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(notifPrefs[t.key])}
                    disabled={saving}
                    onClick={() => void toggleNotifPref(t.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      notifPrefs[t.key] ? "bg-violet-600" : "bg-muted"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        notifPrefs[t.key] ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">My Safety Reports &amp; Appeals</h2>
            </div>
            <Link href="/safety" className="text-xs font-medium text-primary hover:underline">
              Submit a new safety report
            </Link>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-foreground">Submitted Reports</h3>
              {reports.length === 0 ? (
                <p className="text-xs text-muted-foreground">You have not submitted any safety reports.</p>
              ) : (
                <ul className="space-y-2">
                  {reports.map((r) => (
                    <li key={r.reportRef} className="rounded-lg border border-border p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-foreground">{r.reportRef}</span>
                        <span className="capitalize rounded bg-secondary px-2 py-0.5 text-muted-foreground">{r.status.replace(/_/g, " ")}</span>
                      </div>
                      <p className="text-muted-foreground capitalize">{r.category.replace(/_/g, " ")} · {r.targetEntityType}</p>
                      {r.resolutionSummary && <p className="text-foreground">{r.resolutionSummary}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-foreground">Appeals</h3>
              {appeals.length === 0 ? (
                <p className="text-xs text-muted-foreground">No moderation appeals submitted.</p>
              ) : (
                <ul className="space-y-2">
                  {appeals.map((a) => (
                    <li key={a.appealId} className="rounded-lg border border-border p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-foreground">{a.appealId}</span>
                        <span className="capitalize rounded bg-secondary px-2 py-0.5 text-muted-foreground">{a.status.replace(/_/g, " ")}</span>
                      </div>
                      <p className="text-muted-foreground">Report: <span className="font-mono">{a.reportRef}</span></p>
                      {a.decisionNote && <p className="text-foreground">{a.decisionNote}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <form onSubmit={(e) => void submitAppeal(e)} className="border-t border-border pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Submit an Appeal</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                value={appealReportRef}
                onChange={(e) => setAppealReportRef(e.target.value.toUpperCase().slice(0, 40))}
                placeholder="Report ref (e.g., RPT-XXXX)"
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono text-foreground"
              />
              <input
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value.slice(0, 2000))}
                placeholder="Reason for appeal (min 15 characters)"
                className="sm:col-span-2 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <Button type="submit" size="sm" disabled={appealBusy}>
              {appealBusy ? "Submitting..." : "Submit Appeal"}
            </Button>
          </form>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-3">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-foreground">Redacted Resume Preview</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Paste resume text below to preview how personal emails, phone numbers, and WhatsApp links are stripped before sharing.
          </p>
          <textarea
            rows={4}
            value={previewSample}
            onChange={(e) => setPreviewSample(e.target.value)}
            placeholder="Paste sample resume header text to test contact redaction..."
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          {previewSample && (
            <div className="rounded-lg border border-border bg-secondary/30 p-3 text-xs font-mono whitespace-pre-wrap text-foreground">
              {redactedPreview}
            </div>
          )}
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-6 space-y-3">
            <h2 className="text-base font-semibold text-foreground">Consent History</h2>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No consent events recorded yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {history.slice(0, 12).map((h, i) => (
                  <li key={`${h.createdAt}-${i}`} className="flex items-center justify-between border-b border-border/60 pb-1.5">
                    <span className="capitalize text-foreground">{h.action.replace(/_/g, " ")}</span>
                    <span className="text-muted-foreground">{new Date(h.createdAt).toLocaleDateString()}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-6 space-y-3">
            <h2 className="text-base font-semibold text-foreground inline-flex items-center gap-1.5">
              <Ban className="h-4 w-4 text-muted-foreground" /> Blocked Accounts
            </h2>
            {blocks.length === 0 ? (
              <p className="text-sm text-muted-foreground">No blocked accounts.</p>
            ) : (
              <ul className="space-y-2">
                {blocks.map((b) => (
                  <li key={b.blockedId} className="flex items-center justify-between text-xs border-b border-border/60 pb-2">
                    <span className="font-mono text-foreground">{b.blockedId}</span>
                    <Button size="sm" variant="outline" onClick={() => void unblock(b.blockedId)}>Unblock</Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
