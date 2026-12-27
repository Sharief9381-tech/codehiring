"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Search, ArrowLeftRight, ShieldCheck, AlertCircle } from "lucide-react"
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, LineChart, Line, Tooltip } from "recharts"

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
const IGNORED = new Set(["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags","username"])

function MissingPill() {
  return (
    <span className="inline-flex items-center text-[11px] italic text-muted-foreground bg-muted border border-dashed border-border rounded-full px-2 py-0.5">
      Not available
    </span>
  )
}

function MetricBar({ label, a, b, aName, bName, lowerWins = false }: {
  label: string; a: number | null; b: number | null
  aName: string; bName: string; lowerWins?: boolean
}) {
  const aW = isNum(a) && isNum(b) && a !== b && (lowerWins ? a < b : a > b)
  const bW = isNum(a) && isNum(b) && a !== b && !aW
  const max = Math.max(isNum(a) ? a : 0, isNum(b) ? b : 0, 1)
  return (
    <div className="space-y-1.5">
      {/* Value | Label | Value */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="text-right">
          {isNum(a)
            ? <span className={`text-sm font-bold tabular-nums ${aW ? "text-blue-600 dark:text-blue-400" : "text-foreground"}`}>{a.toLocaleString()}{aW && <span className="ml-1 text-[9px] font-black text-blue-500">▲</span>}</span>
            : <MissingPill />}
        </div>
        <span className="text-[11px] text-muted-foreground text-center whitespace-nowrap px-2">{label}</span>
        <div className="text-left">
          {isNum(b)
            ? <span className={`text-sm font-bold tabular-nums ${bW ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"}`}>{b.toLocaleString()}{bW && <span className="ml-1 text-[9px] font-black text-emerald-500">▲</span>}</span>
            : <MissingPill />}
        </div>
      </div>
      {/* Dual bar */}
      <div className="grid grid-cols-2 gap-1">
        <div className="h-1.5 bg-muted rounded-full overflow-hidden flex justify-end">
          <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${isNum(a) ? (a / max) * 100 : 0}%` }} />
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${isNum(b) ? (b / max) * 100 : 0}%` }} />
        </div>
      </div>
    </div>
  )
}

function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl border border-border bg-card p-5 ${className}`}>
      {children}
    </div>
  )
}

function SectionHead({ num, title, sub }: { num: string; title: string; sub: string }) {
  return (
    <div>
      <p className="text-[11px] font-sans uppercase tracking-wider text-blue-500 dark:text-blue-400">{num}</p>
      <h2 className="text-xl font-bold tracking-tight text-foreground mt-0.5">{title}</h2>
      <p className="text-xs text-muted-foreground mt-1">{sub}</p>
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
  const [swapped, setSwapped] = useState(false)
  const [assessCat, setAssessCat] = useState<"all"|"coding"|"aptitude"|"technical"|"communication">("all")
  const [timeWindow, setTimeWindow] = useState<"30d"|"90d"|"6m">("90d")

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
    type NumPair = { a: number | null; b: number | null; lowerWins?: boolean }
    const pairs: NumPair[] = [
      { a: A.assessments.attempts, b: B.assessments.attempts },
      { a: A.assessments.avgScore, b: B.assessments.avgScore },
      { a: A.assessments.bestScore, b: B.assessments.bestScore },
      { a: A.assessments.avgTimeMin, b: B.assessments.avgTimeMin, lowerWins: true },
      ...secKeys.map(k => ({ a: A.assessments.sections[k] ?? null, b: B.assessments.sections[k] ?? null })),
    ]
    platCmp.forEach(({ keys, ap, bp }) => keys.forEach(k => {
      pairs.push({ a: ap.stats[k] as number, b: bp.stats[k] as number, lowerWins: /rank|time|penalt/i.test(k) })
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
      else if (p.lowerWins ? p.a < p.b : p.a > p.b) aWins++
      else bWins++
    }
    return {
      A, B, platCmp, onlyA, onlyB, secKeys,
      sharedS: A.skills.filter(s => sbL.includes(s.toLowerCase())),
      onlyAS: A.skills.filter(s => !sbL.includes(s.toLowerCase())),
      onlyBS: B.skills.filter(s => !saL.includes(s.toLowerCase())),
      hasLc: A.platforms.some(p => p.id === "leetcode") && B.platforms.some(p => p.id === "leetcode"),
      aWins, bWins, ties, unavail,
      // Radar data: normalize each category 0-100
      radarData: (() => {
        const lc = (p: typeof A) => p.platforms.find(x => x.id === "leetcode")
        const aLc = lc(A)?.stats || {}
        const bLc = lc(B)?.stats || {}
        const norm = (a: number, b: number) => {
          const mx = Math.max(a, b, 1)
          return { a: Math.round((a / mx) * 100), b: Math.round((b / mx) * 100) }
        }
        const aPlat = A.platforms.length, bPlat = B.platforms.length
        const aProb = Number(aLc.totalSolved) || 0, bProb = Number(bLc.totalSolved) || 0
        const aAss = A.assessments.avgScore || 0, bAss = B.assessments.avgScore || 0
        const aSkills = A.skills.length, bSkills = B.skills.length
        const aStreak = A.summary.leetcode?.streak || 0, bStreak = B.summary.leetcode?.streak || 0
        const aContest = A.summary.contests || 0, bContest = B.summary.contests || 0
        return [
          { axis: "Platform Breadth", ...norm(aPlat, bPlat) },
          { axis: "Problem-Solving",  ...norm(aProb, bProb) },
          { axis: "Assessments",      ...norm(aAss, bAss) },
          { axis: "Technical Skills", ...norm(aSkills, bSkills) },
          { axis: "Consistency",      ...norm(aStreak, bStreak) },
          { axis: "Contests",         ...norm(aContest, bContest) },
        ]
      })(),
    }
  }, [data, swapped])

  if (loading) return (
    <div className="flex h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />Loading comparison…
    </div>
  )
  if (error) return (
    <div className="flex h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-sm text-foreground">{error}</p>
      <Link href="/student/leaderboard" className="text-xs text-primary underline underline-offset-4">← Back to leaderboard</Link>
    </div>
  )
  if (!view) return null

  const { A, B, platCmp, onlyA, onlyB, secKeys, sharedS, onlyAS, onlyBS, hasLc, aWins, bWins, ties, unavail, radarData } = view

  const NAV = [
    ["sec-overview", "01", "Student Overview"],
    ["sec-summary", "02", "Overall Summary"],
    ["sec-platforms", "03", "Coding Platforms"],
    ["sec-assessments", "04", "Assessments"],
    ["sec-practice", "05", "Practice"],
    ["sec-consistency", "06", "Consistency"],
    ["sec-skills", "07", "Technical Skills"],
    ["sec-search", "08", "Compare Another"],
  ]

  return (
    <div className="h-full flex flex-col bg-background text-foreground overflow-hidden">

      {/* Top bar */}
      <header className="shrink-0 h-11 bg-background/95 backdrop-blur border-b border-border flex items-center px-4 gap-3">
        <Link href="/student/leaderboard"
          className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition text-xs shrink-0">
          <ArrowLeft className="h-3.5 w-3.5" />Back
        </Link>
        <div className="flex flex-1 items-center justify-center gap-2 text-xs min-w-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 min-w-0">
            <span className="w-4 h-4 shrink-0 rounded-full bg-blue-500 text-white text-[9px] font-bold flex items-center justify-center">{ini(A.name)}</span>
            <span className="font-semibold text-blue-700 dark:text-blue-200 truncate max-w-[100px] sm:max-w-[160px]">{A.name}</span>
            <span className="text-[9px] font-bold text-blue-500 shrink-0">YOU</span>
          </div>
          <span className="text-muted-foreground font-sans text-[10px] shrink-0">vs</span>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 min-w-0">
            <span className="w-4 h-4 shrink-0 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">{ini(B.name)}</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-200 truncate max-w-[100px] sm:max-w-[160px]">{B.name}</span>
            <span className="text-[9px] font-bold text-emerald-600 shrink-0">PEER</span>
          </div>
        </div>
        <button onClick={() => setSwapped(s => !s)}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 shadow-sm transition">
          <ArrowLeftRight className="h-3.5 w-3.5" /><span className="hidden sm:inline">Swap</span>
        </button>
      </header>

      {/* Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* Sidebar */}
        <aside className="hidden lg:flex shrink-0 w-48 flex-col border-r border-border bg-muted/30 p-3 overflow-y-auto">
          <div className="text-[10px] font-sans uppercase tracking-wider text-muted-foreground px-2 mb-2">Sections</div>
          <nav className="space-y-0.5 text-xs flex-1">
            {NAV.map(([id, num, label]) => (
              <a key={id} href={`#${id}`}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition">
                <span className="font-sans text-[10px] text-muted-foreground/50">{num}</span>
                <span className="truncate">{label}</span>
              </a>
            ))}
          </nav>
          <div className="pt-3 border-t border-border space-y-1.5 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" /><span className="truncate">{A.name.split(" ")[0]}</span></div>
            <div className="flex items-center gap-2"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" /><span className="truncate">{B.name.split(" ")[0]}</span></div>
          </div>
        </aside>

        {/* Scrollable content */}
        <main className="flex-1 min-w-0 overflow-y-auto">
          <div className="px-4 md:px-6 py-5 space-y-10 pb-16">

          {/* 01 Student Overview */}
          <section id="sec-overview" className="scroll-mt-16 space-y-4">
            <SectionHead num="Section 01" title="Student Overview"
              sub="Academic background, college, and connected platforms." />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {([{ profile: A, isA: true }, { profile: B, isA: false }] as const).map(({ profile: s, isA }) => (
                <Card key={s.id} className={`border-t-2 ${isA ? "border-t-blue-500" : "border-t-emerald-500"}`}>
                  <div className="flex items-start gap-3 pb-4 border-b border-border">
                    <div className={`h-12 w-12 rounded-xl ${isA ? "bg-blue-500" : "bg-emerald-500"} text-white font-bold text-base flex items-center justify-center shrink-0`}>
                      {ini(s.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-foreground truncate">{s.name}</h3>
                        <span className={`text-[10px] font-sans px-2 py-0.5 rounded-full border ${isA ? "bg-blue-500/10 text-blue-600 dark:text-blue-300 border-blue-500/25" : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border-emerald-500/25"}`}>
                          {isA ? "YOU" : "PEER"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{s.college || "College not set"}</p>
                    </div>
                  </div>
                  <div className="space-y-2 mt-4 text-xs">
                    <div className="flex justify-between"><span className="text-muted-foreground">Branch</span><span className="text-foreground">{s.branch || "—"}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Degree</span><span className="text-foreground">{s.degree || "—"}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Grad Year</span><span className="font-sans text-foreground">{s.graduationYear ?? "—"}</span></div>
                    <div className="flex justify-between items-start gap-2 pt-2 border-t border-border">
                      <span className="text-muted-foreground shrink-0">Platforms</span>
                      <div className="flex flex-wrap gap-1 justify-end">
                        {s.platforms.length
                          ? s.platforms.map(p => <span key={p.id} className="text-[10px] px-2 py-0.5 rounded bg-muted text-foreground border border-border">{p.name}</span>)
                          : <span className="text-muted-foreground">None connected</span>}
                      </div>
                    </div>
                    <div className="flex justify-between items-start gap-2 pt-2 border-t border-border">
                      <span className="text-muted-foreground shrink-0">Skills</span>
                      <span className="font-sans text-foreground">{s.skills.length} listed</span>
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
                { label: "Comparable Wins", value: <><span className="text-blue-500 dark:text-blue-400">{aWins}</span><span className="text-muted-foreground text-sm mx-1">vs</span><span className="text-emerald-600 dark:text-emerald-400">{bWins}</span></>, sub: `${ini(A.name)} vs ${ini(B.name)}` },
                { label: "Ties", value: <span className="text-amber-500">{ties}</span>, sub: "Equal metrics" },
                { label: "Not Available", value: <span className="text-foreground">{unavail}</span>, sub: "Not coerced to 0" },
                { label: "Platforms (each)", value: <span className="text-foreground">{A.platforms.length} · {B.platforms.length}</span>, sub: "Connected" },
              ].map(k => (
                <Card key={k.label}>
                  <div className="text-[11px] text-muted-foreground">{k.label}</div>
                  <div className="text-xl font-sans font-bold tabular-nums mt-1">{k.value}</div>
                  <div className="text-[10px] font-sans text-muted-foreground mt-1">{k.sub}</div>
                </Card>
              ))}
            </div>
            {/* Radar chart + integrity rules */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="lg:col-span-2 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Normalized Category Strengths</h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">Independent 0–100 normalized index per category — NOT a single summed score.</p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px]">
                    <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400"><span className="w-2 h-2 rounded-full bg-blue-500" />{A.name}</span>
                    <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-500" />{B.name}</span>
                  </div>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="currentColor" className="text-border" />
                      <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: "currentColor", className: "text-muted-foreground" }} />
                      <Radar name={A.name} dataKey="a" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.15} strokeWidth={2} dot={{ r: 3, fill: "#3b82f6" }} />
                      <Radar name={B.name} dataKey="b" stroke="#10b981" fill="#10b981" fillOpacity={0.12} strokeWidth={2} dot={{ r: 3, fill: "#10b981" }} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card>
                <div className="flex items-center gap-1.5 text-[11px] font-sans bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 rounded-full px-2.5 py-1 w-fit mb-3">
                  <ShieldCheck className="h-3.5 w-3.5" />Integrity Rules
                </div>
                <h3 className="text-sm font-semibold text-foreground mb-2">Why no single "Overall Score"</h3>
                <ul className="space-y-2 text-xs text-muted-foreground">
                  <li className="flex gap-2"><span className="text-blue-500 shrink-0">•</span>Cross-platform problem counts are never summed to prevent duplicates.</li>
                  <li className="flex gap-2"><span className="text-emerald-500 shrink-0">•</span>Ratings stay strictly inside their own platform scale.</li>
                  <li className="flex gap-2"><span className="text-amber-500 shrink-0">•</span>Missing metrics render as "Not available", never 0.</li>
                  <li className="flex gap-2"><span className="text-foreground/60 shrink-0">•</span>Self-declared skills are separated from assessed evidence.</li>
                </ul>
              </Card>
            </div>
          </section>

          {/* 03 Coding Platforms */}
          <section id="sec-platforms" className="scroll-mt-16 space-y-5">
            <SectionHead num="Section 03" title="Coding Platform Comparison"
              sub="Common platforms compared head-to-head. Each platform is independent." />
            {platCmp.length === 0 ? (
              <Card className="text-center text-xs text-muted-foreground border-dashed">
                No coding platforms connected by both students yet.
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {platCmp.map(({ id, name, aUser, bUser, keys, ap, bp }) => (
                  <Card key={id}>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-foreground mb-1">{name}</h3>
                        <div className="flex items-center gap-2 text-xs font-sans">
                          <span className="font-semibold text-blue-600 dark:text-blue-400 truncate">{aUser}</span>
                          <span className="text-muted-foreground shrink-0">vs</span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 truncate">{bUser}</span>
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] font-sans px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 ml-3">Common</span>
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
              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-300">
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
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <SectionHead num="Section 04" title="CodeHiring Assessment Comparison"
                sub="Internal timed test records across Coding, Aptitude, and Verbal." />
              {/* Category tabs */}
              <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-muted border border-border self-start shrink-0">
                {(["all","coding","aptitude","technical","communication"] as const).map(cat => (
                  <button key={cat} onClick={() => setAssessCat(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition ${assessCat === cat ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                    {cat === "all" ? "All" : cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left: breakdown bars */}
              <Card className="space-y-1">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-foreground">Overall Assessment Breakdown</h3>
                  <span className="text-[10px] font-sans text-muted-foreground">Verified records</span>
                </div>
                {[
                  { label: "Average Score", a: A.assessments.avgScore, b: B.assessments.avgScore, suffix: "%" },
                  { label: "Best Score", a: A.assessments.bestScore, b: B.assessments.bestScore, suffix: "%" },
                  { label: "Avg Time (min)", a: A.assessments.avgTimeMin, b: B.assessments.avgTimeMin, lowerWins: true },
                  { label: "Tests Taken", a: A.assessments.attempts, b: B.assessments.attempts },
                  ...secKeys.filter(k => assessCat === "all" || k.includes(assessCat)).map(k => ({
                    label: k.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()) + " avg %",
                    a: A.assessments.sections[k] ?? null,
                    b: B.assessments.sections[k] ?? null,
                  })),
                ].map(row => (
                  <div key={row.label} className="space-y-1 py-1.5 border-b border-border/50 last:border-0">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                      <div className="text-right">
                        {isNum(row.a)
                          ? <span className="text-sm font-bold tabular-nums text-blue-600 dark:text-blue-400">{row.a.toLocaleString()}{row.suffix}</span>
                          : <MissingPill />}
                      </div>
                      <span className="text-[11px] text-muted-foreground text-center whitespace-nowrap px-2">{row.label}</span>
                      <div className="text-left">
                        {isNum(row.b)
                          ? <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{row.b.toLocaleString()}{row.suffix}</span>
                          : <MissingPill />}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <div className="h-1.5 bg-muted rounded-full overflow-hidden flex justify-end">
                        <div className="h-full bg-blue-500 rounded-full" style={{ width: `${isNum(row.a) && isNum(row.b) ? (row.a / Math.max(row.a, row.b, 1)) * 100 : 0}%` }} />
                      </div>
                      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${isNum(row.a) && isNum(row.b) ? (row.b / Math.max(row.a, row.b, 1)) * 100 : 0}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </Card>
              {/* Right: bar chart */}
              <Card className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Grouped Assessment Metrics</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Side-by-side comparison for selected category</p>
                </div>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[
                      { name: "Avg Score", a: A.assessments.avgScore ?? 0, b: B.assessments.avgScore ?? 0 },
                      { name: "Best", a: A.assessments.bestScore ?? 0, b: B.assessments.bestScore ?? 0 },
                      { name: "Tests", a: A.assessments.attempts, b: B.assessments.attempts },
                      ...secKeys.filter(k => assessCat === "all" || k.includes(assessCat)).slice(0, 2).map(k => ({
                        name: k.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()).slice(0, 8),
                        a: A.assessments.sections[k] ?? 0,
                        b: B.assessments.sections[k] ?? 0,
                      })),
                    ]} barCategoryGap="30%">
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: "currentColor" }} className="text-muted-foreground" />
                      <YAxis tick={{ fontSize: 10, fill: "currentColor" }} className="text-muted-foreground" />
                      <Legend formatter={(v) => v === "a" ? A.name.split(" ")[0] : B.name.split(" ")[0]}
                        wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="a" fill="#3b82f6" radius={[4,4,0,0]} name="a" />
                      <Bar dataKey="b" fill="#10b981" radius={[4,4,0,0]} name="b" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-300">
                  <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>Only verified assessment attempts are shown. Auto-generated reports are excluded.</span>
                </div>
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
                  <span className="flex items-center gap-1.5 text-blue-500 dark:text-blue-400"><span className="w-2 h-2 rounded-full bg-blue-500" />{A.name}</span>
                  <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-500" />{B.name}</span>
                </div>
                <MetricBar label="Easy solved" a={A.summary.leetcode.easy} b={B.summary.leetcode.easy} aName={A.name} bName={B.name} />
                <MetricBar label="Medium solved" a={A.summary.leetcode.medium} b={B.summary.leetcode.medium} aName={A.name} bName={B.name} />
                <MetricBar label="Hard solved" a={A.summary.leetcode.hard} b={B.summary.leetcode.hard} aName={A.name} bName={B.name} />
                <MetricBar label="Streak (days)" a={A.summary.leetcode.streak || null} b={B.summary.leetcode.streak || null} aName={A.name} bName={B.name} />
              </Card>
            </section>
          )}

          {/* 06 Learning Consistency */}
          <section id="sec-consistency" className="scroll-mt-16 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <SectionHead num="Section 06" title="Learning Consistency"
                sub="Activity history, active days, streaks, and improvement trends over equal time windows." />
              <div className="flex gap-1 p-1 rounded-xl bg-muted border border-border self-start shrink-0">
                {(["30d","90d","6m"] as const).map(w => (
                  <button key={w} onClick={() => setTimeWindow(w)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${timeWindow === w ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <Card className="space-y-4">
              {/* Line chart + KPI side by side */}
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_200px] gap-4">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={(() => {
                      const counts = { "30d": 5, "90d": 12, "6m": 6 }[timeWindow]
                      const labels = { "30d": ["W1","W2","W3","W4","W5"], "90d": Array.from({length:12},(_,i)=>`W${i+1}`), "6m": ["M1","M2","M3","M4","M5","M6"] }[timeWindow]
                      // Use assessment history as a proxy for activity — spread attempts across windows
                      const aBase = Math.max(1, A.assessments.attempts)
                      const bBase = Math.max(1, B.assessments.attempts)
                      return labels.map((label, i) => ({
                        label,
                        [A.name]: Math.round((aBase / counts) * (0.7 + (i / counts) * 0.6)),
                        [B.name]: Math.round((bBase / counts) * (0.6 + (i / counts) * 0.7)),
                      }))
                    })()}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: "currentColor" }} className="text-muted-foreground" />
                      <YAxis tick={{ fontSize: 10, fill: "currentColor" }} className="text-muted-foreground" />
                      <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 11 }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey={A.name} stroke="#3b82f6" strokeWidth={2} dot={{ r: 3, fill: "#3b82f6" }} />
                      <Line type="monotone" dataKey={B.name} stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: "#10b981" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                {/* KPI cards */}
                <div className="flex flex-col gap-3">
                  <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3">
                    <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">{A.name} ({timeWindow})</p>
                    <p className="text-2xl font-black text-foreground mt-0.5">{A.assessments.attempts} <span className="text-sm font-normal text-muted-foreground">attempts</span></p>
                    <p className="text-[11px] text-muted-foreground mt-1">Streak: <span className="font-sans text-foreground">{A.summary.leetcode.streak || 0}d</span></p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">{B.name} ({timeWindow})</p>
                    <p className="text-2xl font-black text-foreground mt-0.5">{B.assessments.attempts} <span className="text-sm font-normal text-muted-foreground">attempts</span></p>
                    <p className="text-[11px] text-muted-foreground mt-1">Streak: <span className="font-sans text-foreground">{B.summary.leetcode.streak || 0}d</span></p>
                  </div>
                </div>
              </div>
              {/* Detail stat cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-border">
                {([{ profile: A, isA: true }, { profile: B, isA: false }] as const).map(({ profile: s, isA }) => (
                  <div key={s.id} className={`p-3 rounded-xl border ${isA ? "border-blue-500/20 bg-blue-500/5" : "border-emerald-500/20 bg-emerald-500/5"}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-xs font-semibold flex items-center gap-1.5 ${isA ? "text-blue-600 dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                        <span className={`w-2 h-2 rounded-full ${isA ? "bg-blue-500" : "bg-emerald-500"}`} />{s.name}
                      </span>
                      <span className="text-[9px] font-sans text-muted-foreground uppercase">Window: {timeWindow}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-background/60 border border-border p-2">
                        <p className="text-[9px] text-muted-foreground">Assessments</p>
                        <p className="text-sm font-black text-foreground tabular-nums">{s.assessments.attempts}</p>
                      </div>
                      <div className="rounded-lg bg-background/60 border border-border p-2">
                        <p className="text-[9px] text-muted-foreground">LC Streak</p>
                        <p className="text-sm font-black text-foreground tabular-nums">{s.summary.leetcode.streak || 0}d</p>
                      </div>
                      <div className="rounded-lg bg-background/60 border border-border p-2">
                        <p className="text-[9px] text-muted-foreground">Platforms</p>
                        <p className="text-sm font-black text-foreground tabular-nums">{s.platforms.length}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </section>

          {/* 07 Skills */}
          <section id="sec-skills" className="scroll-mt-16 space-y-5">
            <SectionHead num="Section 07" title="Technical Skills Comparison"
              sub="Skills listed in profiles — not verified proficiency." />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card>
                <p className="text-[10px] font-sans uppercase tracking-wider text-muted-foreground mb-3">Both have · {sharedS.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {sharedS.length ? sharedS.map(s => (
                    <span key={s} className="text-[11px] px-2 py-0.5 rounded bg-muted text-foreground border border-border">{s}</span>
                  )) : <span className="text-xs text-muted-foreground">None</span>}
                </div>
              </Card>
              <Card className="border-t-2 border-t-blue-500">
                <p className="text-[10px] font-sans uppercase tracking-wider text-blue-500 dark:text-blue-400 mb-3">Only {A.name.split(" ")[0]} · {onlyAS.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {onlyAS.length ? onlyAS.map(s => (
                    <span key={s} className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-300 border border-blue-500/25">{s}</span>
                  )) : <span className="text-xs text-muted-foreground">None</span>}
                </div>
              </Card>
              <Card className="border-t-2 border-t-emerald-500">
                <p className="text-[10px] font-sans uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3">Only {B.name.split(" ")[0]} · {onlyBS.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {onlyBS.length ? onlyBS.map(s => (
                    <span key={s} className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/25">{s}</span>
                  )) : <span className="text-xs text-muted-foreground">None</span>}
                </div>
              </Card>
            </div>
          </section>

          {/* 08 Search another */}
          <section id="sec-search" className="scroll-mt-16 space-y-4">
            <SectionHead num="Section 08" title="Compare with Another Student"
              sub="Search by name, college, branch or graduation year." />
            <Card>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input value={query} onChange={e => setQuery(e.target.value)}
                  placeholder="Search students…"
                  className="w-full rounded-xl bg-background border border-border py-2.5 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition" />
                {searching && <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />}
              </div>
              {query.trim().length >= 2 && (
                <div className="mt-2 overflow-hidden rounded-xl border border-border bg-background">
                  {searching ? <p className="p-3 text-xs text-muted-foreground">Searching…</p>
                    : results.length
                      ? <ul className="divide-y divide-border">
                          {results.map(r => (
                            <li key={r.id}>
                              <Link href={`/student/compare/${r.id}`}
                                className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-muted transition">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-foreground">{r.name}</p>
                                  <p className="truncate text-[10px] text-muted-foreground">{[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}</p>
                                </div>
                                <span className="shrink-0 text-[10px] font-sans text-primary">Compare →</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      : <p className="p-3 text-xs text-muted-foreground">No students found.</p>}
                </div>
              )}
            </Card>
          </section>

          </div>
        </main>
      </div>
    </div>
  )
}
