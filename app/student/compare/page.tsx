"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Search, Loader2, GitCompare, Users } from "lucide-react"

type SearchResult = {
  id: string
  name: string
  college: string
  branch: string
  graduationYear: number | null
}

export default function CompareLandingPage() {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const value = query.trim()
    if (value.length < 2) { setResults([]); return }
    let active = true
    const timer = setTimeout(() => {
      setSearching(true)
      fetch(`/api/student/compare?q=${encodeURIComponent(value)}`, { cache: "no-store" })
        .then(r => r.json())
        .then(body => { if (active) setResults(body.results || []) })
        .catch(() => { if (active) setResults([]) })
        .finally(() => { if (active) setSearching(false) })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [query])

  return (
    <div className="flex flex-col items-center justify-start px-4 pt-16 pb-16">
      <div className="w-full max-w-lg">

        {/* Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
            <GitCompare className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-2xl font-black text-foreground">Compare students</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Search by name, college, branch or graduation year to start a head-to-head comparison.
          </p>
        </div>

        {/* Search box */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search students…"
            className="w-full rounded-xl border border-border bg-card py-3 pl-10 pr-4 text-sm shadow-sm outline-none focus:ring-2 focus:ring-primary/40"
          />
          {searching && (
            <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
        </div>

        {/* Results */}
        {query.trim().length >= 2 && (
          <div className="mt-2 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {searching ? (
              <p className="p-4 text-sm text-muted-foreground">Searching…</p>
            ) : results.length ? (
              <ul className="divide-y divide-border">
                {results.map(r => (
                  <li key={r.id}>
                    <Link
                      href={`/student/compare/${r.id}`}
                      target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{r.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        Compare →
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <Users className="h-8 w-8 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">No students found for "{query}"</p>
              </div>
            )}
          </div>
        )}

        {/* Empty state hint */}
        {query.trim().length < 2 && (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Type at least 2 characters to search
          </p>
        )}
      </div>
    </div>
  )
}
