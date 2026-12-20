"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Search, ArrowLeftRight, ShieldCheck, AlertCircle } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────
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

// ─── Helpers ──────────────────────────────────────────────────────────────────
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const ini = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?"
const IGNORED = new Set(["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags","username"])

function MissingPill() {
  return (
    <span className="inline-flex items-center text-[11px] italic text-slate-400 bg-slate-400/[0.06] border border-dashed border-slate-400/35 rounded-full px-2 py-0.5">
      Not available
    </span>
  )
}

// ─── Metric row with dual bars ────────────────────────────────────────────────
function MetricBar({ label, a, b, aName, bName, lowerWins = false }: {
  label: string; a: number | null; b: number | null
  aName: string; bName: string; lowerWins?: boolean
}) {
  const aW = isNum(a) && isNum(b) && a !== b && (lowerWins ? a < b : a > b)
  const bW = isNum(a) && isNum(b) && a !== b && !aW
  const max = Math.max(isNum(a) ? a : 0, isNum(b) ? b : 0, 1)

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <div className="flex items-center gap-2 font-mono tabular-nums">
          {isNum(a) ? <span className="text-blue-400 font-medium">{a.toLocaleString()}</span> : <MissingPill />}
          <span className="text-slate-600">·</span>
          {isNum(b) ? <span className="text-emerald-400 font-medium">{b.toLocaleString()}</span> : <MissingPill />}
          {aW && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">{ini(aName)}</span>}
          {bW && <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">{ini(bName)}</span>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1">
        <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden flex justify-end">
          <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${isNum(a) ? (a / max) * 100 : 0}%` }} />
        </div>
        <div className="h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
          <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${isNum(b) ? (b / max) * 100 : 0}%` }} />
        </div>
      </div>
    </div>
  )
}

// ─── Dark card ────────────────────────────────────────────────────────────────
function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#13161D] to-[#111318] p-5 ${className}`}>
      {children}
    </div>
  )
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHead({ num, title, sub }: { num: string; title: string; sub: string }) {
  return (
    <div>
      <p className="text-[11px] font-mono uppercase tracking-wider text-blue-400">{num}</p>
      <h2 className="text-xl font-bold tracking-tight text-white mt-0.5">{title}</h2>
      <p className="text-xs text-slate-400 mt-1">{sub}</p>
    </div>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export function ComparisonClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<{ me: Profile; peer: Profile } | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [swapped, setSwapped] = useState(false)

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
    const raw = { A: data.me, B: data.peer }
    const { A, B } = swapped ? { A: raw.B, B: raw.A } : raw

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

    // win tally
    type NumPair = { a: number | null; b: number | null; lowerWins?: boolean }
    const pairs: NumPair[] = [
      { a: A.assessments.attempts, b: B.assessments.attempts },
      { a: A.assessments.avgScore, b: B.assessments.avgScore },
      { a: A.assessments.bestScore, b: B.assessments.bestScore },
      { a: A.assessments.avgTimeMin, b: B.assessments.avgTimeMin, lowerWins: true },
      ...secKeys.map(k => ({ a: A.assessments.sections[k] ?? null, b: B.assessments.sections[k] ?? null })),
    ]
    platCmp.forEach(({ keys, ap, bp }) => keys.forEach(k => {
      const lw = /rank|time|penalt/i.test(k)
      pairs.push({ a: ap.stats[k] as number, b: bp.stats[k] as number, lowerWins: lw })
    }))
    if (A.platforms.some(p => p.id === "leetcode") && B.platforms.some(p => p.id === "leetcode")) {
      pairs.push({ a: A.summary.leetcode.easy, b: B.summary.leetcode.easy })
      pairs.push({ a: A.summary.leetcode.medium, b: B.summary.leetcode.medium })
      pairs.push({ a: A.summary.leetcode.hard, b: B.summary.leetcode.hard })
      pairs.push({ a: A.summary.leetcode.streak || null, b: B.summary.leetcode.streak || null })
    }
    let aWins = 0, bWins = 0, ties = 0, unavail = 0
    for (const p of pairs) {
      if (!isNum(p.a) || !isNum(p.b)) { unavail++; continue }
      if (p.a === p.b) ties++
      else if ((p.lowerWins ? p.a < p.b : p.a > p.b)) aWins++
      else bWins++
    }

    return {
      A, B, platCmp, onlyA, onlyB, secKeys,
      sharedS: A.skills.filter(s => sbL.includes(s.toLowerCase())),
      onlyAS: A.skills.filter(s => !sbL.includes(s.toLowerCase())),
      onlyBS: B.skills.filter(s => !saL.includes(s.toLowerCase())),
      hasLc: A.platforms.some(p => p.id === "leetcode") && B.platforms.some(p => p.id === "leetcode"),
      aWins, bWins, ties, unavail,
    }
  }, [data, swapped])

  if (loading) return (
    <div className="flex h-[60vh] items-center justify-center gap-2 text-sm text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin" />Loading comparison…
    </div>
  )
  if (error) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-sm text-white">{error}</p>
      <Link href="/student/leaderboard" className="text-xs text-blue-400 underline underline-offset-4">← Back to leaderboard</Link>
    </div>
  )
  if (!view) return null

  const { A, B, platCmp, onlyA, onlyB, secKeys, sharedS, onlyAS, onlyBS, hasLc, aWins, bWins, ties, unavail } = view

  const NAV = [
    ["sec-overview", "01", "Student Overview"],
    ["sec-summary", "02", "Overall Summary"],
    ["sec-platforms", "03", "Coding Platforms"],
    ["sec-assessments", "04", "Assessments"],
    ["sec-practice", "05", "Practice"],
    ["sec-skills", "06", "Technical Skills"],
    ["sec-search", "07", "Compare Another"],
  ]

  return (
    <div className="h-full flex flex-col bg-[#0A0B0E] text-white overflow-hidden">

      {/* ── Top command bar ── */}
      <header className="shrink-0 h-11 bg-[#0A0B0E]/95 backdrop-blur border-b border-white/[0.08] flex items-center px-4 gap-3">
        <Link href="/student/leaderboard" className="flex items-center gap-1.5 text-slate-400 hover:text-white transition text-xs shrink-0">
          <ArrowLeft className="h-3.5 w-3.5" />Back
        </Link>
        {/* Names — always visible */}
        <div className="flex flex-1 items-center justify-center gap-2 text-xs min-w-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 min-w-0">
            <span className="w-4 h-4 shrink-0 rounded-full bg-blue-500 text-white text-[9px] font-bold flex items-center justify-center">{ini(A.name)}</span>
            <span className="font-semibold text-blue-200 truncate max-w-[100px] sm:max-w-[160px]">{A.name}</span>
            <span className="text-[9px] font-bold text-blue-400 shrink-0">YOU</span>
          </div>
          <span className="text-slate-500 font-mono text-[10px] shrink-0">vs</span>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 min-w-0">
            <span className="w-4 h-4 shrink-0 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">{ini(B.name)}</span>
            <span className="font-semibold text-emerald-200 truncate max-w-[100px] sm:max-w-[160px]">{B.name}</span>
            <span className="text-[9px] font-bold text-emerald-400 shrink-0">PEER</span>
          </div>
        </div>
        <button onClick={() => setSwapped(s => !s)}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition">
          <ArrowLeftRight className="h-3.5 w-3.5" /><span className="hidden sm:inline">Swap</span>
        </button>
      </header>

      {/* ── Body: sidebar + scrollable main ── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Sidebar */}
        <aside className="hidden lg:flex shrink-0 w-48 flex-col border-r border-white/[0.08] bg-[#0C0E13] p-3 overflow-y-auto">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 px-2 mb-2">Sections</div>
          <nav className="space-y-0.5 text-xs flex-1">
            {NAV.map(([id, num, label]) => (
              <a key={id} href={`#${id}`}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] transition">
                <span className="font-mono text-[10px] text-slate-600">{num}</span>
                <span className="truncate">{label}</span>
              </a>
            ))}
          </nav>
          <div className="pt-3 border-t border-white/[0.06] space-y-1.5 text-[11px] text-slate-500">
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" /><span className="truncate">{A.name.split(" ")[0]}</span></div>
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" /><span className="truncate">{B.name.split(" ")[0]}</span></div>
          </div>
        </aside>

        {/* Scrollable content */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="px-4 md:px-6 py-5 space-y-10 max-w-5xl mx-auto pb-16">

          {/* 01 Student Overview */}
          <section id="sec-overview" className="scroll-mt-16 space-y-4">
            <SectionHead num="Section 01" title="Student Overview"
              sub="Academic background, college, and connected platforms." />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {([{ profile: A, isA: true }, { profile: B, isA: false }] as const).map(({ profile: s, isA }) => (
                <Card key={s.id} className={`border-t-2 ${isA ? "border-t-blue-500" : "border-t-emerald-500"}`}>
                  <div className="flex items-start gap-3 pb-4 border-b border-white/[0.06]">
                    <div className={`h-12 w-12 rounded-xl ${isA ? "bg-blue-500" : "bg-emerald-500"} text-white font-bold text-base flex items-center justify-center shrink-0`}>
                      {ini(s.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white truncate">{s.name}</h3>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${isA ? "bg-blue-500/10 text-blue-300 border-blue-500/25" : "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"}`}>
                          {isA ? "YOU" : "PEER"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{s.college || "College not set"}</p>
                    </div>
                  </div>
                  <div className="space-y-2 mt-4 text-xs">
                    <div className="flex justify-between"><span className="text-slate-500">Branch</span><span className="text-slate-200">{s.branch || "—"}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Degree</span><span className="text-slate-200">{s.degree || "—"}</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Grad Year</span><span className="font-mono text-white">{s.graduationYear ?? "—"}</span></div>
                    <div className="flex justify-between items-start gap-2 pt-2 border-t border-white/[0.06]">
                      <span className="text-slate-500 shrink-0">Platforms</span>
                      <div className="flex flex-wrap gap-1 justify-end">
                        {s.platforms.length
                          ? s.platforms.map(p => <span key={p.id} className="text-[10px] px-2 py-0.5 rounded bg-white/[0.04] text-slate-300 border border-white/[0.08]">{p.name}</span>)
                          : <span className="text-slate-500">None connected</span>}
                      </div>
                    </div>
                    <div className="flex justify-between items-start gap-2 pt-2 border-t border-white/[0.06]">
                      <span className="text-slate-500 shrink-0">Skills</span>
                      <span className="font-mono text-white">{s.skills.length} listed</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>

          {/* 02 Overall Summary */}
          <section id="sec-summary" className="scroll-mt-16 space-y-5">
            <SectionHead num="Section 02" title="Overall Performance Summary"
              sub="Multi-dimensional evidence. No arbitrary universal winner." />
            {/* KPI cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Comparable Wins", value: <><span className="text-blue-400">{aWins}</span><span className="text-slate-600 text-sm mx-1">vs</span><span className="text-emerald-400">{bWins}</span></>, sub: `${ini(A.name)} vs ${ini(B.name)}` },
                { label: "Ties", value: <span className="text-amber-400">{ties}</span>, sub: "Equal metrics" },
                { label: "Not Available", value: <span className="text-slate-300">{unavail}</span>, sub: "Not coerced to 0" },
                { label: "Platforms (each)", value: <span className="text-white">{A.platforms.length} · {B.platforms.length}</span>, sub: "Connected" },
              ].map(k => (
                <Card key={k.label}>
                  <div className="text-[11px] text-slate-400">{k.label}</div>
                  <div className="text-xl font-mono font-bold tabular-nums mt-1">{k.value}</div>
                  <div className="text-[10px] font-mono text-slate-500 mt-1">{k.sub}</div>
                </Card>
              ))}
            </div>
            {/* Integrity rules */}
            <Card className="bg-gradient-to-b from-[#161A24] to-[#111318]">
              <div className="flex items-center gap-1.5 text-[11px] font-mono bg-amber-500/10 text-amber-400 border border-amber-500/25 rounded-full px-2.5 py-1 w-fit mb-3">
                <ShieldCheck className="h-3.5 w-3.5" />Integrity Rules
              </div>
              <h3 className="text-sm font-semibold text-white mb-2">Why there is no single "Overall Score"</h3>
              <ul className="space-y-1.5 text-xs text-slate-400">
                <li className="flex gap-2"><span className="text-blue-400">•</span>Cross-platform problem counts are never summed to prevent duplicates.</li>
                <li className="flex gap-2"><span className="text-emerald-400">•</span>Ratings stay strictly inside their own platform scale.</li>
                <li className="flex gap-2"><span className="text-amber-400">•</span>Missing metrics render as "Not available", never 0.</li>
                <li className="flex gap-2"><span className="text-slate-300">•</span>Self-declared skills are separated from assessed & demonstrated evidence.</li>
              </ul>
            </Card>
          </section>

          {/* 03 Coding Platforms */}
          <section id="sec-platforms" className="scroll-mt-16 space-y-5">
            <SectionHead num="Section 03" title="Coding Platform Comparison"
              sub="Common platforms compared head-to-head. Each platform is independent." />
            {platCmp.length === 0 ? (
              <Card className="text-center text-xs text-slate-400 border-dashed">
                No coding platforms connected by both students yet.
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {platCmp.map(({ id, name, aUser, bUser, keys, ap, bp }) => (
                  <Card key={id}>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-sm font-bold text-white">{name}</h3>
                        <p className="text-[11px] font-mono text-slate-500">{aUser} vs {bUser}</p>
                      </div>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">Common</span>
                    </div>
                    <div className="space-y-3">
                      {keys.map(k => (
                        <MetricBar key={k}
                          label={k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())}
                          a={ap.stats[k] as number} b={bp.stats[k] as number}
                          aName={A.name} bName={B.name}
                          lowerWins={/rank|time|penalt/i.test(k)} />
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            )}
            {(onlyA.length > 0 || onlyB.length > 0) && (
              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  Not compared:{" "}
                  {onlyA.length > 0 && `${A.name.split(" ")[0]} only: ${onlyA.map(p => p.name).join(", ")}. `}
                  {onlyB.length > 0 && `${B.name.split(" ")[0]} only: ${onlyB.map(p => p.name).join(", ")}.`}
                </span>
              </div>
            )}
          </section>

          {/* 04 Assessments */}
          <section id="sec-assessments" className="scroll-mt-16 space-y-5">
            <SectionHead num="Section 04" title="CodeHiring Assessment Comparison"
              sub="Internal timed test records across Coding, Aptitude, and Verbal." />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="space-y-4">
                <h3 className="text-sm font-semibold text-white">Score Breakdown</h3>
                <MetricBar label="Tests taken" a={A.assessments.attempts} b={B.assessments.attempts} aName={A.name} bName={B.name} />
                <MetricBar label="Average score %" a={A.assessments.avgScore} b={B.assessments.avgScore} aName={A.name} bName={B.name} />
                <MetricBar label="Best score %" a={A.assessments.bestScore} b={B.assessments.bestScore} aName={A.name} bName={B.name} />
                <MetricBar label="Avg time (min)" a={A.assessments.avgTimeMin} b={B.assessments.avgTimeMin} aName={A.name} bName={B.name} lowerWins />
              </Card>
              <Card className="space-y-4">
                <h3 className="text-sm font-semibold text-white">Section Averages</h3>
                {secKeys.length === 0
                  ? <p className="text-xs text-slate-500">No section data available.</p>
                  : secKeys.map(k => (
                    <MetricBar key={k}
                      label={k.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) + " %"}
                      a={A.assessments.sections[k] ?? null}
                      b={B.assessments.sections[k] ?? null}
                      aName={A.name} bName={B.name} />
                  ))
                }
              </Card>
            </div>
          </section>

          {/* 05 Practice */}
          {hasLc && (
            <section id="sec-practice" className="scroll-mt-16 space-y-5">
              <SectionHead num="Section 05" title="Problem-Solving & Practice"
                sub="LeetCode difficulty breakdown. No cross-platform summation." />
              <Card className="space-y-4">
                <div className="flex items-center gap-3 text-[11px] mb-1">
                  <span className="flex items-center gap-1.5 text-blue-400"><span className="w-2 h-2 rounded-full bg-blue-500" />{A.name}</span>
                  <span className="flex items-center gap-1.5 text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-500" />{B.name}</span>
                </div>
                <MetricBar label="Easy solved" a={A.summary.leetcode.easy} b={B.summary.leetcode.easy} aName={A.name} bName={B.name} />
                <MetricBar label="Medium solved" a={A.summary.leetcode.medium} b={B.summary.leetcode.medium} aName={A.name} bName={B.name} />
                <MetricBar label="Hard solved" a={A.summary.leetcode.hard} b={B.summary.leetcode.hard} aName={A.name} bName={B.name} />
                <MetricBar label="Streak (days)" a={A.summary.leetcode.streak || null} b={B.summary.leetcode.streak || null} aName={A.name} bName={B.name} />
              </Card>
            </section>
          )}

          {/* 06 Skills */}
          <section id="sec-skills" className="scroll-mt-16 space-y-5">
            <SectionHead num="Section 06" title="Technical Skills Comparison"
              sub="Skills listed in profiles — not verified proficiency." />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card>
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-3">Both have · {sharedS.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {sharedS.length ? sharedS.map(s => (
                    <span key={s} className="text-[11px] px-2 py-0.5 rounded bg-white/[0.04] text-slate-300 border border-white/[0.08]">{s}</span>
                  )) : <span className="text-xs text-slate-500">None</span>}
                </div>
              </Card>
              <Card className="border-t-2 border-t-blue-500">
                <p className="text-[10px] font-mono uppercase tracking-wider text-blue-400 mb-3">Only {A.name.split(" ")[0]} · {onlyAS.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {onlyAS.length ? onlyAS.map(s => (
                    <span key={s} className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/25">{s}</span>
                  )) : <span className="text-xs text-slate-500">None</span>}
                </div>
              </Card>
              <Card className="border-t-2 border-t-emerald-500">
                <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 mb-3">Only {B.name.split(" ")[0]} · {onlyBS.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {onlyBS.length ? onlyBS.map(s => (
                    <span key={s} className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">{s}</span>
                  )) : <span className="text-xs text-slate-500">None</span>}
                </div>
              </Card>
            </div>
          </section>

          {/* 07 Search another */}
          <section id="sec-search" className="scroll-mt-16 space-y-4">
            <SectionHead num="Section 07" title="Compare with Another Student"
              sub="Search by name, college, branch or graduation year." />
            <Card>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input value={query} onChange={e => setQuery(e.target.value)}
                  placeholder="Search students…"
                  className="w-full rounded-xl bg-[#0C0E13] border border-white/[0.1] py-2.5 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500 transition" />
                {searching && <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />}
              </div>
              {query.trim().length >= 2 && (
                <div className="mt-2 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0C0E13]">
                  {searching ? <p className="p-3 text-xs text-slate-400">Searching…</p>
                    : results.length
                      ? <ul className="divide-y divide-white/[0.06]">
                          {results.map(r => (
                            <li key={r.id}>
                              <Link href={`/student/compare/${r.id}`} target="_blank" rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-white/[0.04] transition">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-white">{r.name}</p>
                                  <p className="truncate text-[10px] text-slate-500">{[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}</p>
                                </div>
                                <span className="shrink-0 text-[10px] font-mono text-blue-400">Compare →</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      : <p className="p-3 text-xs text-slate-500">No students found.</p>}
                </div>
              )}
            </Card>
          </section>

          </div>{/* max-w-5xl */}
        </main>
      </div>{/* flex body */}
    </div>
  )
}
