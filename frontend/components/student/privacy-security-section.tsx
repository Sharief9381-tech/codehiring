"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  ShieldCheck,
  Download,
  Trash2,
  Loader2,
  AlertTriangle,
  EyeOff,
  Lock,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { Switch } from "@/frontend/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"

interface PrivacyPrefs {
  allowPublicProfile: boolean
  allowPeerComparison: boolean
  allowCrossCollegeComparison: boolean
  allowRecruiterDiscovery: boolean
  showContactToRecruiters: boolean
}

const DEFAULT_PREFS: PrivacyPrefs = {
  allowPublicProfile: false,
  allowPeerComparison: false,
  allowCrossCollegeComparison: false,
  allowRecruiterDiscovery: false,
  showContactToRecruiters: false,
}

const PRIVACY_ITEMS: Array<{
  key: keyof PrivacyPrefs
  title: string
  description: string
  disabledWhen?: (p: PrivacyPrefs) => boolean
}> = [
  {
    key: "allowPublicProfile",
    title: "Public profile visibility",
    description:
      "Allow your name, branch, graduation year, skills, and aggregate coding counts to appear on public directory and share pages. Never exposes email, phone, roll number, CGPA, or resume.",
  },
  {
    key: "allowPeerComparison",
    title: "Student comparison visibility",
    description:
      "Allow verified fellow students to search and compare coding statistics, skills, and contest ratings with you. Never shares academic records, contacts, or resumes.",
  },
  {
    key: "allowCrossCollegeComparison",
    title: "Cross-college comparison",
    description:
      "Allow consenting students from other verified colleges to include you in peer comparisons (requires student comparison visibility enabled).",
    disabledWhen: (p) => !p.allowPeerComparison,
  },
  {
    key: "allowRecruiterDiscovery",
    title: "Recruiter discoverability",
    description:
      "Allow verified recruiters to discover your coding profile and skills in Talent Search. Your existing job/drive applications remain visible to the hiring organization.",
  },
  {
    key: "showContactToRecruiters",
    title: "Share contact information on discovery",
    description:
      "Allow discovering recruiters to view your email and phone number before you apply. Leave off to share contact details only when you submit an application.",
    disabledWhen: (p) => !p.allowRecruiterDiscovery,
  },
]

export function PrivacySecuritySection() {
  const [prefs, setPrefs] = useState<PrivacyPrefs>(DEFAULT_PREFS)
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)

  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePhrase, setDeletePhrase] = useState("")
  const [deletePassword, setDeletePassword] = useState("")
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let active = true
    fetch("/api/student/privacy", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load privacy preferences.")
        return res.json()
      })
      .then((data) => {
        if (!active) return
        const p = data?.privacySettings ?? {}
        setPrefs({
          allowPublicProfile: p.allowPublicProfile === true,
          allowPeerComparison: p.allowPeerComparison === true,
          allowCrossCollegeComparison: p.allowCrossCollegeComparison === true,
          allowRecruiterDiscovery: p.allowRecruiterDiscovery === true,
          showContactToRecruiters: p.showContactToRecruiters === true,
        })
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : "Failed to load privacy settings.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const updatePref = async (key: keyof PrivacyPrefs, value: boolean) => {
    setSavingKey(key)
    setError(null)
    const previous = prefs
    const next: PrivacyPrefs = {
      ...prefs,
      [key]: value,
      ...(key === "allowPeerComparison" && !value ? { allowCrossCollegeComparison: false } : {}),
      ...(key === "allowRecruiterDiscovery" && !value ? { showContactToRecruiters: false } : {}),
    }
    setPrefs(next)
    try {
      const payload: Record<string, boolean> = { [key]: value }
      if (key === "allowPeerComparison" && !value) payload.allowCrossCollegeComparison = false
      if (key === "allowRecruiterDiscovery" && !value) payload.showContactToRecruiters = false

      const res = await fetch("/api/student/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Could not update preference.")
      toast.success("Privacy preference saved.")
    } catch (err) {
      setPrefs(previous)
      const msg = err instanceof Error ? err.message : "Update failed."
      setError(msg)
      toast.error(msg)
    } finally {
      setSavingKey(null)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    setError(null)
    try {
      const res = await fetch("/api/student/data-export", { cache: "no-store" })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || "Could not export data.")
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = "codehiring-my-data.json"
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success("Your personal data archive was downloaded.")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Export failed."
      setError(msg)
      toast.error(msg)
    } finally {
      setExporting(false)
    }
  }

  const handleWithdrawAll = async () => {
    setWithdrawing(true)
    setError(null)
    try {
      const res = await fetch("/api/student/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ withdrawAllConsent: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Could not withdraw consent.")
      setPrefs(DEFAULT_PREFS)
      setWithdrawOpen(false)
      toast.success("All optional visibility and sharing consents were withdrawn.")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to withdraw consent."
      setError(msg)
      toast.error(msg)
    } finally {
      setWithdrawing(false)
    }
  }

  const handleDeleteAccount = async () => {
    setDeleting(true)
    setError(null)
    try {
      const res = await fetch("/api/student/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation: deletePhrase.trim(),
          currentPassword: deletePassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Account deletion failed.")
      toast.success("Your account has been permanently deleted.")
      window.location.assign("/login")
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Account deletion failed."
      setError(msg)
      toast.error(msg)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section
      aria-labelledby="privacy-security-heading"
      className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-xs space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2
            id="privacy-security-heading"
            className="text-base font-bold text-foreground flex items-center gap-2"
          >
            <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            Privacy &amp; Security
          </h2>
          <p className="text-xs text-muted-foreground max-w-2xl">
            All optional visibility settings are off by default. Verified college staff retain access only to authorized placement records for verified members, and employers can view only applications you submit.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExport}
          disabled={exporting}
          className="gap-1.5 rounded-xl shrink-0"
        >
          {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          Download personal data
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive flex items-center gap-2"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-muted/10">
          {PRIVACY_ITEMS.map((item) => {
            const disabled = Boolean(item.disabledWhen?.(prefs)) || savingKey === item.key
            return (
              <div
                key={item.key}
                className="flex items-start justify-between gap-4 p-4"
              >
                <div className="space-y-1 min-w-0">
                  <Label
                    htmlFor={`privacy-${item.key}`}
                    className="text-sm font-semibold text-foreground cursor-pointer"
                  >
                    {item.title}
                  </Label>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  {savingKey === item.key && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
                  )}
                  <Switch
                    id={`privacy-${item.key}`}
                    checked={prefs[item.key]}
                    disabled={disabled}
                    onCheckedChange={(checked) => updatePref(item.key, checked)}
                    aria-label={item.title}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Changes take effect immediately across public, peer, and recruiter APIs.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWithdrawOpen(true)}
            className="gap-1.5 rounded-xl"
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            Withdraw optional consent
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => {
              setDeletePhrase("")
              setDeletePassword("")
              setDeleteOpen(true)
            }}
            className="gap-1.5 rounded-xl"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete account
          </Button>
        </div>
      </div>

      {/* Withdraw optional consent dialog */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw all optional consent?</DialogTitle>
            <DialogDescription>
              This immediately turns off public profile listing, student comparisons, recruiter discoverability, and contact sharing. Existing applications and verified college records are unaffected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setWithdrawOpen(false)} disabled={withdrawing}>
              Cancel
            </Button>
            <Button onClick={handleWithdrawAll} disabled={withdrawing} className="gap-1.5">
              {withdrawing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Withdraw consent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permanent account deletion dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Delete your account permanently
            </DialogTitle>
            <DialogDescription>
              Your profile, active sessions, notifications, and shortlist entries will be removed, and personal identifiers on existing applications will be anonymized. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm-phrase" className="text-xs font-medium">
                Type <span className="font-mono font-bold">DELETE MY ACCOUNT</span> to confirm
              </Label>
              <Input
                id="delete-confirm-phrase"
                value={deletePhrase}
                onChange={(e) => setDeletePhrase(e.target.value)}
                placeholder="DELETE MY ACCOUNT"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm-password" className="text-xs font-medium">
                Current password
              </Label>
              <Input
                id="delete-confirm-password"
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Enter your current password"
                autoComplete="current-password"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={
                deleting ||
                deletePhrase.trim() !== "DELETE MY ACCOUNT" ||
                !deletePassword
              }
              className="gap-1.5"
            >
              {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Permanently delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
