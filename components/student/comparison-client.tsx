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
const ini = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?"
const A_COL = "#6366f1"
const B_COL = "#f59e0b"
const IGNORED = new Set(["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags","username"])

// ── Single comparison row: value | label | value ──────────────────────────────
function Row({ label, a, b, lowerWins = false }: {
  label: string; a: number | string | null; b: number | string | null; lowerWins?: boolean
}) {
  const na = isNum(a) ? a : null
  const nb = isNum(b) ? b : null
  const aW = na !== null && nb !== null && na !== nb && (lowerWins ? na < nb : na > nb)
  const bW = na !== null && nb !== null && na !== nb && !aW
  const disp = (v: number | string | null) =>
    v === null ? <span className="text-muted-foreground/40">—</span>
    : isNum(v) ? v.toLocaleString() : String(v)

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-border/40 last:border-0">
      {/* Left — YOU */}
      <div className={`flex items-center justify-end gap-1.5 px-3 py-2 ${aW ? "bg-indigo-500/5" : ""}`}>
        {aW && <span className="text-[9px] font-black text-indigo-400">WIN</span>}
        <span className={`text-sm font-bold tabular-nums ${aW ? "text-indigo-400" : "text-foreground"}`}>
          {disp(a)}
        </span>
      </div>
      {/* Center — label */}
      <div className="w-44 shrink-0 border-x border-border/40 px-2 py-2 text-center">
        <span className="text-[11px] text-muted-foreground leading-tight">{label}</span>
      </div>
      {/* Right — PEER */}
      <div className={`flex items-center justify-start gap-1.5 px-3 py-2 ${bW ? "bg-amber-500/5" : ""}`}>
        <span className={`text-sm font-bold tabular-nums ${bW ? "text-amber-400" : "text-foreground"}`}>
          {disp(b)}
        </span>
        {bW && <span className="text-[9px] font-black text-amber-400">WIN</span>}
      </div>
    </div>
  )
}

// ── Section with header ───────────────────────────────────────────────────────
function Section({ title, aName, bName, children }: {
  title: string; aName: string; bName: string; children: React.ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {/* Section title */}
      <div className="bg-muted/60 px-4 py-2 border-b border-border">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{title}</p>
      </div>
      {/* Sub-header with names */}
      <div className="grid grid-cols-[1fr_auto_1fr] border-b border-border text-xs font-bold">
        <div className="flex items-center justify-end gap-1.5 px-3 py-2" style={{ background: A_COL + "12" }}>
          <span style={{ color: A_COL }}>{aName}</span>
          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-black text-white" style={{ background: A_COL }}>YOU</span>
        </div>
        <div className="w-44 shrink-0 border-x border-border/40" />
        <div className="flex items-center justify-start gap-1.5 px-3 py-2" style={{ background: B_COL + "12" }}>
          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-black text-white" style={{ background: B_COL }}>PEER</span>
          <span style={{ color: B_COL }}>{bName}</span>
        </div>
      </div>
      {children}
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────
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

  if (loading) return (
    <div className="flex h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />Loading comparison…
    </div>
  )
  if (error) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-3">
      <p className="text-sm text-foreground">{error}</p>
      <Link href="/student/leaderboard" className="text-xs text-primary underline">← Back to leaderboard</Link>
    </div>
  )
  if (!view) return null

  const { A, B, platCmp, onlyA, onlyB, secKeys, sharedS, onlyAS, onlyBS } = view
  const hasLc = A.platforms.some(p => p.id === "leetcode") && B.platforms.some(p => p.id === "leetcode")
  const aFirst = A.name.split(" ")[0]
  const bFirst = B.name.split(" ")[0]

  return (
    <div className="flex h-[calc(100vh-56px)] flex-col overflow-hidden">

      {/* ── Fixed top bar ── */}
      <div className="shrink-0 border-b border-border bg-background">
        {/* Back + name row */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-stretch">
          {/* You */}
          <div className="flex items-center gap-2.5 px-4 py-3" style={{ background: A_COL + "10" }}>
            <Link href="/student/leaderboard" className="mr-1 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: A_COL }}>{ini(A.name)}</div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-foreground">{A.name}</p>
              <p className="truncate text-[10px] text-muted-foreground">{[A.college, A.branch, A.graduationYear].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            <span className="ml-auto shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black text-white" style={{ background: A_COL }}>YOU</span>
          </div>
          {/* VS */}
          <div className="flex w-44 shrink-0 items-center justify-center border-x border-border text-xs font-black text-muted-foreground">VS</div>
          {/* Peer */}
          <div className="flex items-center gap-2.5 px-4 py-3" style={{ background: B_COL + "10" }}>
            <span className="mr-auto shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black text-white" style={{ background: B_COL }}>PEER</span>
            <div className="min-w-0 text-right">
              <p className="truncate text-sm font-black text-foreground">{B.name}</p>
              <p className="truncate text-[10px] text-muted-foreground">{[B.college, B.branch, B.graduationYear].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: B_COL }}>{ini(B.name)}</div>
          </div>
        </div>
      </div>

      {/* ── Scrollable content ── */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-3 p-4 pb-10">

          {/* Assessments */}
          <Section title="CodeHiring Assessments" aName={aFirst} bName={bFirst}>
            <Row label="Tests taken" a={A.assessments.attempts} b={B.assessments.attempts} />
            <Row label="Average score %" a={A.assessments.avgScore} b={B.assessments.avgScore} />
            <Row label="Best score %" a={A.assessments.bestScore} b={B.assessments.bestScore} />
            <Row label="Avg time (min)" a={A.assessments.avgTimeMin} b={B.assessments.avgTimeMin} lowerWins />
            {secKeys.map(k => (
              <Row key={k}
                label={k.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) + " avg %"}
                a={A.assessments.sections[k] ?? null}
                b={B.assessments.sections[k] ?? null} />
            ))}
          </Section>

          {/* Platforms */}
          {platCmp.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              No coding platforms connected by both students yet.
            </div>
          ) : platCmp.map(({ id, name, aUser, bUser, keys, ap, bp }) => (
            <Section key={id} title={`${name} — ${aUser} vs ${bUser}`} aName={aFirst} bName={bFirst}>
              {keys.map(k => (
                <Row key={k}
                  label={k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())}
                  a={ap.stats[k] as number} b={bp.stats[k] as number}
                  lowerWins={/rank|time|penalt/i.test(k)} />
              ))}
            </Section>
          ))}

          {(onlyA.length > 0 || onlyB.length > 0) && (
            <p className="text-[11px] text-muted-foreground px-1">
              Not compared:{" "}
              {onlyA.length > 0 && `${aFirst} only has ${onlyA.map(p => p.name).join(", ")}. `}
              {onlyB.length > 0 && `${bFirst} only has ${onlyB.map(p => p.name).join(", ")}.`}
            </p>
          )}

          {/* LeetCode */}
          {hasLc && (
            <Section title="LeetCode Practice" aName={aFirst} bName={bFirst}>
              <Row label="Easy solved" a={A.summary.leetcode.easy} b={B.summary.leetcode.easy} />
              <Row label="Medium solved" a={A.summary.leetcode.medium} b={B.summary.leetcode.medium} />
              <Row label="Hard solved" a={A.summary.leetcode.hard} b={B.summary.leetcode.hard} />
              <Row label="Streak (days)" a={A.summary.leetcode.streak || null} b={B.summary.leetcode.streak || null} />
            </Section>
          )}

          {/* Skills */}
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="bg-muted/60 px-4 py-2 border-b border-border">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Technical Skills</p>
            </div>
            <div className="grid grid-cols-2 divide-x divide-border">
              <div className="p-3 space-y-2" style={{ background: A_COL + "06" }}>
                <p className="text-[10px] font-bold uppercase" style={{ color: A_COL }}>Only {aFirst} · {onlyAS.length}</p>
                <div className="flex flex-wrap gap-1">
                  {onlyAS.length ? onlyAS.map(s => <span key={s} className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white" style={{ background: A_COL }}>{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
                </div>
                <p className="text-[10px] font-bold uppercase text-muted-foreground pt-1">Both share · {sharedS.length}</p>
                <div className="flex flex-wrap gap-1">
                  {sharedS.length ? sharedS.map(s => <span key={s} className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px]">{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
                </div>
              </div>
              <div className="p-3 space-y-2" style={{ background: B_COL + "06" }}>
                <p className="text-[10px] font-bold uppercase" style={{ color: B_COL }}>Only {bFirst} · {onlyBS.length}</p>
                <div className="flex flex-wrap gap-1">
                  {onlyBS.length ? onlyBS.map(s => <span key={s} className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white" style={{ background: B_COL }}>{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
                </div>
                <p className="text-[10px] font-bold uppercase text-muted-foreground pt-1">Both share · {sharedS.length}</p>
                <div className="flex flex-wrap gap-1">
                  {sharedS.length ? sharedS.map(s => <span key={s} className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px]">{s}</span>) : <span className="text-[11px] text-muted-foreground">None</span>}
                </div>
              </div>
            </div>
          </div>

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
                            <Link href={`/student/compare/${r.id}`} target="_blank" rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/40 transition-colors">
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
      </div>
    </div>
  )
}
