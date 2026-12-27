"use client"

import { useState, useEffect } from "react"
import { useTheme } from "next-themes"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Switch } from "@/frontend/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { toast } from "sonner"
import { Loader2, Save, ShieldCheck } from "lucide-react"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"

export function RecruiterSettingsClient() {
  const { theme, setTheme } = useTheme()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: "",
    email: "",
    designation: "",
    timezone: "Asia/Kolkata",
    notificationPreferences: {
      newApplications: true,
      interviewReminders: true,
      weeklySummary: false,
    },
  })

  useEffect(() => {
    fetch("/api/recruiter/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.profile) {
          setForm({
            name: d.profile.name || "",
            email: d.profile.email || "",
            designation: d.profile.designation || "",
            timezone: d.profile.timezone || "Asia/Kolkata",
            notificationPreferences: d.profile.notificationPreferences ?? form.notificationPreferences,
          })
        }
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch("/api/recruiter/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          designation: form.designation,
          timezone: form.timezone,
          notificationPreferences: form.notificationPreferences,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error || "Failed to save")
      toast.success("Settings saved.")
    } catch (e: any) {
      toast.error(e?.message || "Could not save settings.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Settings"
        description="Manage your recruiter profile, display preferences, notification settings, and account security."
        actions={
          <Button
            size="sm"
            onClick={handleSave}
            disabled={saving || loading}
            className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED] text-[#ffffff] border-0"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
            Save Changes
          </Button>
        }
      />

      <div className="grid gap-6 max-w-3xl">
        {/* Recruiter Profile */}
        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-base font-semibold text-foreground">Recruiter Profile</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rs-name" className="text-xs font-medium">Full Name</Label>
              <Input id="rs-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rs-desig" className="text-xs font-medium">Designation</Label>
              <Input id="rs-desig" placeholder="e.g., Talent Acquisition Lead" value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rs-email" className="text-xs font-medium">Work Email (read-only)</Label>
              <Input id="rs-email" value={form.email} readOnly className="bg-muted/40" />
            </div>
          </div>
        </section>

        {/* Preferences */}
        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-base font-semibold text-foreground">Preferences</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Theme</Label>
              <Select value={theme ?? "dark"} onValueChange={(v) => setTheme(v)}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                  <SelectItem value="system">System</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Time Zone</Label>
              <Select value={form.timezone} onValueChange={(v) => setForm((f) => ({ ...f, timezone: v }))}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Asia/Kolkata">India Standard Time (IST)</SelectItem>
                  <SelectItem value="UTC">UTC</SelectItem>
                  <SelectItem value="America/New_York">Eastern Time (US)</SelectItem>
                  <SelectItem value="Europe/London">London (GMT/BST)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-border/70">
            {[
              ["newApplications", "New application alerts", "Notify when candidates apply to open postings."],
              ["interviewReminders", "Interview reminders", "Show reminders before scheduled interviews."],
              ["weeklySummary", "Weekly hiring summary", "Receive a periodic summary of funnel activity."],
            ].map(([key, title, desc]) => (
              <div key={key} className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-foreground">{title}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
                <Switch
                  checked={(form.notificationPreferences as any)[key]}
                  onCheckedChange={(v) =>
                    setForm((f) => ({
                      ...f,
                      notificationPreferences: { ...f.notificationPreferences, [key]: v },
                    }))
                  }
                />
              </div>
            ))}
          </div>
        </section>

        {/* Security & Data Privacy */}
        <section className="rounded-xl border border-border bg-card p-6 space-y-2">
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Security &amp; Data Isolation
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            All recruiter jobs, applicants, interviews, and talent pools are scoped strictly to your authenticated recruiter account server-side. Password resets and session revocation are managed through your institution&apos;s sign-in flow.
          </p>
        </section>
      </div>
    </div>
  )
}
