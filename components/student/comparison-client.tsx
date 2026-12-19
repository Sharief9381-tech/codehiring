"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Search } from "lucide-react"

type Platform = {
  id: string; name: string; username: string; url: string | null
  stats: Record<string, number | string | boolean>
  recentSubmissions: Array<{ title: string }>
}
type Assessments = {
  attempts: number; avgScore: number | null; bestScore: number | null
  avgTimeMin: number | null; sections: Record<string, number>
}
type Profile = {
  id: string; name: string; college: string; collegeCode: string
  branch: string; degree: string; graduationYear: number | null
  skills: string[]; isOpenToWork: boolean
  summary: {
    problemsSolved: number; contests: number; highestRating: number
    githubContributions: number
    leetcode: { easy: number; medium: number; hard: number; ranking: number; streak: number }
  }
  platforms: Platform[]
  assessments: Assessments
}
type SearchResult = { id: string; name: string; college: string; branch: string; graduationYear: number | null }

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const fmt = (v: number | null) => v === null ? "—" : v.toLocaleString()
const ini = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?"
const A_COL = "#6366f1"
const B_COL = "#f59e0b"
const IGNORED = new Set(["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags","username"])

// Compact header row: LEFT value | label | RIGHT value
function Row({ label, a, b, lowerWins = false }: {
  label: string; a: number | string | null; b: number | string | null; lowerWins?: boolean
}) {
  const na = isNum(a) ? a : null
  const nb = isNum(b) ? b : null
  const aW = na !== null && nb !== null && na !== nb && (lowerWins ? na < nb : na > nb)
  const bW = na !== null && nb !== null && na !== nb && !aW
  const disp = (v: number | string | null) => v === null ? "—" : isNum(v) ? v.toLocaleString() : String(v)
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 border-b border-border/50 py-1.5 last:border-0">
      <span className={`text-right text-sm font-bold ${aW ? "" : "text-foreground/80"}`}
        style={aW ? { color: A_COL } : {}}>{disp(a)}{aW && <span className="ml-0.5 text-[9px]">▲</span>}</span>
      <span className="w-36 text-center text-[11px] text-muted-foreground leading-tight">{label}</span>
      <span className={`text-left text-sm font-bold ${bW ? "" : "text-foreground/80"}`}
        style={bW ? { color: B_COL } : {}}>{disp(b)}{bW && <span className="ml-0.5 text-[9px]">▲</span>}</span>
    </div>
  )
}

// Block title
function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="border-b border-border bg-muted/40 px-3 py-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
      </div>
      <div className="px-3 py-1">{children}</div>
    </div>
  )
}

export function ComparisonClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<{ me: Profile; peer: Profile } | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    let active = true; setLoading(true); setError("")
    fetch(`/api/student/compare?studentId=${encodeURIComponent(studentId)}`, { cache: "no-store" })
      .then(async r => { const b = await r.json(); if (!r.ok) throw new Error(b.error || "Failed"); return b })
      .then(b => { if (active) setData(b) })
      .catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [studentId])

  useEffect(() => {
    const v = query.trim(); if (v.length < 2) { setResults([]); return }
    let active = true
    const t = setTimeout(() => {
      setSearching(true)
      fetch(`/api/student/compare?q=${encodeURIComponent(v)}`, { cache: "no-store" })
        .then(r => r.json()).then(b => { if (active) setResults(b.results || []) })
        .catch(() => { if (active) setResults([]) })
        .finally(() => { if (active) setSearching(false) })
    }, 250)
    return () => { active = false; clearTimeout(t) }
  }, [query])

  const view = useMemo(() => {
    if (!data) return null
    const { me: A, peer: B } = data
    const sharedP = A.platforms.filter(p => B.platforms.some(q => q.id === p.id))
    const onlyA = A.platforms.filter(p => !B.platforms.some(q => q.id === p.id))
    const onlyB = B.platforms.filter(p => !A.platforms.some(q => q.id === p.id))
    const platCmp = sharedP.map(ap => {
      const bp = B.platforms.find(p => p.id === ap.id)!
      const keys = Object.keys(ap.stats).filter(k => !IGNORED.has(k) && isNum(ap.stats[k]) && isNum(bp.stats[k])).slice(0, 8)
      return { id: ap.id, name: ap.name, aUser: ap.username, bUser: bp.username, keys, ap, bp }
    })
    const secKeys = Array.from(new Set([...Object.keys(A.assessments.sections), ...Object.keys(B.assessments.sections)])).sort()
    const sbL = B.skills.map(s => s.toLowerCase()); const saL = A.skills.map(s => s.toLowerCase())
    return {
      A, B, platCmp, onlyA, onlyB, secKeys,
      sharedS: A.skills.filter(s => sbL.includes(s.toLowerCase())),
      onlyAS: A.skills.filter(s => !sbL.includes(s.toLowerCase())),
      onlyBS: B.skills.filter(s => !saL.includes(s.toLowerCase())),
    }
  }, [data])

  if (loading) return <div className="flex items-center justify-center py-20 gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading…</div>
  if (error) return <div className="py-16 text-center"><p className="text-sm text-foreground">{error}</p><Link href="/student/leaderboard" className="mt-2 inline-block text-xs text-primary underline">← Back</Link></div>
  if (!view) return null

  const { A, B, platCmp, onlyA, onlyB, secKeys, sharedS, onlyAS, onlyBS } = view
  const aF = A.name.split(" ")[0]; const bF = B.name.split(" ")[0]
  const hasLc = A.platforms.some(p => p.id === "leetcode") && B.platforms.some(p => p.id === "leetcode")

  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-12">

      {/* Back */}
      <Link href="/student/leaderboard" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" />Back to leaderboard
      </Link>

      {/* Hero — compact two-col */}
      <div className="grid grid-cols-[1fr_32px_1fr] items-center gap-2">
        <div className="flex items-center gap-2 rounded-xl border-2 p-2.5" style={{ borderColor: A_COL + "50", background: A_COL + "08" }}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: A_COL }}>{ini(A.name)}</div>
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-foreground">{A.name}</p>
            <p className="truncate text-[10px] text-muted-foreground">{A.college || A.branch || "—"}</p>
            <span className="text-[9px] font-bold uppercase" style={{ color: A_COL }}>you</span>
          </div>
        </div>
        <div className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-[11px] font-black text-muted-foreground">VS</div>
        <div className="flex items-center gap-2 rounded-xl border-2 p-2.5 flex-row-reverse" style={{ borderColor: B_COL + "50", background: B_COL + "08" }}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black text-white" style={{ background: B_COL }}>{ini(B.name)}</div>
          <div className="min-w-0 text-right">
            <p className="truncate text-sm font-black text-foreground">{B.name}</p>
            <p className="truncate text-[10px] text-muted-foreground">{B.college || B.branch || "—"}</p>
            <span className="text-[9px] font-bold uppercase" style={{ color: B_COL }}>peer</span>
          </div>
        </div>
      </div>

      {/* Column labels */}
      <div className="grid grid-cols-[1fr_auto_1fr] gap-x-2 px-3">
        <span className="text-right text-[11px] font-bold" style={{ color: A_COL }}>{aF}</span>
        <span className="w-36" />
        <span className="text-left text-[11px] font-bold" style={{ color: B_COL }}>{bF}</span>
      </div>

      {/* Assessments */}
      <Block title="CodeHiring Assessments">
        <Row label="Tests taken" a={A.assessments.attempts} b={B.assessments.attempts} />
        <Row label="Avg score %" a={A.assessments.avgScore} b={B.assessments.avgScore} />
        <Row label="Best score %" a={A.assessments.bestScore} b={B.assessments.bestScore} />
        <Row label="Avg time (min)" a={A.assessments.avgTimeMin} b={B.assessments.avgTimeMin} lowerWins />
        {secKeys.map(k => (
          <Row key={k} label={k.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) + " %"}
            a={A.assessments.sections[k] ?? null} b={B.assessments.sections[k] ?? null} />
        ))}
      </Block>

      {/* Platforms */}
      {platCmp.length > 0 && platCmp.map(({ id, name, aUser, bUser, keys, ap, bp }) => (
        <Block key={id} title={`${name} · ${aUser} vs ${bUser}`}>
          {keys.map(k => (
            <Row key={k} label={k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())}
              a={ap.stats[k] as number} b={bp.stats[k] as number}
              lowerWins={/rank|time|penalt/i.test(k)} />
          ))}
        </Block>
      ))}

      {/* No shared platforms note */}
      {platCmp.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
          No coding platforms connected by both students yet.
        </div>
      )}
      {(onlyA.length > 0 || onlyB.length > 0) && (
        <p className="text-[11px] text-muted-foreground">
          Not compared: {onlyA.length > 0 && `${aF} only has ${onlyA.map(p => p.name).join(", ")}. `}
          {onlyB.length > 0 && `${bF} only has ${onlyB.map(p => p.name).join(", ")}.`}
        </p>
      )}

      {/* LeetCode */}
      {hasLc && (
        <Block title="LeetCode Practice">
          <Row label="Easy solved" a={A.summary.leetcode.easy} b={B.summary.leetcode.easy} />
          <Row label="Medium solved" a={A.summary.leetcode.medium} b={B.summary.leetcode.medium} />
          <Row label="Hard solved" a={A.summary.leetcode.hard} b={B.summary.leetcode.hard} />
          <Row label="Streak (days)" a={A.summary.leetcode.streak || null} b={B.summary.leetcode.streak || null} />
        </Block>
      )}

      {/* Skills */}
      <Block title="Skills">
        <div className="grid grid-cols-3 divide-x divide-border">
          {/* Shared */}
          <div className="py-2 pr-2">
            <p className="mb-1.5 text-[10px] font-bold uppercase text-muted-foreground">Both · {sharedS.length}</p>
            <div className="flex flex-wrap gap-1">
              {sharedS.length ? sharedS.map(s => <span key={s} className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium">{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
            </div>
          </div>
          {/* Only A */}
          <div className="py-2 px-2">
            <p className="mb-1.5 text-[10px] font-bold uppercase" style={{ color: A_COL }}>Only {aF} · {onlyAS.length}</p>
            <div className="flex flex-wrap gap-1">
              {onlyAS.length ? onlyAS.map(s => <span key={s} className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white" style={{ background: A_COL }}>{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
            </div>
          </div>
          {/* Only B */}
          <div className="py-2 pl-2">
            <p className="mb-1.5 text-[10px] font-bold uppercase" style={{ color: B_COL }}>Only {bF} · {onlyBS.length}</p>
            <div className="flex flex-wrap gap-1">
              {onlyBS.length ? onlyBS.map(s => <span key={s} className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white" style={{ background: B_COL }}>{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
            </div>
          </div>
        </div>
      </Block>

      {/* Search another */}
      <div className="rounded-xl border border-border bg-card p-3">
        <p className="mb-2 text-xs font-bold text-foreground">Compare with another student</p>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search by name, college, branch or year…"
            className="w-full rounded-lg border border-border bg-background py-2 pl-8 pr-3 text-xs outline-none focus:ring-1 focus:ring-primary/40" />
          {searching && <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>
        {query.trim().length >= 2 && (
          <div className="mt-1.5 overflow-hidden rounded-lg border border-border">
            {searching ? <p className="p-2.5 text-xs text-muted-foreground">Searching…</p>
              : results.length
                ? <ul className="divide-y divide-border">
                  {results.map(r => (
                    <li key={r.id}>
                      <Link href={`/student/compare/${r.id}`} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/40 transition-colors">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">{r.name}</p>
                          <p className="truncate text-[10px] text-muted-foreground">{[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}</p>
                        </div>
                        <span className="shrink-0 text-[10px] font-bold text-primary">Compare →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                : <p className="p-2.5 text-xs text-muted-foreground">No students found.</p>}
          </div>
        )}
      </div>

    </div>
  )
}
