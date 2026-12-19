"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Search } from "lucide-react"

type Platform = { id: string; name: string; username: string; url: string | null; stats: Record<string, number | string | boolean>; recentSubmissions: Array<{ title: string }> }
type Assessments = { attempts: number; avgScore: number | null; bestScore: number | null; avgTimeMin: number | null; sections: Record<string, number> }
type Profile = {
  id: string; name: string; college: string; collegeCode: string; branch: string; degree: string
  graduationYear: number | null; skills: string[]; isOpenToWork: boolean
  summary: { problemsSolved: number; contests: number; highestRating: number; githubContributions: number; leetcode: { easy: number; medium: number; hard: number; ranking: number; streak: number } }
  platforms: Platform[]
  assessments: Assessments
}
type SearchResult = { id: string; name: string; college: string; branch: string; graduationYear: number | null }

// direction: 1 = higher is better, -1 = lower is better, 0 = shown side by side but not scored
type Row = { label: string; a: number | string | null; b: number | string | null; dir?: 1 | -1 | 0; suffix?: string }
type Tally = Record<string, { a: number; b: number; tie: number }>

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const show = (v: number | string | null, suffix = "") => v === null || v === "" ? null : isNum(v) ? `${v.toLocaleString()}${suffix}` : String(v)
const pretty = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())
const first = (name: string) => name.split(" ")[0] || name
function addToTally(tally: Tally, group: string, rows: Row[]) {
  for (const r of rows) {
    if (!r.dir || !isNum(r.a) || !isNum(r.b)) continue
    const t = (tally[group] ||= { a: 0, b: 0, tie: 0 })
    if (r.a === r.b) t.tie++
    else if ((r.a > r.b) === (r.dir === 1)) t.a++
    else t.b++
  }
}
const IGNORED = new Set(["submissionCalendar", "recentAcSubmissions", "submissions", "contests", "contributionCalendar", "languages", "tags", "username"])

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?"
}

// One metric per row: value | label + split bar | value. The leading side gets the accent.
function VersusRows({ rows }: { rows: Row[] }) {
  return (
    <div className="divide-y divide-border">
      {rows.map(r => {
        let aWins = false, bWins = false, tie = false
        if (r.dir && isNum(r.a) && isNum(r.b)) {
          if (r.a === r.b) tie = true
          else if ((r.a > r.b) === (r.dir === 1)) aWins = true
          else bWins = true
        }
        const ta = show(r.a, r.suffix), tb = show(r.b, r.suffix)
        const numeric = isNum(r.a) && isNum(r.b)
        const max = numeric ? Math.max(r.a as number, r.b as number, 1) : 1
        const wa = numeric ? ((r.a as number) / max) * 100 : 0
        const wb = numeric ? ((r.b as number) / max) * 100 : 0
        const val = (t: string | null, win: boolean, tone: string, align: string) => (
          <div className={`min-w-0 ${align}`}>
            {t === null
              ? <span className="text-sm italic text-muted-foreground">Not available</span>
              : <span className={`break-words text-lg font-extrabold tabular-nums ${win ? tone : "text-foreground"}`}>{t}</span>}
            {win && <span className={`ml-1.5 align-middle text-[10px] font-bold uppercase tracking-wider ${tone}`}>Ahead</span>}
          </div>
        )
        return (
          <div key={r.label} className="grid grid-cols-[1fr_1.1fr_1fr] items-center gap-3 px-4 py-3.5">
            {val(ta, aWins, "text-cyan-600 dark:text-cyan-300", "text-right")}
            <div className="min-w-0 text-center">
              <p className="text-xs font-semibold text-muted-foreground">{r.label}{tie && <span className="ml-1 text-[10px] uppercase tracking-wide">· tie</span>}</p>
              {numeric && (
                <div className="mt-1.5 flex h-1.5 gap-0.5" aria-hidden="true">
                  <div className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-muted"><div className="rounded-l-full bg-cyan-500" style={{ width: `${wa}%` }} /></div>
                  <div className="flex flex-1 overflow-hidden rounded-r-full bg-muted"><div className="rounded-r-full bg-fuchsia-500" style={{ width: `${wb}%` }} /></div>
                </div>
              )}
            </div>
            {val(tb, bWins, "text-fuchsia-600 dark:text-fuchsia-300", "text-left")}
          </div>
        )
      })}
    </div>
  )
}

function Panel({ id, title, sub, children }: { id: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-44 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="border-b border-border bg-muted/30 px-4 py-3.5">
        <h2 className="text-base font-extrabold tracking-tight text-foreground">{title}</h2>
        <p className="mt-0.5 max-w-[70ch] text-xs text-muted-foreground">{sub}</p>
      </div>
      <div>{children}</div>
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 py-4 text-sm text-muted-foreground">{children}</p>
)

export function ComparisonClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<{ me: Profile; peer: Profile } | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true); setError("")
    fetch(`/api/student/compare?studentId=${encodeURIComponent(studentId)}`, { cache: "no-store" })
      .then(async r => { const body = await r.json(); if (!r.ok) throw new Error(body.error || "Unable to load comparison"); return body })
      .then(body => { if (active) setData(body) })
      .catch(e => { if (active) setError(e.message || "Unable to load comparison") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [studentId])

  useEffect(() => {
    const value = query.trim()
    if (value.length < 2) { setResults([]); return }
    let active = true
    const timer = setTimeout(() => {
      setSearching(true)
      fetch(`/api/student/compare?q=${encodeURIComponent(value)}`, { cache: "no-store" })
        .then(r => r.json()).then(body => { if (active) setResults(body.results || []) })
        .catch(() => { if (active) setResults([]) })
        .finally(() => { if (active) setSearching(false) })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [query])

  const view = useMemo(() => {
    if (!data) return null
    const { me: A, peer: B } = data
    const tally: Tally = {}

    const overview: Row[] = [
      { label: "Degree", a: A.degree || null, b: B.degree || null },
      { label: "Branch", a: A.branch || null, b: B.branch || null },
      { label: "College", a: A.college || null, b: B.college || null },
      { label: "Graduation year", a: A.graduationYear, b: B.graduationYear },
      { label: "Connected platforms", a: A.platforms.map(p => p.name).join(", ") || "None", b: B.platforms.map(p => p.name).join(", ") || "None" },
    ]

    const shared = A.platforms.filter(p => B.platforms.some(q => q.id === p.id))
    const onlyA = A.platforms.filter(p => !B.platforms.some(q => q.id === p.id))
    const onlyB = B.platforms.filter(p => !A.platforms.some(q => q.id === p.id))
    const platformRows = shared.map(l => {
      const r = B.platforms.find(p => p.id === l.id)!
      const keys = Object.keys(l.stats).filter(k => !IGNORED.has(k) && isNum(l.stats[k]) && isNum(r.stats[k])).slice(0, 10)
      return {
        id: l.id, name: l.name, usernames: `${l.username} vs ${r.username}`,
        rows: keys.map<Row>(k => ({ label: pretty(k), a: l.stats[k] as number, b: r.stats[k] as number, dir: /rank|time|penalt/i.test(k) ? -1 : 1 })),
      }
    })

    const a = A.assessments, b = B.assessments
    const sectionKeys = Array.from(new Set([...Object.keys(a.sections), ...Object.keys(b.sections)])).sort()
    const assessmentRows: Row[] = [
      { label: "Assessments taken", a: a.attempts, b: b.attempts, dir: 1 },
      { label: "Average overall score (%)", a: a.avgScore, b: b.avgScore, dir: 1 },
      { label: "Best overall score (%)", a: a.bestScore, b: b.bestScore, dir: 1 },
      ...sectionKeys.map<Row>(k => ({ label: `${pretty(k)} section, average (%)`, a: a.sections[k] ?? null, b: b.sections[k] ?? null, dir: 1 })),
      { label: "Average time per test (min)", a: a.avgTimeMin, b: b.avgTimeMin, dir: 0 },
    ]

    const lcA = A.summary.leetcode, lcB = B.summary.leetcode
    const hasLc = (p: Profile) => p.platforms.some(x => x.id.toLowerCase() === "leetcode")
    const practiceRows: Row[] = hasLc(A) && hasLc(B) ? [
      { label: "LeetCode easy solved", a: lcA.easy, b: lcB.easy, dir: 0 },
      { label: "LeetCode medium solved", a: lcA.medium, b: lcB.medium, dir: 0 },
      { label: "LeetCode hard solved", a: lcA.hard, b: lcB.hard, dir: 0 },
      { label: "LeetCode streak (days)", a: lcA.streak || null, b: lcB.streak || null, dir: 1 },
    ] : []

    platformRows.forEach(p => addToTally(tally, "Coding platforms", p.rows))
    addToTally(tally, "Assessments", assessmentRows)
    addToTally(tally, "Practice", practiceRows)

    const lower = (list: string[]) => list.map(s => s.toLowerCase())
    const sa = lower(A.skills), sb = lower(B.skills)
    const sharedSkills = A.skills.filter(s => sb.includes(s.toLowerCase()))
    const skillsA = A.skills.filter(s => !sb.includes(s.toLowerCase()))
    const skillsB = B.skills.filter(s => !sa.includes(s.toLowerCase()))

    return { A, B, tally, overview, platformRows, shared, onlyA, onlyB, assessmentRows, practiceRows, sharedSkills, skillsA, skillsB }
  }, [data])

  if (loading) return <div className="flex items-center justify-center py-24 text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Preparing the comparison…</div>
  if (error) return <div className="rounded-xl border border-border bg-card p-8 text-center"><p className="font-semibold text-foreground">{error}</p><Link href="/student/leaderboard" className="mt-4 inline-flex text-sm text-primary hover:underline">Back to leaderboard</Link></div>
  if (!view) return null

  const { A, B, tally, overview, platformRows, onlyA, onlyB, assessmentRows, practiceRows, sharedSkills, skillsA, skillsB } = view

  const groups = ["Coding platforms", "Assessments", "Practice"]
  const nav = [["s1", "Overview"], ["s2", "Scoreboard"], ["s3", "Platforms"], ["s4", "Assessments"], ["s5", "Practice"], ["s6", "Skills"]]

  const chip = (s: string, tone: string) => <span key={s} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{s}</span>
  const hero = (p: Profile, side: "a" | "b") => {
    const tone = side === "a" ? "from-cyan-500/20 to-transparent border-cyan-500/40" : "from-fuchsia-500/20 to-transparent border-fuchsia-500/40"
    const badge = side === "a" ? "bg-cyan-500 text-white" : "bg-fuchsia-500 text-white"
    return (
      <div className={`flex items-center gap-3 rounded-2xl border bg-gradient-to-br p-3.5 ${tone} ${side === "b" ? "sm:flex-row-reverse sm:text-right" : ""}`}>
        <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-base font-extrabold ${badge}`}>{initials(p.name)}</div>
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold text-foreground">{p.name}{side === "a" && <span className="ml-1.5 text-xs font-medium text-muted-foreground">you</span>}</p>
          <p className="truncate text-xs text-muted-foreground">{[p.branch, p.graduationYear].filter(Boolean).join(" · ") || "Profile details not provided"}</p>
        </div>
      </div>
    )
  }

  const scoreboard = (
    <div className="grid gap-px bg-border sm:grid-cols-3">
      {groups.map(g => {
        const t = tally[g]
        const n = t ? t.a + t.b + t.tie : 0
        const lead = !t ? "Not enough data" : t.a === t.b ? "Even" : `${first(t.a > t.b ? A.name : B.name)} leads`
        return (
          <div key={g} className="bg-card p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{g}</p>
            {t ? (
              <>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="text-3xl font-black tabular-nums text-cyan-600 dark:text-cyan-300">{t.a}</span>
                  <span className="text-xs text-muted-foreground">{t.tie ? `${t.tie} tied` : "vs"}</span>
                  <span className="text-3xl font-black tabular-nums text-fuchsia-600 dark:text-fuchsia-300">{t.b}</span>
                </div>
                <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${lead}: ${t.a} to ${t.b}`}>
                  <i className="block bg-cyan-500" style={{ width: `${(t.a / n) * 100}%` }} />
                  <i className="block bg-muted-foreground/40" style={{ width: `${(t.tie / n) * 100}%` }} />
                  <i className="block bg-fuchsia-500" style={{ width: `${(t.b / n) * 100}%` }} />
                </div>
                <p className="mt-2 text-sm font-semibold text-foreground">{lead}</p>
              </>
            ) : <p className="mt-2 text-sm text-muted-foreground">{lead}</p>}
          </div>
        )
      })}
    </div>
  )

  const skillCol = (title: string, list: string[], tone: string, head: string) => (
    <div className="p-4">
      <p className={`mb-2 text-xs font-bold uppercase tracking-wider ${head}`}>{title} ({list.length})</p>
      <div className="flex flex-wrap gap-1.5">{list.length ? list.map(x => chip(x, tone)) : <span className="text-sm text-muted-foreground">None</span>}</div>
    </div>
  )

  return (
    <div className="mx-auto max-w-4xl pb-16">
      <div className="sticky top-0 z-10 -mx-4 border-b border-border bg-background/90 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <Link href="/student/leaderboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Back to leaderboard</Link>
        <nav aria-label="Sections" className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 text-sm">
          {nav.map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 rounded-full border border-border px-3 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">{label}</a>)}
        </nav>
      </div>

      <div className="mt-5 space-y-5">
        <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
          {hero(A, "a")}
          <span className="mx-auto grid h-10 w-10 place-items-center rounded-full border border-border bg-card text-xs font-black text-muted-foreground">VS</span>
          {hero(B, "b")}
        </div>

        <Panel id="s2" title="Scoreboard" sub="Who leads on each group of comparable metrics. There is no single overall winner, and missing data is left out.">{scoreboard}</Panel>

        <Panel id="s1" title="Student overview" sub="Profile details, shown side by side and not scored.">
          <VersusRows rows={overview} />
        </Panel>

        <Panel id="s3" title="Coding platforms" sub="Each platform is compared on its own, and only when both students connected it. Ratings from different platforms are never compared.">
          {platformRows.length ? platformRows.map(p => (
            <div key={p.id} className="border-b border-border last:border-0">
              <div className="flex flex-wrap items-baseline gap-2 bg-muted/20 px-4 py-2"><h3 className="text-sm font-bold">{p.name}</h3><span className="text-xs text-muted-foreground">{p.usernames}</span></div>
              <VersusRows rows={p.rows} />
            </div>
          )) : <Empty>These two students have no coding platform in common yet.</Empty>}
          <p className="border-t border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
            {onlyA.length || onlyB.length
              ? <>Not compared: {onlyA.length ? `${first(A.name)} only has ${onlyA.map(p => p.name).join(", ")}. ` : ""}{onlyB.length ? `${first(B.name)} only has ${onlyB.map(p => p.name).join(", ")}.` : ""}</>
              : "Every connected platform is shared."}
          </p>
        </Panel>

        <Panel id="s4" title="CodeHiring assessments" sub="Scores from tests taken on CodeHiring. A blank means no record, not a zero.">
          <VersusRows rows={assessmentRows} />
        </Panel>

        <Panel id="s5" title="Problem-solving and practice" sub="LeetCode difficulty counts are shown side by side. Only the streak is scored.">
          {practiceRows.length ? <VersusRows rows={practiceRows} /> : <Empty>Both students need a connected LeetCode account to compare practice here.</Empty>}
        </Panel>

        <Panel id="s6" title="Technical skills" sub="Skills each student listed in their profile. A listed skill is not proof of proficiency.">
          <div className="grid divide-border sm:grid-cols-3 sm:divide-x">
            {skillCol("Both list", sharedSkills, "bg-muted text-foreground", "text-muted-foreground")}
            {skillCol(`Only ${first(A.name)}`, skillsA, "bg-cyan-500/15 text-cyan-800 dark:text-cyan-200", "text-cyan-700 dark:text-cyan-300")}
            {skillCol(`Only ${first(B.name)}`, skillsB, "bg-fuchsia-500/15 text-fuchsia-800 dark:text-fuchsia-200", "text-fuchsia-700 dark:text-fuchsia-300")}
          </div>
        </Panel>

        <section className="rounded-2xl border border-border bg-card p-4">
          <label className="mb-2 block text-sm font-bold text-foreground">Compare with another student</label>
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, college, branch or graduation year…" className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40" /></div>
          {query.trim().length >= 2 && <div className="mt-2 divide-y divide-border rounded-xl border border-border">{searching ? <p className="p-3 text-sm text-muted-foreground">Searching…</p> : results.length ? results.map(r => <Link key={r.id} href={`/student/compare/${r.id}`} className="block p-3 hover:bg-muted/40"><p className="text-sm font-medium text-foreground">{r.name}</p><p className="text-xs text-muted-foreground">{[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}</p></Link>) : <p className="p-3 text-sm text-muted-foreground">No students found.</p>}</div>}
        </section>
      </div>
    </div>
  )
}
