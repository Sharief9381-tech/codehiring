"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { Search, Loader2, GitCompareArrows, Users, ShieldCheck, ShieldAlert } from "lucide-react"

type SearchResult = {
  id: string
  name: string
  college: string
  verifiedCollege: boolean
  branch: string
  graduationYear: number | null
}

const SCOPES = [
  { id: "all", label: "All Students" },
  { id: "same_college", label: "Same College" },
  { id: "same_department", label: "Same Department" },
  { id: "same_batch", label: "Same Batch" },
  { id: "cross_college", label: "Cross-College" },
] as const

export default function CompareLandingPage() {
  const [query, setQuery] = useState("")
  const [scope, setScope] = useState<(typeof SCOPES)[number]["id"]>("all")
  const [results, setResults] = useState<SearchResult[]>([])
  const [meVerifiedCollege, setMeVerifiedCollege] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const runSearch = useCallback(async (q: string, sc: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ scope: sc })
      if (q.trim().length >= 2) params.set("q", q.trim())
      const res = await fetch(`/api/student/compare?${params.toString()}`, { cache: "no-store" })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error || "Unable to load students.")
      }
      const body = await res.json()
      setResults(Array.isArray(body.results) ? body.results : [])
      setMeVerifiedCollege(Boolean(body.meVerifiedCollege))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to search students.")
      setResults([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch(query, scope)
    }, 200)
    return () => clearTimeout(timer)
  }, [query, scope, runSearch])

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300">
          <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
          Want to Compare
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Compare coding profiles</h1>
        <p className="text-sm text-muted-foreground max-w-2xl">
          Compare your synchronized coding performance against discoverable students using verified college memberships.
          Private contact details, enrollment numbers, resumes, and assessment results are never shared.
        </p>
      </header>

      {/* Search & Verified Scope Filters */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, college, department, or graduation year..."
            aria-label="Search students to compare"
            className="w-full h-10 rounded-xl border border-border bg-background pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring"
          />
          {loading && (
            <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden="true" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Comparison scope filters">
          {SCOPES.map((s) => {
            const active = scope === s.id
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setScope(s.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active
                    ? "border-primary bg-primary text-[#ffffff]"
                    : "border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
              >
                {s.label}
              </button>
            )
          })}
          {scope === "same_college" && !meVerifiedCollege && !loading && (
            <span className="text-xs text-amber-700 dark:text-amber-400">
              Your college membership is not verified yet — same-college matching requires verified membership.
            </span>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-foreground">
          {error}
        </div>
      )}

      {/* Results */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-muted/60 animate-pulse" />)}
          </div>
        ) : results.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <Users className="h-9 w-9 text-muted-foreground/45" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">No discoverable students found</p>
            <p className="text-xs text-muted-foreground max-w-md">
              {scope === "same_college" && !meVerifiedCollege
                ? "Verified college membership is required to filter by same college."
                : "Try broadening your scope filter or searching another name, department, or graduation year."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/70">
            {results.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/student/compare/${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-muted/30"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">{r.name}</p>
                      {r.verifiedCollege ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          Verified college
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          Unverified membership
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {[r.college, r.branch, r.graduationYear ? `Class of ${r.graduationYear}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground">
                    Compare →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
