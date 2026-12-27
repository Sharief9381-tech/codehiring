"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Link from "next/link"
import { Search, Star, ArrowRight, Code2, Sparkles } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { Badge } from "@/frontend/components/ui/badge"
import { Input } from "@/frontend/components/ui/input"
import { Avatar, AvatarFallback } from "@/frontend/components/ui/avatar"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"

interface Candidate {
  _id: string
  name: string
  college: string
  branch: string
  year: number | null
  problems: number | null
  skills: string[]
  platforms: string[]
  platformSnapshots?: Record<string, { currentRating: number | null; name: string }>
  isOpenToWork: boolean
}

export function RecommendedCandidates() {
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [yearFilter, setYearFilter] = useState("all")

  const loadCandidates = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/recruiter/search?sort=problems&openToWork=true")
      if (!res.ok) throw new Error(`Failed (${res.status})`)
      const data = await res.json()
      setCandidates(Array.isArray(data.candidates) ? data.candidates : [])
    } catch {
      setError("Could not load recommended candidates. Please retry.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCandidates()
  }, [loadCandidates])

  const years = useMemo(
    () =>
      Array.from(new Set(candidates.map((c) => c.year).filter((y): y is number => typeof y === "number"))).sort(
        (a, b) => a - b,
      ),
    [candidates],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return candidates
      .filter((c) => {
        if (yearFilter !== "all" && String(c.year) !== yearFilter) return false
        if (!q) return true
        return (
          c.name.toLowerCase().includes(q) ||
          c.college.toLowerCase().includes(q) ||
          c.branch.toLowerCase().includes(q) ||
          c.skills.some((s) => s.toLowerCase().includes(q))
        )
      })
      .slice(0, 6)
  }, [candidates, query, yearFilter])

  return (
    <SectionCard
      title="Candidate discovery"
      description="Open-to-work candidates with linked coding profiles and reported skills."
      loading={loading}
      error={error}
      onRetry={() => void loadCandidates()}
      action={
        <Button asChild variant="outline" size="sm" className="gap-1">
          <Link href="/recruiter/search">
            Full search <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>
      }
    >
      {candidates.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No open-to-work candidates yet"
          description="Students appear here once they register, connect platforms, and enable Open to Work."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by name, skill, or college..."
                aria-label="Filter recommended candidates"
                className="pl-9 h-9 text-sm"
              />
            </div>
            {years.length > 0 && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter by graduation year"
                className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="all">All years</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    Class of {y}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No candidates match your filter. Try clearing the search box.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {filtered.map((c) => (
                <li
                  key={c._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/60 p-3.5 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                        {c.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">{c.name}</p>
                        {c.isOpenToWork && (
                          <Badge variant="outline" className="text-xs border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                            Open to work
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {[c.college, c.branch, c.year ? `Class of ${c.year}` : null].filter(Boolean).join(" · ")}
                      </p>
                      {c.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {c.skills.slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="flex items-center gap-1 justify-end text-sm font-semibold text-foreground tabular-nums">
                        <Code2 className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        {c.problems !== null && c.problems !== undefined ? c.problems : "N/A"}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {c.platformSnapshots?.leetcode?.currentRating != null
                          ? `LeetCode ${c.platformSnapshots.leetcode.currentRating}`
                          : c.platformSnapshots?.codechef?.currentRating != null
                            ? `CodeChef ${c.platformSnapshots.codechef.currentRating}`
                            : c.platforms.length === 0
                              ? "Not Connected"
                              : "problems solved"}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/recruiter/search?candidate=${encodeURIComponent(c._id)}`}>View Profile</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </SectionCard>
  )
}
