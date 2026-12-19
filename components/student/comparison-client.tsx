"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Search, Trophy, Code2, BookOpen, Cpu, Star } from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

type Platform = {
  id: string
  name: string
  username: string
  url: string | null
  stats: Record<string, number | string | boolean>
  recentSubmissions: Array<{ title: string }>
}
type Assessments = {
  attempts: number
  avgScore: number | null
  bestScore: number | null
  avgTimeMin: number | null
  sections: Record<string, number>
}
type Profile = {
  id: string
  name: string
  college: string
  collegeCode: string
  branch: string
  degree: string
  graduationYear: number | null
  skills: string[]
  isOpenToWork: boolean
  summary: {
    problemsSolved: number
    contests: number
    highestRating: number
    githubContributions: number
    leetcode: { easy: number; medium: number; hard: number; ranking: number; streak: number }
  }
  platforms: Platform[]
  assessments: Assessments
}
type SearchResult = { id: string; name: string; college: string; branch: string; graduationYear: number | null }

// ─── Helpers ──────────────────────────────────────────────────────────────────

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
const fmt = (v: number | null) => v === null ? "—" : v.toLocaleString()
const pct = (v: number | null) => v === null ? "—" : `${v}%`
const initials = (name: string) =>
  name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?"

const IGNORED = new Set([
  "submissionCalendar", "recentAcSubmissions", "submissions", "contests",
  "contributionCalendar", "languages", "tags", "username",
])

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ name, color }: { name: string; color: string }) {
  return (
    <div
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-black text-white"
      style={{ background: color }}
    >
      {initials(name)}
    </div>
  )
}

// ─── Stat card: big number + label ───────────────────────────────────────────

function StatCard({
  label, aVal, bVal, aName, bName, aColor, bColor, higherWins = true,
}: {
  label: string
  aVal: number | null
  bVal: number | null
  aName: string
  bName: string
  aColor: string
  bColor: string
  higherWins?: boolean
}) {
  const aWins = isNum(aVal) && isNum(bVal) && aVal !== bVal && (higherWins ? aVal > bVal : aVal < bVal)
  const bWins = isNum(aVal) && isNum(bVal) && aVal !== bVal && !aWins
  const tied  = isNum(aVal) && isNum(bVal) && aVal === bVal

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{label}</p>
      <div className="flex items-end justify-between gap-2">
        {/* You */}
        <div className="text-center">
          <p className="text-[10px] font-medium text-muted-foreground mb-1">{aName}</p>
          <p
            className="text-2xl font-black"
            style={{ color: aWins ? aColor : tied ? "#6b7280" : "#6b7280" }}
          >
            {fmt(aVal)}
          </p>
          {aWins && (
            <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ background: aColor }}>
              Ahead
            </span>
          )}
        </div>
        {/* Bar */}
        <div className="flex-1 px-2">
          {isNum(aVal) && isNum(bVal) ? (
            <div className="relative h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="absolute left-0 top-0 h-full rounded-full transition-all"
                style={{
                  width: `${aVal + bVal === 0 ? 50 : Math.round((aVal / (aVal + bVal)) * 100)}%`,
                  background: aColor,
                }}
              />
            </div>
          ) : (
            <div className="h-2 rounded-full bg-muted" />
          )}
          <p className="mt-1 text-center text-[10px] text-muted-foreground">vs</p>
        </div>
        {/* Peer */}
        <div className="text-center">
          <p className="text-[10px] font-medium text-muted-foreground mb-1">{bName}</p>
          <p
            className="text-2xl font-black"
            style={{ color: bWins ? bColor : tied ? "#6b7280" : "#6b7280" }}
          >
            {fmt(bVal)}
          </p>
          {bWins && (
            <span className="mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ background: bColor }}>
              Ahead
            </span>
          )}
        </div>
      </div>
      {tied && <p className="mt-2 text-center text-xs text-muted-foreground">Tied</p>}
    </div>
  )
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({
  icon: Icon, title, children,
}: {
  icon: React.ElementType
  title: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-4 w-4 text-primary" />
        </div>
        <h2 className="text-base font-bold text-foreground">{title}</h2>
      </div>
      {children}
    </div>
  )
}

// ─── Platform row: single metric ──────────────────────────────────────────────

function MetricRow({
  label, aVal, bVal, aColor, bColor, lowerWins = false,
}: {
  label: string
  aVal: number | string | null
  bVal: number | string | null
  aColor: string
  bColor: string
  lowerWins?: boolean
}) {
  const numA = isNum(aVal) ? aVal : null
  const numB = isNum(bVal) ? bVal : null
  const aWins = numA !== null && numB !== null && numA !== numB && (lowerWins ? numA < numB : numA > numB)
  const bWins = numA !== null && numB !== null && numA !== numB && !aWins

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-border/60 py-2.5 last:border-0">
      <div className="text-right">
        <span
          className={`text-sm font-bold ${aWins ? "" : "text-foreground"}`}
          style={aWins ? { color: aColor } : {}}
        >
          {aVal === null ? "—" : isNum(aVal) ? aVal.toLocaleString() : String(aVal)}
        </span>
        {aWins && <span className="ml-1 text-[9px] font-bold" style={{ color: aColor }}>▲</span>}
      </div>
      <span className="w-32 text-center text-xs text-muted-foreground">{label}</span>
      <div className="text-left">
        <span
          className={`text-sm font-bold ${bWins ? "" : "text-foreground"}`}
          style={bWins ? { color: bColor } : {}}
        >
          {bVal === null ? "—" : isNum(bVal) ? bVal.toLocaleString() : String(bVal)}
        </span>
        {bWins && <span className="ml-1 text-[9px] font-bold" style={{ color: bColor }}>▲</span>}
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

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

  // ── Derived ────────────────────────────────────────────────────────────────

  const view = useMemo(() => {
    if (!data) return null
    const { me: A, peer: B } = data

    // Shared platforms
    const sharedPlatforms = A.platforms.filter(p => B.platforms.some(q => q.id === p.id))
    const onlyA = A.platforms.filter(p => !B.platforms.some(q => q.id === p.id))
    const onlyB = B.platforms.filter(p => !A.platforms.some(q => q.id === p.id))

    const platformComparisons = sharedPlatforms.map(ap => {
      const bp = B.platforms.find(p => p.id === ap.id)!
      const keys = Object.keys(ap.stats).filter(
        k => !IGNORED.has(k) && isNum(ap.stats[k]) && isNum(bp.stats[k])
      ).slice(0, 8)
      return { id: ap.id, name: ap.name, aUser: ap.username, bUser: bp.username, keys, ap, bp }
    })

    // Assessment section keys
    const sectionKeys = Array.from(
      new Set([...Object.keys(A.assessments.sections), ...Object.keys(B.assessments.sections)])
    ).sort()

    // Skills
    const sbLower = B.skills.map(s => s.toLowerCase())
    const saLower = A.skills.map(s => s.toLowerCase())
    const sharedSkills = A.skills.filter(s => sbLower.includes(s.toLowerCase()))
    const onlyASkills  = A.skills.filter(s => !sbLower.includes(s.toLowerCase()))
    const onlyBSkills  = B.skills.filter(s => !saLower.includes(s.toLowerCase()))

    return { A, B, sharedPlatforms, onlyA, onlyB, platformComparisons, sectionKeys, sharedSkills, onlyASkills, onlyBSkills }
  }, [data])

  // ── Loading / Error ────────────────────────────────────────────────────────

  if (loading) return (
    <div className="flex min-h-[60vh] items-center justify-center gap-3 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span>Loading comparison…</span>
    </div>
  )

  if (error) return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <p className="text-lg font-semibold text-foreground">{error}</p>
      <Link href="/student/leaderboard" className="text-sm text-primary underline underline-offset-4">
        ← Back to leaderboard
      </Link>
    </div>
  )

  if (!view) return null

  const { A, B, onlyA, onlyB, platformComparisons, sectionKeys, sharedSkills, onlyASkills, onlyBSkills } = view

  const A_COLOR = "#6366f1" // indigo — you
  const B_COLOR = "#f59e0b" // amber — peer

  const aFirst = A.name.split(" ")[0]
  const bFirst = B.name.split(" ")[0]

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-20">

      {/* Back */}
      <Link
        href="/student/leaderboard"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to leaderboard
      </Link>

      {/* ── Hero: two profiles side by side ── */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* You */}
        <div className="flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-center"
          style={{ borderColor: A_COLOR + "60", background: A_COLOR + "08" }}>
          <Avatar name={A.name} color={A_COLOR} />
          <p className="font-black text-foreground">{A.name}</p>
          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
            style={{ background: A_COLOR }}>YOU</span>
          <p className="text-xs text-muted-foreground">{A.college || "—"}</p>
          <p className="text-xs text-muted-foreground">{[A.branch, A.graduationYear].filter(Boolean).join(" · ") || "—"}</p>
        </div>

        {/* VS badge */}
        <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-border bg-background text-sm font-black text-muted-foreground">
          VS
        </div>

        {/* Peer */}
        <div className="flex flex-col items-center gap-2 rounded-2xl border-2 p-4 text-center"
          style={{ borderColor: B_COLOR + "60", background: B_COLOR + "08" }}>
          <Avatar name={B.name} color={B_COLOR} />
          <p className="font-black text-foreground">{B.name}</p>
          <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
            style={{ background: B_COLOR }}>PEER</span>
          <p className="text-xs text-muted-foreground">{B.college || "—"}</p>
          <p className="text-xs text-muted-foreground">{[B.branch, B.graduationYear].filter(Boolean).join(" · ") || "—"}</p>
        </div>
      </div>

      {/* ── CodeHiring Assessments ── */}
      <Section icon={Trophy} title="CodeHiring Assessments">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Tests taken" aVal={A.assessments.attempts} bVal={B.assessments.attempts}
            aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
          <StatCard label="Average score %" aVal={A.assessments.avgScore} bVal={B.assessments.avgScore}
            aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
          <StatCard label="Best score %" aVal={A.assessments.bestScore} bVal={B.assessments.bestScore}
            aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
        </div>
        {sectionKeys.length > 0 && (
          <div className="mt-3 rounded-2xl border border-border bg-card">
            <p className="border-b border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Section averages
            </p>
            <div className="px-4">
              {sectionKeys.map(k => (
                <MetricRow
                  key={k}
                  label={k.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())}
                  aVal={A.assessments.sections[k] ?? null}
                  bVal={B.assessments.sections[k] ?? null}
                  aColor={A_COLOR} bColor={B_COLOR}
                />
              ))}
            </div>
          </div>
        )}
      </Section>

      {/* ── Coding Platforms ── */}
      <Section icon={Code2} title="Coding Platforms">
        {platformComparisons.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No platforms connected by both students yet.
          </div>
        ) : (
          <div className="space-y-3">
            {platformComparisons.map(({ id, name, aUser, bUser, keys, ap, bp }) => (
              <div key={id} className="rounded-2xl border border-border bg-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5">
                  <span className="text-sm font-bold text-foreground">{name}</span>
                  <span className="text-xs text-muted-foreground">{aUser} vs {bUser}</span>
                </div>
                <div className="px-4">
                  {keys.map(k => (
                    <MetricRow
                      key={k}
                      label={k.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())}
                      aVal={ap.stats[k] as number}
                      bVal={bp.stats[k] as number}
                      aColor={A_COLOR} bColor={B_COLOR}
                      lowerWins={/rank|time|penalt/i.test(k)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {(onlyA.length > 0 || onlyB.length > 0) && (
          <p className="mt-2 text-xs text-muted-foreground">
            Not compared:{" "}
            {onlyA.length > 0 && `${aFirst} only has ${onlyA.map(p => p.name).join(", ")}. `}
            {onlyB.length > 0 && `${bFirst} only has ${onlyB.map(p => p.name).join(", ")}.`}
          </p>
        )}
      </Section>

      {/* ── LeetCode Practice ── */}
      {A.platforms.some(p => p.id === "leetcode") && B.platforms.some(p => p.id === "leetcode") && (
        <Section icon={BookOpen} title="LeetCode Practice">
          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard label="Easy solved" aVal={A.summary.leetcode.easy} bVal={B.summary.leetcode.easy}
              aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
            <StatCard label="Medium solved" aVal={A.summary.leetcode.medium} bVal={B.summary.leetcode.medium}
              aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
            <StatCard label="Hard solved" aVal={A.summary.leetcode.hard} bVal={B.summary.leetcode.hard}
              aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
            <StatCard label="Streak (days)" aVal={A.summary.leetcode.streak || null} bVal={B.summary.leetcode.streak || null}
              aName={aFirst} bName={bFirst} aColor={A_COLOR} bColor={B_COLOR} />
          </div>
        </Section>
      )}

      {/* ── Skills ── */}
      <Section icon={Star} title="Technical Skills">
        <div className="grid gap-3 sm:grid-cols-3">
          {/* Shared */}
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Both have · {sharedSkills.length}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sharedSkills.length
                ? sharedSkills.map(s => (
                  <span key={s} className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">{s}</span>
                ))
                : <span className="text-xs text-muted-foreground">None</span>
              }
            </div>
          </div>
          {/* Only You */}
          <div className="rounded-2xl border p-4" style={{ borderColor: A_COLOR + "40", background: A_COLOR + "06" }}>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider" style={{ color: A_COLOR }}>
              Only {aFirst} · {onlyASkills.length}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {onlyASkills.length
                ? onlyASkills.map(s => (
                  <span key={s} className="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                    style={{ background: A_COLOR }}>{s}</span>
                ))
                : <span className="text-xs text-muted-foreground">None</span>
              }
            </div>
          </div>
          {/* Only Peer */}
          <div className="rounded-2xl border p-4" style={{ borderColor: B_COLOR + "40", background: B_COLOR + "06" }}>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider" style={{ color: B_COLOR }}>
              Only {bFirst} · {onlyBSkills.length}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {onlyBSkills.length
                ? onlyBSkills.map(s => (
                  <span key={s} className="rounded-full px-2.5 py-0.5 text-xs font-medium text-white"
                    style={{ background: B_COLOR }}>{s}</span>
                ))
                : <span className="text-xs text-muted-foreground">None</span>
              }
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Skills listed in profiles — not verified proficiency.
        </p>
      </Section>

      {/* ── Search another student ── */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 text-sm font-bold text-foreground">Compare with another student</p>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by name, college, branch or year…"
            className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"
          />
          {searching && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
        </div>
        {query.trim().length >= 2 && (
          <div className="mt-2 overflow-hidden rounded-xl border border-border">
            {searching ? (
              <p className="p-3 text-sm text-muted-foreground">Searching…</p>
            ) : results.length ? (
              <ul className="divide-y divide-border">
                {results.map(r => (
                  <li key={r.id}>
                    <Link
                      href={`/student/compare/${r.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{r.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[r.college, r.branch, r.graduationYear].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-primary">Compare →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-3 text-sm text-muted-foreground">No students found.</p>
            )}
          </div>
        )}
      </div>

    </div>
  )
}
