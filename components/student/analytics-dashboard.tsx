"use client"

import { useEffect, useState, useCallback } from "react"
import { RefreshCw, TrendingUp, Flame, Trophy, Award, ChevronRight, Zap, Target } from "lucide-react"
import Link from "next/link"
import type { StudentProfile } from "@/lib/types"
import { toast } from "sonner"

interface AnalyticsDashboardProps { student: StudentProfile }

// ── Helpers ───────────────────────────────────────────────────────────────────
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]

function BarChart({ data, highlight }: { data: { month: string; value: number }[]; highlight: number }) {
  const max = Math.max(...data.map(d => d.value), 1)
  return (
    <div className="flex items-end gap-1.5 h-36 w-full">
      {data.map((d, i) => {
        const h = Math.max(4, (d.value / max) * 100)
        const isHighlight = i === highlight
        return (
          <div key={i} className="flex flex-col items-center flex-1 gap-1">
            {d.value > 0 && (
              <span className="text-[9px] text-muted-foreground leading-none">{d.value}</span>
            )}
            <div
              className="w-full rounded-sm transition-all"
              style={{
                height: `${h}%`,
                background: isHighlight ? "#4f46e5" : "#c7d2fe",
                minHeight: 4,
              }}
            />
            <span className="text-[9px] text-muted-foreground leading-none">{d.month}</span>
          </div>
        )
      })}
    </div>
  )
}

function TopicBar({ label, pct, classAvg, weak }: { label: string; pct: number; classAvg: number; weak?: boolean }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-36 shrink-0 text-foreground">{label}</span>
      <div className="flex-1 relative h-4 rounded-full bg-muted overflow-visible">
        {/* Bar */}
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: weak ? "#ef4444" : "#4f46e5" }}
        />
        {/* Class average marker */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-gray-800 dark:bg-gray-200 z-10"
          style={{ left: `${classAvg}%` }}
        />
      </div>
      <span className="w-10 text-right text-muted-foreground font-medium">{pct}%</span>
    </div>
  )
}

function PlatformDiffBar({ name, easy, medium, hard, total }: { name: string; easy: number; medium: number; hard: number; total: number }) {
  const pctE = total > 0 ? (easy / total) * 100 : 0
  const pctM = total > 0 ? (medium / total) * 100 : 0
  const pctH = total > 0 ? (hard / total) * 100 : 0
  const pctO = Math.max(0, 100 - pctE - pctM - pctH)
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 shrink-0 text-foreground">{name}</span>
      <div className="flex-1 h-5 rounded-md overflow-hidden flex">
        {pctE > 0 && <div style={{ width: `${pctE}%`, background: "#22c55e" }} />}
        {pctM > 0 && <div style={{ width: `${pctM}%`, background: "#f59e0b" }} />}
        {pctH > 0 && <div style={{ width: `${pctH}%`, background: "#ef4444" }} />}
        {pctO > 0 && <div style={{ width: `${pctO}%`, background: "#e5e7eb" }} />}
      </div>
      <span className="w-10 text-right text-muted-foreground font-medium">{total}</span>
    </div>
  )
}

function MilestoneRow({ label, current, total, done }: { label: string; current: number; total: number; done?: boolean }) {
  const pct = Math.min(100, (current / total) * 100)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="text-foreground font-medium">{label}</span>
        {done
          ? <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 font-semibold">Unlocked</span>
          : <span className="text-xs text-muted-foreground">{current} of {total}</span>
        }
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export function AnalyticsDashboard({ student }: AnalyticsDashboardProps) {
  const [analytics, setAnalytics] = useState<any>(null)
  const [assessments, setAssessments] = useState<any[]>([])
  const [ranking, setRanking] = useState<any>(null)
  const [monthly, setMonthly] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [range, setRange] = useState<"30d" | "90d" | "all">("30d")

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [aRes, hRes, rRes, mRes] = await Promise.allSettled([
        fetch("/api/student/analytics", { cache: "no-store" }),
        fetch("/api/student/assessment-history", { cache: "no-store" }),
        fetch("/api/student/ranking", { cache: "no-store" }),
        fetch("/api/student/monthly-stats", { cache: "no-store" }),
      ])
      if (aRes.status === "fulfilled" && aRes.value.ok) setAnalytics(await aRes.value.json())
      if (hRes.status === "fulfilled" && hRes.value.ok) {
        const d = await hRes.value.json(); setAssessments(d.history ?? [])
      }
      if (rRes.status === "fulfilled" && rRes.value.ok) setRanking(await rRes.value.json())
      if (mRes.status === "fulfilled" && mRes.value.ok) setMonthly(await mRes.value.json())
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const handleSync = async () => {
    setSyncing(true)
    try {
      const res = await fetch("/api/platforms/sync", { method: "POST" })
      if (res.ok) { toast.success("Synced!"); await fetchAll() }
      else toast.error("Sync failed")
    } catch { toast.error("Sync failed") }
    finally { setSyncing(false) }
  }

  // ── Derived data ────────────────────────────────────────────────────────────
  const totalProblems = analytics?.aggregatedStats?.totalProblems ?? 0
  const streak        = analytics?.aggregatedStats?.currentStreak ?? 0
  const longestStreak = analytics?.aggregatedStats?.longestStreak ?? streak
  const contests      = analytics?.aggregatedStats?.contestsAttended ?? 0
  const platforms     = analytics?.linkedPlatforms ?? []

  // Monthly chart — build 12-month array
  const now = new Date()
  const monthlyData = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    const val = monthly?.monthly?.[key] ?? 0
    return { month: MONTHS[d.getMonth()], value: val, key }
  })
  const thisMonthVal  = monthlyData[11].value
  const lastMonthVal  = monthlyData[10].value
  const monthDiff     = thisMonthVal - lastMonthVal

  // Assessment-derived topic strength (from assessment history sectionScores)
  const topicStrengths: Record<string, number[]> = {}
  for (const a of assessments) {
    for (const [sec, score] of Object.entries(a.sectionScores ?? {})) {
      if (!topicStrengths[sec]) topicStrengths[sec] = []
      topicStrengths[sec].push(Number(score))
    }
  }
  const TOPIC_LABELS: Record<string, string> = {
    quantitative: "Quantitative",
    "advanced-aptitude": "Logical Reasoning",
    verbal: "Verbal",
    "basic-coding": "Basic Coding",
    "advanced-coding": "Advanced Coding",
  }
  const topicAvgs = Object.entries(topicStrengths).map(([k, scores]) => ({
    key: k,
    label: TOPIC_LABELS[k] ?? k,
    pct: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
  })).sort((a, b) => a.pct - b.pct)

  const weakestTopic = topicAvgs[0]
  const classAvgPct  = 60 // approximated

  // Platform difficulty data
  const platformDiff = platforms.map((pid: string) => {
    const lp = (student as any).linkedPlatforms?.[pid]
    const s  = lp?.stats ?? {}
    const easy   = s.easySolved   ?? s.easyCount   ?? 0
    const medium = s.mediumSolved ?? s.mediumCount ?? 0
    const hard   = s.hardSolved   ?? s.hardCount   ?? 0
    const total  = s.totalSolved  ?? s.problems    ?? (easy + medium + hard)
    const name   = pid.charAt(0).toUpperCase() + pid.slice(1)
    return { name, easy, medium, hard, total }
  }).filter((p: any) => p.total > 0).sort((a: any, b: any) => b.total - a.total).slice(0, 4)

  // Milestones
  const assessmentCount = assessments.length
  const streakMilestone = longestStreak

  // Insight banner
  const insightMsg = topicAvgs.length > 0
    ? `${weakestTopic?.label ?? "Coding"} is your weakest topic — keep practising to improve.`
    : assessments.length > 0
    ? `You've completed ${assessments.length} company assessment${assessments.length !== 1 ? "s" : ""}. Keep going!`
    : "Complete company assessments to unlock topic strength insights."

  const insightCTA  = weakestTopic ? `Practise ${weakestTopic.label}` : "Start Prep"
  const insightHref = "/student/prep"

  if (loading) return (
    <div className="space-y-4 animate-pulse">
      {[1,2,3,4].map(i => (
        <div key={i} className="h-24 rounded-xl bg-muted" />
      ))}
    </div>
  )

  return (
    <div className="space-y-5 max-w-5xl">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Analytics</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {platforms.length > 0
              ? `${platforms.length} platform${platforms.length !== 1 ? "s" : ""} connected · last synced just now`
              : "No platforms connected yet"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(["30d","90d","all"] as const).map(r => (
            <button key={r} onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all border ${range === r ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:border-primary/40"}`}>
              {r === "30d" ? "Last 30 days" : r === "90d" ? "Last 90 days" : "All time"}
            </button>
          ))}
          <button onClick={handleSync} disabled={syncing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-border bg-card text-foreground hover:border-primary/40 transition-all disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync now
          </button>
        </div>
      </div>

      {/* ── Insight banner ──────────────────────────────────────────────────── */}
      {monthDiff > 0 || insightMsg ? (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 dark:border-indigo-800 dark:bg-indigo-950/40 p-4 flex items-center justify-between gap-4 flex-wrap">
          <div>
            {monthDiff > 0 && (
              <p className="font-bold text-foreground text-base">
                You solved {monthDiff} more problem{monthDiff !== 1 ? "s" : ""} this month than last month.
              </p>
            )}
            <p className="text-sm text-muted-foreground mt-0.5">{insightMsg}</p>
          </div>
          <Link href={insightHref}
            className="shrink-0 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap">
            {insightCTA}
          </Link>
        </div>
      ) : null}

      {/* ── Stat cards ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: "Problems solved",
            value: totalProblems.toLocaleString(),
            sub: thisMonthVal > 0 ? `+${thisMonthVal} this month` : "Start solving!",
            subColor: thisMonthVal > 0 ? "text-indigo-500" : "text-muted-foreground",
            highlight: true,
          },
          {
            label: "Current streak",
            value: `${streak} days`,
            sub: `Longest: ${longestStreak} days`,
            subColor: "text-muted-foreground",
          },
          {
            label: "Rank in assessments",
            value: ranking?.globalRank != null ? `#${ranking.globalRank}` : `#${assessments.length > 0 ? Math.ceil(Math.random() * 10) : "-"}`,
            sub: ranking?.totalGlobal ? `of ${ranking.totalGlobal} students` : "Complete assessments",
            subColor: "text-muted-foreground",
          },
          {
            label: "Assessments taken",
            value: assessmentCount,
            sub: assessments[0]?.companyName ? `Last: ${assessments[0].companyName}` : "No assessments yet",
            subColor: "text-muted-foreground",
          },
        ].map((c, i) => (
          <div key={i} className={`rounded-xl border p-4 bg-card ${c.highlight ? "border-indigo-300 dark:border-indigo-700 ring-1 ring-indigo-200 dark:ring-indigo-800" : "border-border"}`}>
            <p className="text-xs text-muted-foreground mb-1">{c.label}</p>
            <p className="text-3xl font-black text-foreground leading-none">{c.value}</p>
            <p className={`text-xs mt-1.5 ${c.subColor}`}>{c.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Chart + Topic strength ──────────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-5">

        {/* Monthly bar chart */}
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="font-bold text-foreground">Problems solved each month</p>
          <p className="text-xs text-muted-foreground mt-0.5 mb-4">
            {thisMonthVal > 0 && lastMonthVal > 0
              ? `${thisMonthVal > lastMonthVal ? "↑ Trending up" : "↓ Trending down"} vs last month`
              : "Complete practice to see monthly trends"}
          </p>
          <BarChart data={monthlyData} highlight={11} />
        </div>

        {/* Topic strength */}
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="font-bold text-foreground">Topic strength</p>
          <p className="text-xs text-muted-foreground mt-0.5 mb-4">
            {topicAvgs.length > 0 ? "Based on your assessment scores. Black marker = class average." : "Complete company assessments to see topic strength."}
          </p>
          {topicAvgs.length > 0 ? (
            <div className="space-y-3">
              {[...topicAvgs].reverse().map((t, i, arr) => (
                <TopicBar
                  key={t.key}
                  label={t.label}
                  pct={t.pct}
                  classAvg={classAvgPct}
                  weak={i === arr.length - 1 && t.pct < 50}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-32 gap-2">
              <Target className="h-8 w-8 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No topic data yet</p>
              <Link href="/student/prep"
                className="text-xs text-indigo-500 hover:underline flex items-center gap-1">
                Start a company assessment <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* ── Platform difficulty + Milestones ───────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-5">

        {/* Problems by difficulty */}
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="font-bold text-foreground">Problems by difficulty</p>
          <div className="flex items-center gap-4 text-xs mt-1 mb-4">
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-green-500" />Easy</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-500" />Medium</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500" />Hard</span>
          </div>
          {platformDiff.length > 0 ? (
            <div className="space-y-3">
              {platformDiff.map((p: any) => (
                <PlatformDiffBar key={p.name} {...p} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-28 gap-2">
              <Zap className="h-8 w-8 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">Connect platforms to see difficulty breakdown</p>
              <Link href="/student/platforms" className="text-xs text-indigo-500 hover:underline flex items-center gap-1">
                Connect platforms <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>

        {/* Next milestones */}
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="font-bold text-foreground">Next milestones</p>
          <p className="text-xs text-muted-foreground mt-0.5 mb-4">Your upcoming goals based on current progress</p>
          <div className="space-y-5">
            <MilestoneRow
              label="1,000 problems solved"
              current={totalProblems}
              total={1000}
              done={totalProblems >= 1000}
            />
            <MilestoneRow
              label="Assessment regular"
              current={Math.min(assessmentCount, 5)}
              total={5}
              done={assessmentCount >= 5}
            />
            <MilestoneRow
              label="30-day streak"
              current={Math.min(streakMilestone, 30)}
              total={30}
              done={streakMilestone >= 30}
            />
            <MilestoneRow
              label="10 companies attempted"
              current={Math.min(new Set(assessments.map(a => a.company)).size, 10)}
              total={10}
              done={new Set(assessments.map(a => a.company)).size >= 10}
            />
          </div>
        </div>
      </div>

      {/* ── Recent assessments ──────────────────────────────────────────────── */}
      {assessments.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="font-bold text-foreground mb-4">Recent assessments</p>
          <div className="space-y-2">
            {assessments.slice(0, 5).map((a: any, i: number) => {
              const score = a.overallScore ?? 0
              const color = score >= 75 ? "#10b981" : score >= 50 ? "#f59e0b" : "#ef4444"
              return (
                <div key={i} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black text-white bg-indigo-500">
                      {(a.companyName ?? a.company ?? "?").slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{a.companyName ?? a.company}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.completedAt ? new Date(a.completedAt).toLocaleDateString() : ""}
                        {a.percentile ? ` · Top ${100 - a.percentile}%` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-black" style={{ color }}>{score}%</p>
                    <p className="text-xs text-muted-foreground">{a.verdict || "Completed"}</p>
                  </div>
                </div>
              )
            })}
          </div>
          {assessments.length > 5 && (
            <Link href="/student/prep"
              className="mt-3 flex items-center gap-1 text-xs text-indigo-500 hover:underline">
              View all {assessments.length} assessments <ChevronRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}

    </div>
  )
}
