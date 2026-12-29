"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Lock, ArrowLeft, ShieldCheck, AlertTriangle, EyeOff, Ban } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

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

export default function StudentPrivacyCommunicationPage() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>({})
  const [permissions, setPermissions] = useState<PermissionItem[]>([])
  const [history, setHistory] = useState<ConsentLog[]>([])
  const [blocks, setBlocks] = useState<Array<{ blockedId: string; createdAt: string }>>([])
  const [previewSample, setPreviewSample] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState("")
  const [error, setError] = useState("")

  const loadAll = async () => {
    setLoading(true)
    try {
      const [pRes, permRes, bRes] = await Promise.all([
        fetch("/api/student/privacy"),
        fetch("/api/safety/contact-permissions"),
        fetch("/api/safety/blocks"),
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
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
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

      <div className="mx-auto max-w-5xl px-6 py-10 space-y-8">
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
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> {statusMsg}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300">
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
      </div>
    </div>
  )
}
