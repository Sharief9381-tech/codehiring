"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { LifeBuoy, CheckCircle2, ArrowLeft, ShieldAlert, Clock } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

interface Ticket {
  ticketRef: string
  category: string
  subject: string
  status: string
  createdAt: string
}

const CATEGORIES = [
  { value: "account_assistance", label: "Account Assistance" },
  { value: "recruiter_verification", label: "Recruiter Verification Assistance" },
  { value: "college_verification", label: "College Verification Assistance" },
  { value: "safety_concern", label: "Report a Safety Concern" },
  { value: "privacy_assistance", label: "Privacy & Data Assistance" },
  { value: "general", label: "General Question" },
]

export default function SupportPage() {
  const [category, setCategory] = useState("account_assistance")
  const [subject, setSubject] = useState("")
  const [description, setDescription] = useState("")
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [createdRef, setCreatedRef] = useState<string | null>(null)
  const [unauth, setUnauth] = useState(false)

  const loadTickets = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/support/tickets")
      if (res.status === 401) {
        setUnauth(true)
        return
      }
      if (res.ok) {
        const data = await res.json()
        setTickets(Array.isArray(data.tickets) ? data.tickets : [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("category")
      if (param && CATEGORIES.some((c) => c.value === param)) setCategory(param)
    }
    void loadTickets()
  }, [])

  const submitTicket = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setCreatedRef(null)
    setSubmitting(true)
    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, subject, description }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Could not submit ticket.")
        return
      }
      setCreatedRef(data.ticketRef)
      setSubject("")
      setDescription("")
      void loadTickets()
    } catch {
      setError("Network error while submitting ticket.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-5xl px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to CodeHiring
          </Link>
          <Link href="/safety" className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" /> Safety Resources
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-6 py-10 space-y-8">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary mb-2">
            <LifeBuoy className="h-4 w-4" aria-hidden="true" /> Help &amp; Support
          </div>
          <h1 className="text-3xl font-bold text-foreground">Support Center</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Submit and track protected support requests. To prevent spam and impersonation, personal staff emails and phone numbers are not exposed.
          </p>
        </div>

        {unauth ? (
          <div className="rounded-xl border border-border bg-card p-6 space-y-3">
            <p className="text-sm text-foreground font-medium">Sign in to submit and track support tickets.</p>
            <div className="flex gap-3">
              <Link href="/login" className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                Sign In
              </Link>
              <Link href="/safety" className="inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground">
                Official India Safety Helplines
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <form onSubmit={submitTicket} className="rounded-xl border border-border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold text-foreground">Submit a Ticket</h2>
              {createdRef && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Ticket created: <strong className="font-mono">{createdRef}</strong></span>
                </div>
              )}
              {error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}
              <div className="space-y-1.5">
                <label htmlFor="tkt-cat" className="text-sm font-medium text-foreground">Category</label>
                <select
                  id="tkt-cat"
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
                <label htmlFor="tkt-subj" className="text-sm font-medium text-foreground">Subject</label>
                <input
                  id="tkt-subj"
                  required
                  minLength={5}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your request"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="tkt-desc" className="text-sm font-medium text-foreground">Details</label>
                <textarea
                  id="tkt-desc"
                  required
                  minLength={10}
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide details (never include passwords, OTPs, or banking secrets)..."
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? "Submitting..." : "Submit Support Ticket"}
              </Button>
            </form>

            <div className="rounded-xl border border-border bg-card p-6 space-y-4">
              <h2 className="text-lg font-semibold text-foreground">Your Tickets</h2>
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading tickets...</p>
              ) : tickets.length === 0 ? (
                <p className="text-sm text-muted-foreground">No support tickets submitted yet.</p>
              ) : (
                <div className="space-y-3">
                  {tickets.map((t) => (
                    <div key={t.ticketRef} className="rounded-lg border border-border p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">{t.ticketRef}</span>
                        <span className="text-xs rounded-full border border-border px-2 py-0.5 capitalize text-muted-foreground">
                          {t.status}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-foreground">{t.subject}</p>
                      <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {new Date(t.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
