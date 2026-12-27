"use client"

import { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  AlertCircle,
  GitCompareArrows,
  Lightbulb,
  FolderGit2,
  Trophy,
} from "lucide-react"
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import { Button } from "@/frontend/components/ui/button"
import {
  STUDENT_DATA_STATE_LABELS,
  type StudentDataState,
} from "@/shared/student-metrics"

type DateRangeKey = "7d" | "30d" | "3m" | "6m" | "1y"

interface PlatformCompareData {
  state: StudentDataState
  problemsSolved: number | null
  currentRating: number | null
  peakRating: number | null
  contestsAttended: number | null
  publicRepos: number | null
  contributions: number | null
  starsOrRank: string | null
  codingScore: number | null
  badgesCount: number | null
  lastSync: string | null
  contestHistory: Array<{ label: string; name: string; rating: number; change: number; rank: number }>
}

interface CompareProfile {
  id: string
  name: string
  membership: {
    verified: boolean
    collegeId: string | null
    collegeName: string
    department: string
    degree: string
    graduationYear: number | null
  }
  skills: string[]
  lifetime: {
    totalReportedProblems: number | null
    estimatedOverlapLow: number | null
    estimatedOverlapHigh: number | null
    trackCompletions: number | null
    solvedState: StudentDataState
    methodologyNote: string
    githubContributions: number | null
    githubState: StudentDataState
    difficulty: { easy: number; medium: number; hard: number } | null
  }
  windowStats: {
    hasDatedActivity: boolean
    currentActivity: number | null
    previousActivity: number | null
    growthPct: number | null
    activeDays: number | null
    currentStreak: number | null
    longestStreak: number | null
    heatmap: Array<{ date: string; count: number }>
  }
  platforms: Record<string, PlatformCompareData>
  topics: Array<{
    topic: string
    attempted: number | null
    solved: number | null
    successRatePct: number | null
    classification: "strong" | "needs_improvement" | "on_track" | "insufficient_data"
  }>
}

interface ComparePayload {
  range: DateRangeKey
  rangeDays: number
  minTopicSampleSize: number
  me: CompareProfile
  peer: CompareProfile
  skillsComparison: {
    sharedSkills: string[]
    onlyMySkills: string[]
    onlyPeerSkills: string[]
  }
  recommendations: string[]
}

const RANGES: Array<{ key: DateRangeKey; label: string }> = [
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "3m", label: "3M" },
  { key: "6m", label: "6M" },
  { key: "1y", label: "1Y" },
]

const PLATFORM_META: Array<{ id: string; name: string }> = [
  { id: "leetcode", name: "LeetCode" },
  { id: "codechef", name: "CodeChef" },
  { id: "codeforces", name: "Codeforces" },
  { id: "geeksforgeeks", name: "GeeksforGeeks" },
  { id: "hackerrank", name: "HackerRank" },
  { id: "hackerearth", name: "HackerEarth" },
  { id: "atcoder", name: "AtCoder" },
  { id: "github", name: "GitHub" },
]

const RATED_IDS = ["codeforces", "codechef", "leetcode", "atcoder"]

const TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--foreground)",
}

function StateChip({ state }: { state: StudentDataState }) {
  if (state === "value") return null
  return (
    <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground whitespace-nowrap">
      {STUDENT_DATA_STATE_LABELS[state]}
    </span>
  )
}

function Val({ value, state, suffix = "" }: { value: number | string | null; state?: StudentDataState; suffix?: string }) {
  if (state && state !== "value") return <StateChip state={state} />
  if (value === null || value === undefined || value === "") {
    return <StateChip state="unavailable" />
  }
  return (
    <span className="tabular-nums font-semibold text-foreground">
      {typeof value === "number" ? value.toLocaleString("en-US") : value}
      {suffix}
    </span>
  )
}

function MiniHeatmap({ cells, hasData }: { cells: Array<{ date: string; count: number }>; hasData: boolean }) {
  if (!hasData) return <StateChip state="unavailable" />
  const recent = cells.slice(-84) // last 12 weeks compact view
  const cls = (n: number) =>
    n === 0
      ? "bg-zinc-200 dark:bg-zinc-800"
      : n <= 2
        ? "bg-emerald-300 dark:bg-emerald-900"
        : n <= 5
          ? "bg-emerald-500"
          : "bg-emerald-700 dark:bg-emerald-300"
  return (
    <div className="grid gap-[2px]" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}>
      {recent.map((c) => (
        <span
          key={c.date}
          title={`${c.date}: ${c.count} activity`}
          className={`aspect-square w-full rounded-[2px] ${cls(c.count)}`}
        />
      ))}
    </div>
  )
}

export function ComparisonClient({ studentId }: { studentId: string }) {
  const [range, setRange] = useState<DateRangeKey>("30d")
  const [selectedContestPlatform, setSelectedContestPlatform] = useState("codeforces")
  const [data, setData] = useState<ComparePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadComparison = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/student/compare?studentId=${encodeURIComponent(studentId)}&range=${range}`,
        { cache: "no-store" },
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Unable to load comparison.")
      setData(json)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load comparison.")
    } finally {
      setLoading(false)
    }
  }, [studentId, range])

  useEffect(() => {
    void loadComparison()
  }, [loadComparison])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
        <p className="text-xs">Loading verified comparison...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-3">
        <AlertCircle className="h-8 w-8 mx-auto text-rose-500" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground">{error || "Comparison unavailable"}</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/student/compare">
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" /> Back to Want to Compare
          </Link>
        </Button>
      </div>
    )
  }

  const { me, peer, skillsComparison, recommendations } = data

  const difficultyChart = [
    { name: "Easy", You: me.lifetime.difficulty?.easy ?? 0, Peer: peer.lifetime.difficulty?.easy ?? 0 },
    { name: "Medium", You: me.lifetime.difficulty?.medium ?? 0, Peer: peer.lifetime.difficulty?.medium ?? 0 },
    { name: "Hard", You: me.lifetime.difficulty?.hard ?? 0, Peer: peer.lifetime.difficulty?.hard ?? 0 },
  ]
  const hasDifficultyData = Boolean(me.lifetime.difficulty || peer.lifetime.difficulty)

  const activeContestId = RATED_IDS.includes(selectedContestPlatform) ? selectedContestPlatform : "codeforces"
  const myHistory = me.platforms[activeContestId]?.contestHistory ?? []
  const peerHistory = peer.platforms[activeContestId]?.contestHistory ?? []
  const maxLen = Math.max(myHistory.length, peerHistory.length)
  const mergedContestSeries = Array.from({ length: maxLen }, (_, idx) => ({
    label: `#${idx + 1}`,
    You: myHistory[idx]?.rating ?? null,
    Peer: peerHistory[idx]?.rating ?? null,
  }))

  return (
    <div className="max-w-screen-xl mx-auto px-4 py-6 pb-12 space-y-6">
      {/* Header + consistent date range selector */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <Link
            href="/student/compare"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Want to Compare
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            Side-by-Side Comparison
          </h1>
          <p className="text-xs text-muted-foreground">
            Neutral evidence comparison using identical date windows. No arbitrary winner/loser labels or employability rankings.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-border bg-card p-1 gap-1 self-start" role="group" aria-label="Select date range">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                range === r.key
                  ? "bg-primary text-[#ffffff]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </header>

      {/* 1. Student Identity & Verified College Membership */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { key: "me", label: me.name, sublabel: "You", profile: me, accent: "border-t-[4px] border-t-violet-500" },
          { key: "peer", label: peer.name, sublabel: "Comparing with", profile: peer, accent: "border-t-[4px] border-t-emerald-500" },
        ].map(({ key, sublabel, profile, accent }) => (
          <div key={key} className={`rounded-2xl border border-border ${accent} bg-card p-5 space-y-2`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{sublabel}</span>
              {profile.membership.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified College
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Unverified Membership
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-foreground">{profile.name}</h2>
            <p className="text-xs text-muted-foreground">
              {[
                profile.membership.collegeName || "College not listed",
                profile.membership.department,
                profile.membership.degree,
                profile.membership.graduationYear ? `Class of ${profile.membership.graduationYear}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        ))}
      </section>

      {/* 2 & 10. Coding Performance Overview (Lifetime vs Date-Filtered) & Recent Growth */}
      <section className="rounded-2xl border border-border bg-card overflow-x-auto">
        <div className="px-5 py-4 border-b border-border/70">
          <h2 className="text-base font-semibold text-foreground">Coding Performance Overview &amp; Recent Growth</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Lifetime statistics are clearly separated from the selected {range.toUpperCase()} date window.
          </p>
        </div>
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="bg-muted/30 text-left border-b border-border">
              <th className="px-5 py-3 font-semibold text-muted-foreground">Metric</th>
              <th className="px-5 py-3 font-semibold text-foreground">{me.name} (You)</th>
              <th className="px-5 py-3 font-semibold text-foreground">{peer.name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            <tr>
              <td className="px-5 py-3 text-muted-foreground">Lifetime DSA/CP Problems (reported sum)</td>
              <td className="px-5 py-3"><Val value={me.lifetime.totalReportedProblems} state={me.lifetime.solvedState} /></td>
              <td className="px-5 py-3"><Val value={peer.lifetime.totalReportedProblems} state={peer.lifetime.solvedState} /></td>
            </tr>
            <tr>
              <td className="px-5 py-3 text-muted-foreground">Lifetime Track Completions (separate)</td>
              <td className="px-5 py-3"><Val value={me.lifetime.trackCompletions} /></td>
              <td className="px-5 py-3"><Val value={peer.lifetime.trackCompletions} /></td>
            </tr>
            <tr>
              <td className="px-5 py-3 text-muted-foreground">Active Days ({range.toUpperCase()})</td>
              <td className="px-5 py-3"><Val value={me.windowStats.activeDays} suffix=" days" /></td>
              <td className="px-5 py-3"><Val value={peer.windowStats.activeDays} suffix=" days" /></td>
            </tr>
            <tr>
              <td className="px-5 py-3 text-muted-foreground">Current Streak / Longest ({range.toUpperCase()})</td>
              <td className="px-5 py-3">
                {me.windowStats.currentStreak !== null ? `${me.windowStats.currentStreak}d / ${me.windowStats.longestStreak ?? 0}d` : <StateChip state="unavailable" />}
              </td>
              <td className="px-5 py-3">
                {peer.windowStats.currentStreak !== null ? `${peer.windowStats.currentStreak}d / ${peer.windowStats.longestStreak ?? 0}d` : <StateChip state="unavailable" />}
              </td>
            </tr>
            <tr>
              <td className="px-5 py-3 text-muted-foreground">Period Growth vs Prior {range.toUpperCase()}</td>
              <td className="px-5 py-3">
                {me.windowStats.growthPct !== null ? `${me.windowStats.growthPct > 0 ? "+" : ""}${me.windowStats.growthPct}%` : <StateChip state="insufficient_data" />}
              </td>
              <td className="px-5 py-3">
                {peer.windowStats.growthPct !== null ? `${peer.windowStats.growthPct > 0 ? "+" : ""}${peer.windowStats.growthPct}%` : <StateChip state="insufficient_data" />}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 3 & 8. Platform-Specific Metrics & GitHub Public Repositories */}
      <section className="rounded-2xl border border-border bg-card overflow-x-auto">
        <div className="px-5 py-4 border-b border-border/70">
          <h2 className="text-base font-semibold text-foreground">Platform-Specific Metrics (Same-Scale Only)</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Ratings are compared strictly within the same platform. Missing or disconnected accounts are never displayed as zero.
          </p>
        </div>
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="bg-muted/30 text-left border-b border-border">
              <th className="px-5 py-3 font-semibold text-muted-foreground">Platform</th>
              <th className="px-5 py-3 font-semibold text-foreground">{me.name} (You)</th>
              <th className="px-5 py-3 font-semibold text-foreground">{peer.name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {PLATFORM_META.map(({ id, name }) => {
              const mp = me.platforms[id]
              const pp = peer.platforms[id]
              const renderCell = (p: PlatformCompareData) => {
                if (p.state !== "value") return <StateChip state={p.state} />
                if (id === "github") {
                  return (
                    <span className="inline-flex flex-wrap items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1"><FolderGit2 className="h-3.5 w-3.5 text-muted-foreground" /> {p.publicRepos ?? "N/A"} public repos</span>
                      <span>{p.contributions !== null ? `${p.contributions.toLocaleString("en-US")} contribs (1y)` : "Contribs N/A"}</span>
                    </span>
                  )
                }
                const parts: string[] = []
                if (p.problemsSolved !== null) parts.push(`${p.problemsSolved} solved`)
                if (p.currentRating !== null) parts.push(`${p.currentRating} rating`)
                if (p.contestsAttended !== null) parts.push(`${p.contestsAttended} contests`)
                if (p.codingScore !== null && id !== "leetcode" && id !== "codechef" && id !== "codeforces") {
                  parts.push(`${p.codingScore} score`)
                }
                if (p.badgesCount !== null && id === "hackerrank") parts.push(`${p.badgesCount} badges`)
                return parts.length > 0 ? <span className="text-xs font-medium text-foreground">{parts.join(" · ")}</span> : <StateChip state="unavailable" />
              }
              return (
                <tr key={id}>
                  <td className="px-5 py-3 font-medium text-foreground">{name}</td>
                  <td className="px-5 py-3">{renderCell(mp)}</td>
                  <td className="px-5 py-3">{renderCell(pp)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      {/* 4 & 5. Difficulty Distribution + Consistency Heatmaps */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-foreground">LeetCode Difficulty Distribution</h2>
          {!hasDifficultyData ? (
            <p className="text-xs text-muted-foreground py-12 text-center">Connect LeetCode to compare Easy / Medium / Hard breakdown.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={difficultyChart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="You" name={`${me.name} (You)`} fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Peer" name={peer.name} fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Coding Consistency</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Recent daily activity within the selected {range.toUpperCase()} window (up to 12 weeks shown).
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{me.name} (You)</p>
            <MiniHeatmap cells={me.windowStats.heatmap} hasData={me.windowStats.hasDatedActivity} />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{peer.name}</p>
            <MiniHeatmap cells={peer.windowStats.heatmap} hasData={peer.windowStats.hasDatedActivity} />
          </div>
        </div>
      </section>

      {/* 6. Contest Rating History (Same-Platform LineChart) */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground inline-flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
              Contest Rating History
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">Comparing chronological rounds within the same platform scale.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RATED_IDS.map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => setSelectedContestPlatform(pid)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium capitalize ${
                  activeContestId === pid
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {pid}
              </button>
            ))}
          </div>
        </div>
        {mergedContestSeries.length === 0 ? (
          <p className="text-xs text-muted-foreground py-10 text-center">
            No synced round-by-round contest history available on {activeContestId}.
          </p>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mergedContestSeries} margin={{ top: 10, right: 20, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" strokeOpacity={0.5} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                <YAxis width={46} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line type="monotone" dataKey="You" name={`${me.name} (You)`} stroke="#8B5CF6" strokeWidth={2.5} connectNulls dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="Peer" name={peer.name} stroke="#10B981" strokeWidth={2.5} connectNulls dot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 7. Topic-Wise Proficiency (min sample threshold enforced) */}
      <section className="rounded-2xl border border-border bg-card overflow-x-auto">
        <div className="px-5 py-4 border-b border-border/70">
          <h2 className="text-base font-semibold text-foreground">Topic-wise Proficiency (Codeforces Tagged History)</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Requires at least {data.minTopicSampleSize} distinct attempted problems before classifying proficiency.
          </p>
        </div>
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="bg-muted/30 text-left border-b border-border">
              <th className="px-5 py-2.5 font-semibold text-muted-foreground">Topic</th>
              <th className="px-5 py-2.5 font-semibold text-foreground">{me.name} (You)</th>
              <th className="px-5 py-2.5 font-semibold text-foreground">{peer.name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {me.topics.map((mt, idx) => {
              const pt = peer.topics[idx]
              const fmt = (t: typeof mt) =>
                t.attempted === null
                  ? <StateChip state="insufficient_data" />
                  : t.classification === "insufficient_data"
                    ? <span className="text-xs text-muted-foreground">{t.solved}/{t.attempted} ({t.successRatePct}% · low sample)</span>
                    : <span className="text-xs font-medium text-foreground">{t.successRatePct}% ({t.solved}/{t.attempted})</span>
              return (
                <tr key={mt.topic}>
                  <td className="px-5 py-2.5 font-medium text-foreground">{mt.topic}</td>
                  <td className="px-5 py-2.5">{fmt(mt)}</td>
                  <td className="px-5 py-2.5">{fmt(pt)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      {/* 9 & 11. Shared / Complementary Skills + Evidence-Based Recommendations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-foreground">Shared &amp; Complementary Skills</h2>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-muted-foreground">Shared ({skillsComparison.sharedSkills.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {skillsComparison.sharedSkills.length > 0
                ? skillsComparison.sharedSkills.map((s) => (
                    <span key={s} className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-400">{s}</span>
                  ))
                : <span className="text-muted-foreground">No overlapping listed skills.</span>}
            </div>
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-muted-foreground">Only on your profile ({skillsComparison.onlyMySkills.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {skillsComparison.onlyMySkills.length > 0
                ? skillsComparison.onlyMySkills.map((s) => (
                    <span key={s} className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-violet-700 dark:text-violet-300">{s}</span>
                  ))
                : <span className="text-muted-foreground">None</span>}
            </div>
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-semibold text-muted-foreground">Only on {peer.name}&apos;s profile ({skillsComparison.onlyPeerSkills.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {skillsComparison.onlyPeerSkills.length > 0
                ? skillsComparison.onlyPeerSkills.map((s) => (
                    <span key={s} className="rounded-md border border-border bg-muted/40 px-2 py-0.5 text-foreground">{s}</span>
                  ))
                : <span className="text-muted-foreground">None</span>}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-foreground inline-flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-amber-500" aria-hidden="true" />
            Evidence-Based Improvement Recommendations
          </h2>
          <ul className="space-y-2.5 text-xs sm:text-sm text-foreground">
            {recommendations.map((rec, i) => (
              <li key={i} className="rounded-xl border border-border bg-muted/20 p-3 leading-relaxed">
                {rec}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground pt-1">
            Generated strictly from verified database and platform metrics — never assumes missing data indicates poor performance.
          </p>
        </div>
      </section>
    </div>
  )
}
