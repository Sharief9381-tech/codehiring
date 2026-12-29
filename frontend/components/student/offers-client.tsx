"use client"

import { useEffect, useState } from "react"
import { BadgeCheck, Calendar, CheckCircle2, XCircle, AlertTriangle } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { DashboardHeader } from "@/frontend/components/dashboard/header"

interface StudentOffer {
  offerId: string
  companyName?: string
  roleTitle: string
  packageLpa: number | null
  compensationNote?: string | null
  joiningDate?: string | null
  expiresAt?: string | null
  status: string
  createdAt: string
}

export function StudentOffersClient() {
  const [offers, setOffers] = useState<StudentOffer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const load = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/student/offers")
      if (res.ok) {
        const data = await res.json()
        setOffers(Array.isArray(data.offers) ? data.offers : [])
      } else {
        setError("Unable to load offers.")
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const respond = async (offerId: string, decision: "accept" | "decline") => {
    const label = decision === "accept" ? "Accept" : "Decline"
    if (!window.confirm(`${label} offer ${offerId}? This action updates your placement status.`)) return
    setError("")
    setMessage("")
    const res = await fetch("/api/student/offers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerId, decision }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error || "Unable to update offer.")
      return
    }
    setMessage(`Offer ${data.status}.`)
    void load()
  }

  return (
    <div className="flex flex-col">
      <DashboardHeader
        title="My Offers"
        description="Review formal job offers, compensation details, and respond before expiration"
      />
      <div className="flex-1 p-4 md:p-6 max-w-screen-xl mx-auto w-full space-y-5">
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

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading offers...</p>
        ) : offers.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center space-y-2">
            <BadgeCheck className="h-8 w-8 text-muted-foreground mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No job offers received yet.</p>
            <p className="text-xs text-muted-foreground">Offers from verified recruiters and campus drives will appear here.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {offers.map((o) => {
              const expired = Boolean(o.expiresAt && new Date(o.expiresAt).getTime() <= Date.now())
              const actionable = o.status === "issued" && !expired
              return (
                <div key={o.offerId} className="rounded-xl border border-border bg-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono text-muted-foreground">{o.offerId}</p>
                      <h2 className="text-lg font-semibold text-foreground">{o.roleTitle}</h2>
                      <p className="text-sm text-muted-foreground">{o.companyName || "Verified Employer"}</p>
                    </div>
                    <span className="text-xs font-medium capitalize rounded-full border border-border px-2.5 py-0.5 text-foreground">
                      {expired && o.status === "issued" ? "expired" : o.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs border-t border-b border-border py-3">
                    <div>
                      <p className="text-muted-foreground">Package</p>
                      <p className="font-semibold text-foreground">{typeof o.packageLpa === "number" ? `₹${o.packageLpa} LPA` : "—"}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Joining Date</p>
                      <p className="font-semibold text-foreground inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {o.joiningDate ? new Date(o.joiningDate).toLocaleDateString() : "—"}
                      </p>
                    </div>
                  </div>

                  {o.compensationNote && (
                    <p className="text-xs text-muted-foreground">{o.compensationNote}</p>
                  )}

                  {actionable && (
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void respond(o.offerId, "accept")} className="gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Accept Offer
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void respond(o.offerId, "decline")} className="gap-1.5 text-rose-600 dark:text-rose-400">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> Decline
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
