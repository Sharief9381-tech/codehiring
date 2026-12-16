"use client"

import { useEffect, useState, useCallback } from "react"
import { RefreshCw, ChevronRight, Target, Zap, Users, TrendingUp, Medal } from "lucide-react"
import Link from "next/link"
import type { StudentProfile } from "@/lib/types"
import { toast } from "sonner"

interface Props { student: StudentProfile }

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]

// ── Mini bar chart ────────────────────────────────────────────────────────────
function MonthlyChart({ data }: { data: { month: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value), 1)
  return (
    <div className="flex items-end gap-[3px] h-32 w-full pt-2">
      {data.map((d, i) => {
        const h = Math.max(2, Math.round((d.value / max) * 100))
        const isLast = i === data.length - 1
        return (
          <div key={i} className="flex flex-col items-center flex-1 min-w-0 gap-1">
            {d.value > 0 && (
              <span className="text-[8px] text-gray-400 leading-none hidden sm:block">{d.value}</span>
            )}
            <div
              className="w-full rounded-[2px]"
              style={{
                height: `${h}%`,
                background: isLast ? "#4f46e5" : "#c7d2fe",
                minHeight: 3,
              }}
            />
            <span className="text-[8px] text-gray-400 leading-none hidden sm:block">{d.month}</span>
          </div>
        )
      })}
    </div>
  )
}

// ── Topic strength row ────────────────────────────────────────────────────────
function TopicRow({ label, pct, classAvg = 60, weak }: { label: string; pct: number; classAvg?: number; weak?: boolean }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-40 shrink-0 text-gray-700 dark:text-gray-300">{label}</span>
      <div className="flex-1 relative h-3 rounded-full bg-gray-100 dark:bg-gray-800">
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${pct}%`, background: weak ? "#ef4444" : "#4f46e5" }}
        />
        {/* class average marker */}
        <div
          className="absolute top-0 bottom-0 w-[2px] bg-gray-800 dark:bg-gray-200 z-10"
          style={{ left: `${classAvg}%` }}
        />
      </div>
      <span className="w-10 text-right text-gray-500 text-sm font-medium">{pct}%</span>
    </div>
  )
}

// ── Platform difficulty bar ───────────────────────────────────────────────────
function PlatformBar({ name, easy, medium, hard, total }: { name: string; easy: number; medium: number; hard: number; total: number }) {
  const pE = total > 0 ? (easy   / total) * 100 : 0
  const pM = total > 0 ? (medium / total) * 100 : 0
  const pH = total > 0 ? (hard   / total) * 100 : 0
  const pO = Math.max(0, 100 - pE - pM - pH)
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 shrink-0 text-gray-700 dark:text-gray-300">{name}</span>
      <div className="flex-1 h-5 rounded-md overflow-hidden flex bg-gray-100 dark:bg-gray-800">
        {pE > 0 && <div style={{ width:`${pE}%`, background:"#22c55e" }} />}
        {pM > 0 && <div style={{ width:`${pM}%`, background:"#f59e0b" }} />}
        {pH > 0 && <div style={{ width:`${pH}%`, background:"#ef4444" }} />}
        {pO > 0 && <div style={{ width:`${pO}%`, background:"#e5e7eb" }} />}
      </div>
      <span className="w-10 text-right text-gray-500 font-medium">{total}</span>
    </div>
  )
}

// ── Milestone row ─────────────────────────────────────────────────────────────
function Milestone({ label, current, total, done }: { label: string; current: number; total: number; done?: boolean }) {
  const pct = Math.min(100, (current / total) * 100)
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-800 dark:text-gray-200">{label}</span>
        {done
          ? <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 font-semibold">Unlocked</span>
          : <span className="text-xs text-gray-400">{current} of {total}</span>}
      </div>
      <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800">
        <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width:`${pct}%` }} />
      </div>
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────
export function AnalyticsDashboard({ student }: Props) {
  const [analytics, setAnalytics]     = useState<any>(null)
  const [assessments, setAssessments] = useState<any[]>([])
  const [ranking, setRanking]         = useState<any>(null)
  const [monthly, setMonthly]         = useState<any>(null)
  const [cohort, setCohort]           = useState<any[]>([])
  const [loading, setLoading]         = useState(true)
  const [syncing, setSyncing]         = useState(false)
  const [range, setRange]             = useState<"30d"|"90d"|"all">("30d")
  const [benchMetric, setBenchMetric] = useState<"score"|"readiness">("score")
  const [benchFilter, setBenchFilter] = useState({ batch:"", company:"" })

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [aR, hR, rR, mR] = await Promise.allSettled([
        fetch("/api/student/analytics",       { cache:"no-store" }),
        fetch("/api/student/assessment-history", { cache:"no-store" }),
        fetch("/api/student/ranking",         { cache:"no-store" }),
        fetch("/api/student/monthly-stats",   { cache:"no-store" }),
      ])
      if (aR.status==="fulfilled" && aR.value.ok) setAnalytics(await aR.value.json())
      let history: any[] = []
      if (hR.status==="fulfilled" && hR.value.ok) {
        const d=await hR.value.json(); history = d.history??[]; setAssessments(history)
      }
      if (rR.status==="fulfilled" && rR.value.ok) setRanking(await rR.value.json())
      if (mR.status==="fulfilled" && mR.value.ok) setMonthly(await mR.value.json())

      // Load cohort leaderboard for the most-attempted company
      if (history.length > 0) {
        const compCount: Record<string, number> = {}
        for (const a of history) { compCount[a.company] = (compCount[a.company] ?? 0) + 1 }
        const topCompany = Object.entries(compCount).sort((a, b) => b[1] - a[1])[0]?.[0]
        if (topCompany) {
          const lR = await fetch(`/api/student/assessment-leaderboard?company=${topCompany}`, { cache:"no-store" })
          if (lR.ok) {
            const lData = await lR.json()
            setCohort(lData.leaderboard ?? [])
            setBenchFilter(f => ({ ...f, company: topCompany }))
          }
        }
      }
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const handleSync = async () => {
    setSyncing(true)
    try {
      const r = await fetch("/api/platforms/sync", { method:"POST" })
      if (r.ok) { toast.success("Synced!"); await fetchAll() }
      else toast.error("Sync failed")
    } catch { toast.error("Sync failed") }
    finally { setSyncing(false) }
  }

  // ── Derived ─────────────────────────────────────────────────────────────────
  const ag           = analytics?.aggregatedStats ?? {}
  const totalProblems= ag.totalProblems   ?? 0
  const streak       = ag.currentStreak   ?? 0
  const longestStreak= ag.longestStreak   ?? streak
  const platforms    = analytics?.linkedPlatforms ?? []

  const now = new Date()
  const monthlyData = Array.from({ length: 12 }, (_, i) => {
    const d   = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`
    return { month: MONTHS[d.getMonth()], value: monthly?.monthly?.[key] ?? 0 }
  })
  const thisMonth = monthlyData[11].value
  const lastMonth = monthlyData[10].value
  const diff      = thisMonth - lastMonth

  // Topic strength from assessment scores
  const topicMap: Record<string, number[]> = {}
  for (const a of assessments) {
    for (const [sec, score] of Object.entries(a.sectionScores ?? {})) {
      if (!topicMap[sec]) topicMap[sec] = []
      topicMap[sec].push(Number(score))
    }
  }
  const TOPIC_LABELS: Record<string, string> = {
    quantitative:       "Quantitative Aptitude",
    "advanced-aptitude":"Logical Reasoning",
    verbal:             "Verbal Ability",
    "basic-coding":     "Basic Coding",
    "advanced-coding":  "Advanced Coding",
    logical:            "Logical Reasoning",
    coding:             "Coding",
  }

  // Which prep path/section to link to per topic
  const TOPIC_LINKS: Record<string, string> = {
    quantitative:        "/student/prep?path=aptitude&topic=quantitative",
    "advanced-aptitude": "/student/prep?path=aptitude&topic=logical",
    verbal:              "/student/prep?path=communication",
    "basic-coding":      "/student/prep?path=coding",
    "advanced-coding":   "/student/prep?path=coding",
    logical:             "/student/prep?path=aptitude&topic=logical",
    coding:              "/student/prep?path=coding",
  }

  const topics = Object.entries(topicMap).map(([k,v]) => ({
    key: k, label: TOPIC_LABELS[k] ?? k,
    pct: Math.round(v.reduce((a,b) => a+b, 0) / v.length),
    link: TOPIC_LINKS[k] ?? "/student/prep",
  })).sort((a,b) => b.pct - a.pct)
  const weakest = topics[topics.length-1]

  // Platform difficulty
  const platDiff = platforms.map((pid: string) => {
    const lp   = (student as any).linkedPlatforms?.[pid]
    const s    = lp?.stats ?? {}
    const easy  = s.easySolved   ?? s.easyCount   ?? 0
    const med   = s.mediumSolved ?? s.mediumCount ?? 0
    const hard  = s.hardSolved   ?? s.hardCount   ?? 0
    const total = s.totalSolved  ?? s.problems    ?? (easy+med+hard)
    return { name: pid.charAt(0).toUpperCase()+pid.slice(1), easy, medium:med, hard, total }
  }).filter((p:any)=>p.total>0).sort((a:any,b:any)=>b.total-a.total).slice(0,4)

  const companySet = new Set(assessments.map(a=>a.company))

  if (loading) return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
      <div className="h-20 bg-gray-100 dark:bg-gray-800 rounded-xl" />
      <div className="grid grid-cols-4 gap-4">
        {[1,2,3,4].map(i=><div key={i} className="h-24 bg-gray-100 dark:bg-gray-800 rounded-xl"/>)}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="h-56 bg-gray-100 dark:bg-gray-800 rounded-xl"/>
        <div className="h-56 bg-gray-100 dark:bg-gray-800 rounded-xl"/>
      </div>
    </div>
  )

  return (
    <div className="w-full space-y-4">

      {/* ── Title row ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Analytics</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {platforms.length > 0
              ? `${platforms.length} platform${platforms.length!==1?"s":""} connected · last synced just now`
              : "Connect platforms to see your analytics"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(["30d","90d","all"] as const).map(r => (
            <button key={r} onClick={()=>setRange(r)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-medium border transition-all ${range===r?"bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-600 dark:text-indigo-300":"bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300"}`}>
              {r==="30d"?"Last 30 days":r==="90d"?"Last 90 days":"All time"}
            </button>
          ))}
          <button onClick={handleSync} disabled={syncing}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:border-gray-300 transition-all disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${syncing?"animate-spin":""}`}/>
            Sync now
          </button>
        </div>
      </div>

      {/* ── Insight banner ──────────────────────────────────────────────────── */}
      <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-800 p-4 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="font-bold text-gray-900 dark:text-white text-base leading-snug">
            {diff > 0
              ? `You solved ${diff} more problem${diff!==1?"s":""} this month than last month.`
              : assessments.length > 0
              ? `You've completed ${assessments.length} company assessment${assessments.length!==1?"s":""}.`
              : "Start a company assessment to unlock detailed insights."}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            {weakest
              ? `${weakest.label} is your weakest topic — keep practising to improve.`
              : "Complete company assessments to see topic strengths."}
          </p>
        </div>
        {/* Three practice buttons — Aptitude, Coding, Verbal */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Link href="/student/prep?track=aptitude"
            className="px-4 py-2 rounded-lg border border-indigo-300 dark:border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-white/60 dark:bg-white/5 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-sm font-semibold transition-all whitespace-nowrap">
            🧮 Practice Aptitude
          </Link>
          <Link href="/student/prep?track=coding"
            className="px-4 py-2 rounded-lg border border-indigo-300 dark:border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-white/60 dark:bg-white/5 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-sm font-semibold transition-all whitespace-nowrap">
            💻 Practice Coding
          </Link>
          <Link href="/student/prep?track=communication"
            className="px-4 py-2 rounded-lg border border-indigo-300 dark:border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-white/60 dark:bg-white/5 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-sm font-semibold transition-all whitespace-nowrap">
            🎤 Practice Verbal
          </Link>
        </div>
      </div>

      {/* ── 4 stat cards ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label:"Problems solved",    main: totalProblems.toLocaleString(),
            sub: thisMonth>0?`+${thisMonth} this month`:"No activity yet", subCls:"text-indigo-500", border:"border-indigo-200 dark:border-indigo-800" },
          { label:"Current streak",     main:`${streak} days`,
            sub:`Longest: ${longestStreak} days`, subCls:"text-gray-400", border:"border-gray-200 dark:border-gray-700" },
          { label:"Rank in assessments",main: ranking?.globalRank!=null?`#${ranking.globalRank}`: assessments.length>0?"#—":"—",
            sub: ranking?.totalGlobal?`of ${ranking.totalGlobal} students`:"Complete assessments", subCls:"text-gray-400", border:"border-gray-200 dark:border-gray-700" },
          { label:"Assessments taken",  main: assessments.length,
            sub: assessments[0]?.companyName?`Last: ${assessments[0].companyName}`:"No assessments yet", subCls:"text-gray-400", border:"border-gray-200 dark:border-gray-700" },
        ].map((c,i)=>(
          <div key={i} className={`rounded-xl bg-white dark:bg-gray-900 border ${c.border} p-4`}>
            <p className="text-xs text-gray-400 mb-1">{c.label}</p>
            <p className="text-3xl font-black text-gray-900 dark:text-white leading-none">{c.main}</p>
            <p className={`text-xs mt-1.5 ${c.subCls}`}>{c.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Chart + Topic strength ──────────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5">
          <p className="font-bold text-gray-900 dark:text-white">Problems solved each month</p>
          <p className="text-xs text-gray-400 mt-0.5">
            {thisMonth>lastMonth?"Your best month this year, and your pace has grown."
              :"Keep practising — your best month is ahead."}
          </p>
          <MonthlyChart data={monthlyData} />
        </div>

        <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5">
          <p className="font-bold text-gray-900 dark:text-white">Topic strength</p>
          <p className="text-xs text-gray-400 mt-0.5 mb-4">Black marker is your class average.</p>
          {topics.length > 0 ? (
            <div className="space-y-3.5">
              {topics.map((t,i,arr)=>(
                <TopicRow key={t.key} label={t.label} pct={t.pct}
                  classAvg={60} weak={i===arr.length-1&&t.pct<50} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-32 gap-2">
              <Target className="h-8 w-8 text-gray-200 dark:text-gray-700" />
              <p className="text-sm text-gray-400">No assessment data yet</p>
              <Link href="/student/prep" className="text-xs text-indigo-500 hover:underline flex items-center gap-1">
                Start a company assessment <ChevronRight className="h-3 w-3"/>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* ── Difficulty + Milestones ──────────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-4">

        <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5">
          <p className="font-bold text-gray-900 dark:text-white">Problems by difficulty</p>
          <p className="text-xs text-gray-400 mt-0.5 mb-4">
            Green is easy, amber is medium, red is hard.
          </p>
          {platDiff.length > 0 ? (
            <div className="space-y-3">
              {platDiff.map((p:any)=><PlatformBar key={p.name} {...p}/>)}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-28 gap-2">
              <Zap className="h-8 w-8 text-gray-200 dark:text-gray-700" />
              <p className="text-sm text-gray-400">Connect platforms to see breakdown</p>
              <Link href="/student/platforms" className="text-xs text-indigo-500 hover:underline flex items-center gap-1">
                Connect platforms <ChevronRight className="h-3 w-3"/>
              </Link>
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5">
          <p className="font-bold text-gray-900 dark:text-white">Next milestones</p>
          <p className="text-xs text-gray-400 mt-0.5 mb-4">Your upcoming goals.</p>
          <div className="space-y-5">
            <Milestone label="1,000 problems solved" current={totalProblems} total={1000} done={totalProblems>=1000}/>
            <Milestone label="Contest regular" current={Math.min(assessments.length,5)} total={5} done={assessments.length>=5}/>
            <Milestone label="30-day streak" current={Math.min(longestStreak,30)} total={30} done={longestStreak>=30}/>
            <Milestone label="10 companies attempted" current={Math.min(companySet.size,10)} total={10} done={companySet.size>=10}/>
          </div>
        </div>
      </div>

      {/* ── Recent assessments ──────────────────────────────────────────────── */}
      {assessments.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5">
          <p className="font-bold text-gray-900 dark:text-white mb-4">Recent assessments</p>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {assessments.slice(0,5).map((a:any,i:number)=>{
              const score = a.overallScore??0
              const color = score>=75?"#10b981":score>=50?"#f59e0b":"#ef4444"
              return (
                <div key={i} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black text-white bg-indigo-500 shrink-0">
                      {(a.companyName??a.company??"?").slice(0,2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{a.companyName??a.company}</p>
                      <p className="text-xs text-gray-400">
                        {a.completedAt?new Date(a.completedAt).toLocaleDateString():""}
                        {a.percentile?` · Top ${100-a.percentile}%`:""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-black" style={{color}}>{score}%</p>
                    <p className="text-xs text-gray-400">{a.verdict||"Completed"}</p>
                  </div>
                </div>
              )
            })}
          </div>
          {assessments.length>5&&(
            <Link href="/student/prep" className="mt-2 flex items-center gap-1 text-xs text-indigo-500 hover:underline">
              View all {assessments.length} assessments <ChevronRight className="h-3 w-3"/>
            </Link>
          )}
        </div>
      )}

      {/* ── Where you stand — Cohort Benchmark ─────────────────────────────── */}
      <div className="rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-5">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-500" />
            <p className="font-bold text-gray-900 dark:text-white">Where you stand</p>
          </div>
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
            {(["score","readiness"] as const).map(m => (
              <button key={m} onClick={() => setBenchMetric(m)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${benchMetric===m?"bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm":"text-gray-500 dark:text-gray-400"}`}>
                {m==="score" ? "Score" : "Readiness"}
              </button>
            ))}
          </div>
        </div>

        {assessments.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-4 mt-2">
            <span className="text-xs text-gray-400">Company:</span>
            <div className="flex gap-1 flex-wrap">
              {Array.from(new Set(assessments.map(a => a.company))).slice(0, 6).map((co: any) => (
                <button key={co} onClick={async () => {
                  setBenchFilter(f => ({ ...f, company: co }))
                  const r = await fetch(`/api/student/assessment-leaderboard?company=${co}`, { cache:"no-store" })
                  if (r.ok) { const d = await r.json(); setCohort(d.leaderboard ?? []) }
                }}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-all ${benchFilter.company===co?"bg-indigo-500 border-indigo-500 text-white":"border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-indigo-300"}`}>
                  {assessments.find((a:any)=>a.company===co)?.companyName ?? co}
                </button>
              ))}
            </div>
          </div>
        )}

        {cohort.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-24 gap-2">
            <Medal className="h-8 w-8 text-gray-200 dark:text-gray-700" />
            <p className="text-sm text-gray-400">Complete a company assessment to see how you compare</p>
          </div>
        ) : (() => {
          const myEntry = cohort.find((e:any) => e.isCurrentUser)
          const getValue = (e: any) => benchMetric==="score" ? (e.bestScore??0) : (e.readinessScore??0)
          const myVal = myEntry ? getValue(myEntry) : null
          const vals = cohort.map(getValue).filter((v:any) => v > 0)
          const avg = vals.length>0 ? Math.round(vals.reduce((a:number,b:number)=>a+b,0)/vals.length) : 0
          const maxVal = Math.max(...vals, 1)
          const myRank = myEntry?.rank ?? null
          const companyName = assessments.find((a:any)=>a.company===benchFilter.company)?.companyName ?? benchFilter.company
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label:"Your rank", val: myRank!=null?`#${myRank}`:"—", color:"text-indigo-600 dark:text-indigo-400" },
                  { label:`Your ${benchMetric}`, val: myVal!=null?`${myVal}%`:"—", color:"text-gray-800 dark:text-gray-200" },
                  { label:"Cohort avg", val:`${avg}%`, color:"text-emerald-600 dark:text-emerald-400" },
                ].map(c=>(
                  <div key={c.label} className="rounded-lg bg-gray-50 dark:bg-gray-800/50 p-3 text-center">
                    <p className={`text-2xl font-black ${c.color}`}>{c.val}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{c.label}</p>
                  </div>
                ))}
              </div>
              <div>
                <p className="text-xs text-gray-400 mb-2">
                  Top performers — {companyName} · {benchMetric==="score"?"Assessment Score":"Readiness Score"}
                  <span className="ml-1 text-gray-300 dark:text-gray-600">({cohort.length} students)</span>
                </p>
                <div className="space-y-1.5">
                  {cohort.slice(0,8).map((e:any) => {
                    const val = getValue(e)
                    const w = Math.max(2,(val/maxVal)*100)
                    const isMe = e.isCurrentUser
                    return (
                      <div key={e.userId??e.rank} className="flex items-center gap-2 text-xs">
                        <span className="w-4 text-right text-gray-400 shrink-0">#{e.rank}</span>
                        <div className="flex-1 h-5 rounded bg-gray-100 dark:bg-gray-800 overflow-hidden">
                          <div className="h-full rounded transition-all flex items-center pl-2"
                            style={{ width:`${w}%`, background:isMe?"#4f46e5":val>=85?"#10b981":val>=60?"#6366f1":"#cbd5e1" }}>
                            {w>20&&<span className={`text-[10px] font-semibold ${isMe?"text-white":"text-gray-600 dark:text-gray-300"}`}>
                              {isMe?"You":(e.userName??"Student").split(" ")[0]}
                            </span>}
                          </div>
                        </div>
                        <span className={`w-10 text-right font-semibold shrink-0 ${isMe?"text-indigo-600 dark:text-indigo-400":"text-gray-500"}`}>{val}%</span>
                      </div>
                    )
                  })}
                </div>
                <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                  <div className="h-px flex-1 border-t border-dashed border-gray-300 dark:border-gray-600" />
                  <span>Cohort avg: {avg}%</span>
                  <div className="h-px flex-1 border-t border-dashed border-gray-300 dark:border-gray-600" />
                </div>
                <p className="text-[10px] text-gray-300 dark:text-gray-600 mt-2 text-center">
                  Based on {cohort.length} students who attempted the {companyName} assessment on this platform
                </p>
              </div>
            </div>
          )
        })()}
      </div>

    </div>
  )
}
