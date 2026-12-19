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

type Row = { label: string; a: number | string | null; b: number | string | null; dir?: 1 | -1 | 0; suffix?: string }
type Tally = Record<string, { a: number; b: number; tie: number }>

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const show = (v: number | string | null, suffix = "") =>
  v === null || v === "" ? null : isNum(v) ? `${v.toLocaleString()}${suffix}` : String(v)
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

const IGNORED = new Set([
  "submissionCalendar","recentAcSubmissions","submissions","contests",
  "contributionCalendar","languages","tags","username",
])

function CompareTable({ rows, A, B }: { rows: Row[]; A: Profile; B: Profile }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-[14px]">
        <thead>
          <tr className="bg-muted/40 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2.5 w-[40%]">Metric</th>
            <th className="px-4 py-2.5 text-teal-700 dark:text-teal-300">{A.name}</th>
            <th className="px-4 py-2.5 text-orange-700 dark:text-orange-300">{B.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => {
            let wa = false, wb = false, tie = false
            if (r.dir && isNum(r.a) && isNum(r.b)) {
              if (r.a === r.b) tie = true
              else if ((r.a > r.b) === (r.dir === 1)) wa = true
              else wb = true
            }
            const cell = (v: Row["a"], win: boolean, tone: string) => {
              const text = show(v, r.suffix)
              return text === null
                ? <td className="px-4 py-2.5 italic text-muted-foreground text-xs">Not available</td>
                : <td className={`px-4 py-2.5 ${win ? `font-bold ${tone}` : ""}`}>{text}</td>
            }
            return (
              <tr key={r.label} className="border-t border-border">
                <td className="px-4 py-2.5 text-muted-foreground">
                  {r.label}
                  {tie && <span className="ml-1.5 text-[10px] font-semibold text-muted-foreground/60">tie</span>}
                </td>
                {cell(r.a, wa, "bg-teal-500/10")}
                {cell(r.b, wb, "bg-orange-500/10")}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-40">
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      <p className="mb-3 mt-0.5 max-w-[70ch] text-sm text-muted-foreground">{sub}</p>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="mt-2 rounded-xl border border-dashed border-border bg-card/50 px-4 py-3 text-sm text-muted-foreground">
    {children}
  </div>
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
      .then(async r => {
        const body = await r.json()
        if (!r.ok) throw new Error(body.error || "Unable to load comparison")
        return body
      })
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
        .then(r => r.json())
        .then(body => { if (active) setResults(body.results || []) })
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
      const keys = Object.keys(l.stats)
        .filter(k => !IGNORED.has(k) && isNum(l.stats[k]) && isNum(r.stats[k]))
        .slice(0, 10)
      return {
        id: l.id, name: l.name,
        usernames: `${l.username} vs ${r.username}`,
        rows: keys.map<Row>(k => ({
          label: pretty(k), a: l.stats[k] as number, b: r.stats[k] as number,
          dir: /rank|time|penalt/i.test(k) ? -1 : 1,
        })),
      }
    })

    const a = A.assessments, b = B.assessments
    const sectionKeys = Array.from(new Set([...Object.keys(a.sections), ...Object.keys(b.sections)])).sort()
    const assessmentRows: Row[] = [
      { label: "Assessments taken", a: a.attempts, b: b.attempts, dir: 1 },
      { label: "Average overall score (%)", a: a.avgScore, b: b.avgScore, dir: 1 },
      { label: "Best overall score (%)", a: a.bestScore, b: b.bestScore, dir: 1 },
      ...sectionKeys.map<Row>(k => ({
        label: `${pretty(k)} section, average (%)`,
        a: a.sections[k] ?? null, b: b.sections[k] ?? null, dir: 1,
      })),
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

  if (loading) return (
    <div className="flex items-center justify-center py-24 text-muted-foreground">
      <Loader2 className="mr-2 h-5 w-5 animate-spin" />Preparing the comparison…
    </div>
  )
  if (error) return (
    <div className="rounded-xl border border-border bg-card p-8 text-center">
      <p className="font-semibold text-foreground">{error}</p>
      <Link href="/student/analytics" className="mt-4 inline-flex text-sm text-primary hover:underline">Back to analytics</Link>
    </div>
  )
  if (!view) return null

  const { A, B, tally, overview, platformRows, onlyA, onlyB, assessmentRows, practiceRows, sharedSkills, skillsA, skillsB } = view

  const groups = ["Coding platforms", "Assessments", "Practice"]

  const summaryEl = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map(g => {
        const t = tally[g]
        if (!t) return (
          <div key={g} className="rounded-xl border border-border bg-card p-4">
            <b className="mb-1 block text-sm">{g}</b>
            <p className="text-sm text-muted-foreground">Not enough data to compare.</p>
          </div>
        )
        const n = t.a + t.b + t.tie
        const lead = t.a === t.b ? "Even" : `${first(t.a > t.b ? A.name : B.name)} leads`
        return (
          <div key={g} className="rounded-xl border border-border bg-card p-4">
            <b className="mb-1.5 block text-sm">{g}</b>
            <div className="mb-1.5 flex h-2 overflow-hidden rounded bg-border" role="img" aria-label={`${lead}`}>
              <i className="block bg-teal-600" style={{ width: `${(t.a / n) * 100}%` }} />
              <i className="block bg-gray-400/60" style={{ width: `${(t.tie / n) * 100}%` }} />
              <i className="block bg-orange-600" style={{ width: `${(t.b / n) * 100}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">
              {lead}: {t.a} for {first(A.name)}, {t.b} for {first(B.name)}{t.tie ? `, ${t.tie} tied` : ""}
            </p>
          </div>
        )
      })}
    </div>
  )

  const chip = (s: string, tone: string) => (
    <span key={s} className={`rounded-full border px-2.5 py-0.5 text-xs ${tone}`}>{s}</span>
  )

  const nav = [
    ["s1","Overview"],["s2","Summary"],["s3","Platforms"],
    ["s4","Assessments"],["s5","Practice"],["s6","Skills"],
  ]

  return (
    <div className="mx-auto max-w-4xl pb-16">
      {/* Sticky header */}
      <div className="sticky top-0 z-10 -mx-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/student/analytics"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />Back to analytics
          </Link>
        </div>
        <div className="mt-2 grid grid-cols-1 items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr]">
          <div className="truncate rounded-lg border-2 border-teal-600 px-3 py-2 text-sm font-semibold">
            {A.name} <span className="font-normal text-muted-foreground">(you)</span>
          </div>
          <span className="hidden text-sm text-muted-foreground sm:block">vs</span>
          <div className="truncate rounded-lg border-2 border-orange-600 px-3 py-2 text-sm font-semibold">{B.name}</div>
        </div>
        <nav aria-label="Sections" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {nav.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="hover:text-foreground hover:underline">{label}</a>
          ))}
        </nav>
      </div>

      <div className="mt-6 space-y-10">
        <Section id="s1" title="Student overview" sub="Profile details — shown side by side, not scored.">
          <CompareTable rows={overview} A={A} B={B} />
        </Section>

        <Section id="s2" title="Overall summary" sub="Who leads on each group of comparable metrics. Missing data is left out.">
          {summaryEl}
        </Section>

        <Section id="s3" title="Coding platforms" sub="Each platform compared on its own. Ratings from different platforms are never compared with each other.">
          {platformRows.length
            ? platformRows.map(p => (
              <div key={p.id}>
                <h3 className="mb-1.5 mt-5 flex flex-wrap items-baseline gap-2.5 text-sm font-semibold">
                  {p.name}
                  <small className="text-xs font-normal text-muted-foreground">{p.usernames}</small>
                </h3>
                <CompareTable rows={p.rows} A={A} B={B} />
              </div>
            ))
            : <Empty>These two students have no coding platform in common yet.</Empty>
          }
          <Empty>
            {onlyA.length || onlyB.length
              ? <>
                Not compared: {onlyA.length ? `${first(A.name)} only has ${onlyA.map(p => p.name).join(", ")}. ` : ""}
                {onlyB.length ? `${first(B.name)} only has ${onlyB.map(p => p.name).join(", ")}.` : ""}
              </>
              : "Every connected platform is shared."
            }
          </Empty>
        </Section>

        <Section id="s4" title="CodeHiring assessments" sub="Scores from tests taken on CodeHiring. A blank means no record, not a zero.">
          <CompareTable rows={assessmentRows} A={A} B={B} />
        </Section>

        <Section id="s5" title="Problem-solving and practice" sub="LeetCode difficulty counts are shown side by side. Only streak is scored.">
          {practiceRows.length
            ? <CompareTable rows={practiceRows} A={A} B={B} />
            : <Empty>Both students need a connected LeetCode account to compare practice here.</Empty>
          }
        </Section>

        <Section id="s6" title="Technical skills" sub="Skills each student listed in their profile. A listed skill is not proof of proficiency.">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-bold">Both list ({sharedSkills.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {sharedSkills.length ? sharedSkills.map(s => chip(s, "border-foreground/30 text-foreground")) : <span className="text-xs text-muted-foreground">None</span>}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-bold text-teal-700 dark:text-teal-300">Only {first(A.name)} ({skillsA.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {skillsA.length ? skillsA.map(s => chip(s, "border-teal-600/50 text-teal-700 dark:text-teal-300")) : <span className="text-xs text-muted-foreground">None</span>}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="mb-2 text-sm font-bold text-orange-700 dark:text-orange-300">Only {first(B.name)} ({skillsB.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {skillsB.length ? skillsB.map(s => chip(s, "border-orange-600/50 text-orange-700 dark:text-orange-300")) : <span className="text-xs text-muted-foreground">None</span>}
              </div>
            </div>
          </div>
        </Section>

        {/* Search another student */}
        <section className="rounded-xl border border-border bg-card p-5">
          <label className="mb-2 block text-sm font-semibold text-foreground">Compare with another student</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search name, college, branch or graduation year…"
              className="w-full rounded-lg border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
          {query.trim().length >= 2 && (
            <div className="mt-2 divide-y divide-border rounded-xl border border-border overflow-hidden">
              {searching
                ? <p className="p-3 text-sm text-muted-foreground">Searching…</p>
                : results.length
                  ? results.map(r => (
                    <Link key={r.id} href={`/student/compare/${r.id}`} className="block p-3 hover:bg-muted/40 transition-colors">
                      <p className="text-sm font-medium text-foreground">{r.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}
                      </p>
                    </Link>
                  ))
                  : <p className="p-3 text-sm text-muted-foreground">No students found.</p>
              }
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
