"use client"

import { useEffect, useState, useCallback } from "react"
import { RefreshCw, ChevronRight, Users, Brain, TrendingUp, ArrowUpRight } from "lucide-react"
import Link from "next/link"
import type { StudentProfile } from "@/lib/types"
import { toast } from "sonner"

interface Props { student: StudentProfile }

const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]

// ── Section label ─────────────────────────────────────────────────────────────
function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-gray-400 dark:text-gray-500 mb-2">{children}</p>
  )
}

// ── Card ──────────────────────────────────────────────────────────────────────
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-5 ${className}`}>
      {children}
    </div>
  )
}

// ── Stat block ────────────────────────────────────────────────────────────────
function StatBlock({ label, value, sub, change }: { label: string; value: string | number; sub?: string; change?: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="text-3xl font-black text-gray-900 dark:text-white leading-none">{value}</p>
      {sub && <p className="text-xs text-gray-400">{sub}</p>}
      {change && <p className="text-xs text-emerald-500 font-medium">{change}</p>}
    </div>
  )
}

// ── Pillar row ────────────────────────────────────────────────────────────────
function PillarAccordion({ label, pct, attempts, correct, icon }: {
  label: string; pct: number; attempts: number; correct: number; icon: string
}) {
  const statusColor = pct >= 80 ? "#10b981" : pct >= 60 ? "#f59e0b" : "#ef4444"
  return (
    <div className="border border-gray-100 dark:border-gray-800 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-base">{icon}</span>
          <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">{label}</span>
        </div>
        <span className="text-xs text-gray-400">{attempts > 0 ? `${attempts} attempts` : "No data"}</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <p className="text-2xl font-black" style={{ color: statusColor }}>{pct > 0 ? `${pct}%` : "—"}</p>
          <p className="text-[10px] text-gray-400">Accuracy</p>
        </div>
        <div>
          <p className="text-2xl font-black text-gray-800 dark:text-gray-200">{"—"}</p>
          <p className="text-[10px] text-gray-400">Correct count unavailable</p>
        </div>
        <div>
          <p className="text-2xl font-black text-gray-800 dark:text-gray-200">—</p>
          <p className="text-[10px] text-gray-400">Avg. time</p>
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: statusColor }} />
      </div>
    </div>
  )
}

// ── Topic skill row ───────────────────────────────────────────────────────────
function TopicSkillRow({ subject, label, pct, attempts }: { subject: string; label: string; pct: number; attempts?: number }) {
  const status = pct >= 80 ? "Strong" : pct >= 60 ? "Average" : "Needs work"
  const statusColor = pct >= 80 ? "#10b981" : pct >= 60 ? "#f59e0b" : "#ef4444"
  return (
    <div className="flex items-center gap-4 py-2 border-b border-gray-50 dark:border-gray-800/50 last:border-0">
      <div className="shrink-0">
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded" style={{ background: `${statusColor}15`, color: statusColor }}>{status}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">{label}</p>
        <p className="text-[10px] text-gray-400">{subject}{attempts ? ` · ${attempts} attempted` : ""}</p>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <div className="w-24 h-1.5 rounded-full bg-gray-100 dark:bg-gray-800">
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: statusColor }} />
        </div>
        <span className="text-sm font-bold w-10 text-right" style={{ color: statusColor }}>{pct}%</span>
      </div>
    </div>
  )
}

// ── Company tracker row ───────────────────────────────────────────────────────
function CompanyTrackerRow({ name, abbr, color, score, cleared, attempts, tier, category }: {
  name: string; abbr: string; color: string; score: number | null;
  cleared: boolean; attempts: number; tier: string; category: string;
}) {
  const status = attempts === 0 ? "Not attempted" : cleared ? "Cleared" : "In progress"
  const sc = attempts === 0 ? "#9ca3af" : cleared ? "#10b981" : "#f59e0b"
  return (
    <div className="flex items-center gap-3 py-3 border-b border-gray-50 dark:border-gray-800 last:border-0">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-black text-white shrink-0"
        style={{ background: color }}>{abbr}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{name}</p>
        <p className="text-xs text-gray-400">{tier} · {category} · {attempts > 0 ? `${attempts} attempt${attempts > 1 ? "s" : ""}` : "No assessment history"}</p>
      </div>
      <div className="text-right shrink-0 space-y-0.5">
        <p className="text-xs text-gray-400">Best score</p>
        <p className="text-sm font-black" style={{ color: sc }}>{score != null ? `${score}%` : "—"}</p>
        <p className="text-[10px] font-semibold" style={{ color: sc }}>{status}</p>
      </div>
    </div>
  )
}

// ── Peer row ──────────────────────────────────────────────────────────────────
function PeerRow({ rank, initials, name, detail, score, isMe }: {
  rank: number; initials: string; name: string; detail: string; score: number; isMe?: boolean;
}) {
  const color = isMe ? "#4f46e5" : score >= 85 ? "#10b981" : "#6b7280"
  return (
    <div className={`flex items-center gap-3 p-3 rounded-xl transition-all ${isMe ? "bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800" : "border border-transparent"}`}>
      <span className="text-sm text-gray-400 w-4 text-right shrink-0">{rank}</span>
      <div className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-black text-white shrink-0"
        style={{ background: color }}>{initials}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          {name} {isMe && <span className="text-[10px] font-bold text-indigo-500">You</span>}
        </p>
        <p className="text-[10px] text-gray-400 truncate">{detail}</p>
      </div>
      <span className="text-sm font-black shrink-0" style={{ color }}>{score}%</span>
    </div>
  )
}

// ── Recommendation card ───────────────────────────────────────────────────────
function RecoCard({ title, desc, action, href, timeframe, count }: {
  title: string; desc: string; action: string; href: string; timeframe: string; count?: string;
}) {
  return (
    <div className="border border-indigo-100 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 rounded-2xl p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{title}</p>
          <p className="text-[10px] text-gray-400 mt-0.5 italic">Based on your data</p>
          <p className="text-xs text-gray-500 mt-1">{desc}</p>
          <div className="flex items-center gap-3 mt-2 text-[10px] text-gray-400">
            {count && <span>{count}</span>}
            <span>{timeframe}</span>
          </div>
        </div>
        <Link href={href}
          className="shrink-0 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-gray-100 hover:bg-gray-800 dark:hover:bg-white text-white dark:text-gray-900 text-xs font-semibold transition-colors whitespace-nowrap">
          {action}
        </Link>
      </div>
    </div>
  )
}

// ── Activity heatmap (simplified) ─────────────────────────────────────────────
function ActivityGrid({ data }: { data: number[] }) {
  const weeks = 18
  const days = 7
  const max = Math.max(...data, 1)
  return (
    <div className="flex gap-1">
      {Array.from({ length: weeks }, (_, w) => (
        <div key={w} className="flex flex-col gap-1">
          {Array.from({ length: days }, (_, d) => {
            const idx = w * days + d
            const val = data[idx] ?? 0
            const opacity = val === 0 ? 0.08 : Math.max(0.2, val / max)
            return (
              <div key={d} className="h-3 w-3 rounded-sm"
                style={{ background: `rgba(79,70,229,${opacity})` }} />
            )
          })}
        </div>
      ))}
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
  const [cohortRank, setCohortRank]   = useState<number | null>(null)
  const [cohortParticipants, setCohortParticipants] = useState(0)
  const [cohortCurrentUser, setCohortCurrentUser] = useState<any>(null)
  const [loading, setLoading]         = useState(true)
  const [syncing, setSyncing]         = useState(false)
  const [range, setRange]             = useState<"7d"|"30d"|"3m">("30d")
  const [benchMetric, setBenchMetric] = useState<"readiness"|"score">("readiness")
  const [benchCo, setBenchCo]         = useState("")

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [aR, hR, rR, mR] = await Promise.allSettled([
        fetch("/api/student/analytics",          { cache:"no-store" }),
        fetch("/api/student/assessment-history", { cache:"no-store" }),
        fetch("/api/student/ranking",            { cache:"no-store" }),
        fetch("/api/student/monthly-stats",      { cache:"no-store" }),
      ])
      if (aR.status==="fulfilled" && aR.value.ok) setAnalytics(await aR.value.json())
      let history: any[] = []
      if (hR.status==="fulfilled" && hR.value.ok) {
        const d = await hR.value.json(); history = d.history??[]; setAssessments(history)
      }
      if (rR.status==="fulfilled" && rR.value.ok) setRanking(await rR.value.json())
      if (mR.status==="fulfilled" && mR.value.ok) setMonthly(await mR.value.json())
      if (history.length > 0) {
        const compCount: Record<string,number> = {}
        for (const a of history) { compCount[a.company]=(compCount[a.company]??0)+1 }
        const topCo = Object.entries(compCount).sort((a,b)=>b[1]-a[1])[0]?.[0]
        if (topCo) {
          setBenchCo(topCo)
          const lr = await fetch(`/api/student/assessment-leaderboard?company=${encodeURIComponent(topCo)}&metric=readiness`, {cache:"no-store"})
          if (lr.ok) { const d=await lr.json(); setCohort(d.leaderboard??[]); setCohortRank(d.userRank??null); setCohortParticipants(d.totalParticipants??0); setCohortCurrentUser(d.currentUser??null) }
        }
      }
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  const handleSync = async () => {
    setSyncing(true)
    try {
      const r = await fetch("/api/platforms/sync",{method:"POST"})
      if (r.ok) { toast.success("Synced!"); await fetchAll() } else toast.error("Sync failed")
    } catch { toast.error("Sync failed") }
    finally { setSyncing(false) }
  }

  // ── Derived ─────────────────────────────────────────────────────────────────
  const ag           = analytics?.aggregatedStats ?? {}
  const totalProblems= ag.totalProblems ?? 0
  const streak       = ag.currentStreak ?? null
  const longestStreak= ag.longestStreak ?? null
  const platforms    = analytics?.linkedPlatforms ?? []

  const now = new Date()
  const rangeDays = range === "7d" ? 7 : range === "30d" ? 30 : 90
  const rangeStart = new Date(now.getTime() - (rangeDays - 1) * 24 * 60 * 60 * 1000)
  const rangeAssessments = assessments.filter((attempt) => {
    const completedAt = new Date(attempt.completedAt)
    return !Number.isNaN(completedAt.getTime()) && completedAt >= rangeStart && completedAt <= now
  })
  const rangeDaily = (monthly?.daily ?? []).slice(-rangeDays) as number[]
  const trendBucketCount = range === "7d" ? 7 : range === "30d" ? 10 : 13
  const trendData = Array.from({ length: trendBucketCount }, (_, index) => {
    const start = Math.floor(index * rangeDays / trendBucketCount)
    const end = Math.floor((index + 1) * rangeDays / trendBucketCount)
    const values = rangeDaily.slice(start, Math.max(start + 1, end))
    return values.reduce((sum: number, value: number) => sum + (Number(value) || 0), 0)
  })
  const trendMax = Math.max(...trendData, 1)
  const accuracyTrend = Array.from({ length: trendBucketCount }, (_, index) => {
    const bucketStart = new Date(rangeStart.getTime() + Math.floor(index * rangeDays / trendBucketCount) * 24 * 60 * 60 * 1000)
    const bucketEnd = new Date(rangeStart.getTime() + Math.floor((index + 1) * rangeDays / trendBucketCount) * 24 * 60 * 60 * 1000)
    const bucketAttempts = rangeAssessments.filter((attempt) => {
      const date = new Date(attempt.completedAt)
      return date >= bucketStart && (index === trendBucketCount - 1 ? date <= now : date < bucketEnd)
    })
    return bucketAttempts.length
      ? Math.round(bucketAttempts.reduce((sum, attempt) => sum + (Number(attempt.overallScore) || 0), 0) / bucketAttempts.length)
      : null
  })
  const accuracyPoints = accuracyTrend
    .map((value, index) => value == null ? null : `${trendBucketCount === 1 ? 50 : (index / (trendBucketCount - 1)) * 100},${100 - value}`)
    .filter((point): point is string => point !== null)
  const accuracyLine = accuracyPoints.join(" ")

  // Topic/section scores use only attempts inside the selected date window.
  const topicMap: Record<string,number[]> = {}
  for (const a of rangeAssessments) {
    for (const [sec,score] of Object.entries(a.sectionScores??{})) {
      if (!topicMap[sec]) topicMap[sec]=[]
      topicMap[sec].push(Number(score))
    }
  }
  const avg = (keys: string[]) => {
    const vals: number[] = []
    for (const k of keys) { if (topicMap[k]) vals.push(...topicMap[k]) }
    return vals.length>0 ? Math.round(vals.reduce((a,b)=>a+b,0)/vals.length) : 0
  }
  const cnt = (keys: string[]) => { let n=0; for(const k of keys){if(topicMap[k]) n+=topicMap[k].length}; return n }

  const pillars = [
    { key:"quant",   label:"Quantitative Aptitude", icon:"🧮", color:"#4f46e5", keys:["quantitative"],    pct:avg(["quantitative"]),    attempts:cnt(["quantitative"]),    correct:0 },
    { key:"logical", label:"Logical Reasoning",      icon:"🧠", color:"#8b5cf6", keys:["advanced-aptitude","logical"], pct:avg(["advanced-aptitude","logical"]), attempts:cnt(["advanced-aptitude","logical"]), correct:0 },
    { key:"verbal",  label:"Verbal Ability",          icon:"🎤", color:"#06b6d4", keys:["verbal"],           pct:avg(["verbal"]),           attempts:cnt(["verbal"]),           correct:0 },
    { key:"coding",  label:"Coding & DSA",            icon:"💻", color:"#10b981", keys:["advanced-coding","basic-coding","coding"], pct:avg(["advanced-coding","basic-coding","coding"]), attempts:cnt(["advanced-coding","basic-coding","coding"]), correct:0 },
  ]

  const activePillars = pillars.filter(p=>p.pct>0)
  const readiness = activePillars.length>0 ? Math.round(activePillars.reduce((s,p)=>s+p.pct,0)/activePillars.length) : 0
  const readinessLabel = readiness>=85?"Tier 1 ready":readiness>=70?"Strong":readiness>=55?"Developing":"Early stage"
  const readinessColor = readiness>=85?"#10b981":readiness>=70?"#4f46e5":readiness>=55?"#f59e0b":"#ef4444"

  // Company bests
  const compBests: Record<string,{score:number;readiness:number;name:string;attempts:number}> = {}
  for (const a of assessments) {
    if (!compBests[a.company]) compBests[a.company]={score:-1,readiness:0,name:a.companyName??a.company,attempts:0}
    compBests[a.company].attempts++
    // Keep readiness tied to the same attempt that produced the best overall score.
    if (Number(a.overallScore) > compBests[a.company].score) {
      compBests[a.company].score = Number(a.overallScore) || 0
      compBests[a.company].readiness = Number(a.readinessScore) || 0
    }
  }
  const clearedCount = Object.values(compBests).filter(v=>v.score>=85).length
  const avgAccuracy  = rangeAssessments.length>0 ? Math.round(rangeAssessments.reduce((s,a)=>s+(a.overallScore??0),0)/rangeAssessments.length) : 0

  // Topic list for skill map
  const PILLAR_LABEL: Record<string,string> = {
    quantitative:"Quantitative Aptitude","advanced-aptitude":"Logical Reasoning",
    verbal:"Verbal Ability","basic-coding":"Coding & DSA","advanced-coding":"Coding & DSA",
    logical:"Logical Reasoning",coding:"Coding & DSA",
  }
  const topicList = Object.entries(topicMap).map(([k,v])=>({
    key:k, subject:PILLAR_LABEL[k]??k,
    label: k.replace(/-/g," ").replace(/\b\w/g,c=>c.toUpperCase()),
    pct:Math.round(v.reduce((a,b)=>a+b,0)/v.length),
    attempts:v.length,
  })).sort((a,b)=>b.pct-a.pct)

  // Cohort data
  const myEntry = cohort.find((e:any)=>e.isCurrentUser)
  const getValue=(e:any)=>benchMetric==="score"?(e.bestScore??0):(e.readinessScore??0)
  const myVal = cohortCurrentUser ? getValue(cohortCurrentUser) : (myEntry ? getValue(myEntry) : null)
  const myRank = cohortRank
  const cohortVals = cohort.map(getValue).filter((v:any)=>v>0)
  const cohortAvg = cohortVals.length>0?Math.round(cohortVals.reduce((a:number,b:number)=>a+b,0)/cohortVals.length):0
  const cohortDisplay = cohort.slice(0,5)
  if (cohortCurrentUser && !myEntry && myRank) cohortDisplay.push({rank:myRank,userName:"You",bestScore:cohortCurrentUser.bestScore,readinessScore:cohortCurrentUser.readinessScore,attempts:cohortCurrentUser.attempts,isCurrentUser:true})

  // AI recommendations
  const weakest = [...topicList].sort((a,b)=>a.pct-b.pct)[0]
  const recs: Array<{title:string;desc:string;action:string;href:string;timeframe:string;count?:string}> = []
  if (weakest && weakest.pct > 0 && weakest.pct < 70) {
    recs.push({ title:`Close the ${weakest.label} gap`, desc:`Your ${weakest.pct}% accuracy is the lowest topic with enough attempts to be reliable.`, action:"Practice now", href:"/student/prep", timeframe:"This week", count:"Focus area" })
  }
  const nearThreshold = Object.entries(compBests).find(([,v])=>v.score>=65&&v.score<85)
  if (nearThreshold) {
    recs.push({ title:`Run a ${nearThreshold[1].name} mock`, desc:`Your current ${nearThreshold[1].score}% readiness leaves a clear path to the 85% clearance threshold.`, action:"Attempt", href:"/student/prep", timeframe:"This weekend", count:"1 full assessment" })
  }
  if (recs.length === 0) recs.push({ title:"Start your first company assessment", desc:"Take a company simulation to unlock personalized recommendations based on your data.", action:"Start now", href:"/student/prep", timeframe:"Today" })

  // Activity heatmap data
  const activityData = Array.from({length:18*7},(_,i)=> monthly?.daily?.[i] ?? 0)

  if (loading) return (
    <div className="animate-pulse space-y-4">
      {[1,2,3].map(i=><div key={i} className="h-32 rounded-2xl bg-gray-100 dark:bg-gray-800"/>)}
    </div>
  )

  const studentName = (student as any).name ?? "Student"
  const studentCollege = (student as any).college ?? (student as any).collegeCode ?? ""
  const studentBatch = (student as any).graduationYear ?? ""

  return (
    <div className="w-full space-y-6 pb-8">

      {/* ── Profile header ───────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-950 dark:text-white">{studentName}'s analytics</h1>
          <p className="text-sm text-gray-400 mt-0.5">A clearer view of your preparation and verified coding activity.</p>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {studentCollege&&<span className="text-xs text-gray-500">{studentCollege}</span>}
            {studentCollege&&studentBatch&&<span className="text-gray-300">·</span>}
            {studentBatch&&<span className="text-xs text-gray-500">Batch {studentBatch}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-1">
            {(["7d","30d","3m"] as const).map(r=>(
              <button key={r} onClick={()=>setRange(r)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all ${range===r?"bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm":"text-gray-500 dark:text-gray-400"}`}>
                {r==="7d"?"7 days":r==="30d"?"30 days":"3 months"}
              </button>
            ))}
          </div>
          <button onClick={handleSync} disabled={syncing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:border-gray-300 transition-all disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${syncing?"animate-spin":""}`}/>
            Sync
          </button>
        </div>
      </div>

      {/* ── 4 headline stats ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <StatBlock label="Assessments completed" value={rangeAssessments.length} sub="Attempts in selected period"/>
        </Card>
        <Card>
          <StatBlock label="Avg. assessment accuracy" value={rangeAssessments.length>0?`${avgAccuracy}%`:"—"} sub={`${rangeAssessments.length} attempts in selected period`}/>
        </Card>
        <Card>
          <StatBlock label="Coding problems solved" value={totalProblems.toLocaleString()} sub="Platform-reported lifetime totals; may overlap across sites"/>
        </Card>
        <Card>
          <StatBlock label="Companies cleared" value={clearedCount} sub="Best recorded assessment score ≥85%"/>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[0.85fr_1.5fr] gap-4 items-stretch">
      {/* ── PREPARATION INDICATOR ───────────────────────────────────────────── */}
      <div>
        <SectionLabel>Preparation Indicator</SectionLabel>
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="font-bold text-gray-900 dark:text-white">Placement readiness</p>
              <p className="text-sm font-semibold mt-0.5" style={{ color: readinessColor }}>{readinessLabel}</p>
            </div>
            {/* Circular score */}
            <div className="relative h-20 w-20 shrink-0">
              <svg className="h-20 w-20 -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15" fill="none" stroke="#f1f5f9" strokeWidth="3"/>
                <circle cx="18" cy="18" r="15" fill="none" stroke={readinessColor} strokeWidth="3"
                  strokeDasharray={`${readiness} ${100-readiness}`} strokeLinecap="round"/>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-black text-gray-900 dark:text-white">{readiness}</span>
                <span className="text-[8px] text-gray-400">OUT OF 100</span>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            {pillars.map(p=>(
              <div key={p.key} className="flex items-center gap-3">
                <span className="text-xs text-gray-600 dark:text-gray-400 w-36 shrink-0">{p.label}</span>
                <div className="flex-1 h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{width:`${p.pct}%`,background:p.color}}/>
                </div>
                <span className="text-xs font-bold w-10 text-right" style={{color:p.color}}>{p.pct>0?`${p.pct}%`:"—"}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-gray-300 dark:text-gray-600 mt-4">Preparation indicator only — not a prediction of employment or placement selection.</p>
        </Card>
      </div>

      {/* ── MOMENTUM ────────────────────────────────────────────────────────── */}
      <div>
        <SectionLabel>Momentum</SectionLabel>
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="font-bold text-gray-900 dark:text-white">Accepted coding activity</p>
              <p className="text-xs text-gray-400 mt-0.5">Verified accepted problems recorded over the selected {range === "3m" ? "90 days" : range === "7d" ? "7 days" : "30 days"}.</p>
            </div>
          </div>
          <div className="relative h-32 w-full" role="img" aria-label={`Platform activity bars and assessment score trend for the last ${rangeDays} days`}>
            <div className="absolute inset-0 flex items-end gap-1">
              {trendData.map((value,index)=>(
                <div key={index} className="flex-1 h-full flex items-end min-w-0">
                  <div className="w-full rounded-t-sm bg-emerald-500/75 dark:bg-emerald-500/60"
                    style={{height:`${Math.max(value > 0 ? 5 : 1, Math.round(value / trendMax * 100))}%`}}
                    title={`${value} platform activity events`}/>
                </div>
              ))}
            </div>
            {accuracyPoints.length > 0 && <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={accuracyLine} fill="none" stroke="#2563eb" strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>}
          </div>
          <div className="flex flex-wrap items-center gap-4 mt-3 text-[10px] text-gray-500">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Platform activity</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-blue-600"/>Assessment score average {accuracyPoints.length === 0 ? "(no dated attempts)" : ""}</span>
          </div>
          <div className="flex justify-between mt-2 text-[9px] text-gray-400">
            <span>{range === "7d" ? "7 days ago" : range === "30d" ? "30 days ago" : "90 days ago"}</span>
            <span>Today</span>
          </div>
          {!monthly?.hasActivityHistory && <p className="text-xs text-gray-400 mt-3">No dated submission history is available from the connected platforms yet.</p>}
        </Card>
      </div>

      </div>

      {/* ── TRANSPARENT BENCHMARKING ────────────────────────────────────────── */}
      <div>
        <SectionLabel>Transparent Benchmarking</SectionLabel>
        <Card>
          <p className="font-bold text-gray-900 dark:text-white mb-1">Where you stand</p>
          <p className="text-xs text-gray-400 mb-4">Use peer context to choose your next preparation milestone.</p>

          <div className="border border-gray-100 dark:border-gray-800 rounded-xl p-4 mb-4">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Candidate comparison</p>
              <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5">
                {(["readiness","score"] as const).map(m=>(
                  <button key={m} onClick={async()=>{
                    setBenchMetric(m)
                    if (!benchCo) return
                    const r=await fetch(`/api/student/assessment-leaderboard?company=${encodeURIComponent(benchCo)}&metric=${m}`,{cache:"no-store"})
                    if(r.ok){const d=await r.json();setCohort(d.leaderboard??[]);setCohortRank(d.userRank??null);setCohortParticipants(d.totalParticipants??0);setCohortCurrentUser(d.currentUser??null)}
                  }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${benchMetric===m?"bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm":"text-gray-500"}`}>
                    {m==="readiness"?"Readiness":"CodeHiring score"}
                  </button>
                ))}
              </div>
            </div>

            {/* Company filter */}
            {assessments.length > 0 && (
              <div className="flex gap-1 flex-wrap mb-4">
                {Array.from(new Set(assessments.map((a:any)=>a.company))).slice(0,5).map((co:any)=>(
                  <button key={co} onClick={async()=>{
                    setBenchCo(co)
                    const r=await fetch(`/api/student/assessment-leaderboard?company=${encodeURIComponent(co)}&metric=${benchMetric}`,{cache:"no-store"})
                    if(r.ok){const d=await r.json();setCohort(d.leaderboard??[]);setCohortRank(d.userRank??null);setCohortParticipants(d.totalParticipants??0); setCohortCurrentUser(d.currentUser??null)}
                  }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${benchCo===co?"bg-indigo-500 border-indigo-500 text-white":"border-gray-200 dark:border-gray-700 text-gray-500 hover:border-indigo-300"}`}>
                    {assessments.find((a:any)=>a.company===co)?.companyName??co}
                  </button>
                ))}
              </div>
            )}

            {cohort.length === 0 ? (
              <p className="text-sm text-gray-400 py-4 text-center">Complete a company assessment to see candidate comparison data</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide">Your {benchMetric === "readiness" ? "readiness" : "CodeHiring score"} rank</p>
                    <p className="text-3xl font-black text-indigo-600 dark:text-indigo-400">#{myRank??"—"}<span className="text-sm text-gray-400 font-normal"> / {cohortParticipants || "—"}</span></p>
                    <p className="text-[10px] text-gray-400">Among {cohortParticipants} candidates for {assessments.find((a:any)=>a.company===benchCo)?.companyName ?? benchCo}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-400 uppercase tracking-wide">Top 50 {benchMetric === "readiness" ? "readiness" : "score"} average</p>
                    <p className="text-3xl font-black text-emerald-500">{cohortAvg}%</p>
                    {myVal!=null&&cohortAvg>0&&<p className="text-[10px] text-gray-400">{myVal>cohortAvg?"+":""}{myVal-cohortAvg} pts vs average</p>}
                  </div>
                </div>
                <div className="space-y-1">
                  {cohortDisplay.map((e:any)=>{
                    const val = getValue(e)
                    const initials = e.isCurrentUser ? "ME" : "C"
                    return (
                      <PeerRow key={e.userId??e.rank} rank={e.rank} initials={initials}
                        name={e.isCurrentUser ? "You" : `Candidate #${e.rank}`} detail={e.isCurrentUser ? "Your result" : "Other candidate"}
                        score={val} isMe={e.isCurrentUser}/>
                    )
                  })}
                </div>
              </>
            )}
          </div>
          <p className="text-[10px] text-gray-300 dark:text-gray-600">Rankings use each candidate’s best recorded {benchMetric === "readiness" ? "readiness percentage" : "CodeHiring assessment score"} for this company. Peer identities are anonymised. This is preparation context, not a hiring prediction.</p>
        </Card>
      </div>

      {/* ── FOUR PILLARS ────────────────────────────────────────────────────── */}
      {activePillars.length > 0 && (
        <div>
          <SectionLabel>Four Pillars</SectionLabel>
          <div className="mb-3">
            <p className="font-bold text-gray-900 dark:text-white">Subject performance</p>
            <p className="text-xs text-gray-400">See where your preparation is compounding and where it needs a reset.</p>
          </div>
          <div className="grid sm:grid-cols-2 2xl:grid-cols-4 gap-3">
            {pillars.map(p=><PillarAccordion key={p.key} label={p.label} pct={p.pct} attempts={p.attempts} correct={p.correct} icon={p.icon}/>)}
          </div>
        </div>
      )}

      {/* ── SKILL MAP ────────────────────────────────────────────────────────── */}
      {topicList.length > 0 && (
        <div>
          <SectionLabel>Skill Map</SectionLabel>
          <Card>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="font-bold text-gray-900 dark:text-white">Section strengths & improvement areas</p>
                <p className="text-xs text-gray-400">Classifications only activate after a reliable number of attempts.</p>
              </div>
            </div>
            <div>
              {topicList.map(t=>(
                <TopicSkillRow key={t.key} subject={t.subject} label={t.label} pct={t.pct} attempts={t.attempts}/>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ── TARGET COMPANIES ─────────────────────────────────────────────────── */}
      {Object.keys(compBests).length > 0 && (
        <div>
          <SectionLabel>Target Companies</SectionLabel>
          <div className="mb-3">
            <p className="font-bold text-gray-900 dark:text-white">Company readiness tracker</p>
            <p className="text-xs text-gray-400">Use assessment performance as a preparation signal, not a hiring prediction.</p>
          </div>
          <Card>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Best assessment scores</p>
              <p className="text-xs text-gray-400">Cleared means a recorded best assessment score of 85% or higher.</p>
            </div>
            {Object.entries(compBests).sort(([,a],[,b])=>b.score-a.score).map(([co,v])=>{
              const abbr=v.name.slice(0,2).toUpperCase()
              const COLORS: Record<string,string>={tcs:"#7c3aed",infosys:"#059669",wipro:"#0284c7",amazon:"#f59e0b",google:"#ef4444",microsoft:"#3b82f6",deloitte:"#15803d","goldman-sachs":"#1a56db"}
              const color=COLORS[co]??"#6366f1"
              const tier="Company assessment"
              const cat="Recorded attempts"
              return <CompanyTrackerRow key={co} name={v.name} abbr={abbr} color={color} score={v.score>0?v.score:null} cleared={v.score>=85} attempts={v.attempts} tier={tier} category={cat}/>
            })}
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.15fr_0.85fr] gap-4 items-stretch">
      {/* ── VERIFIED CODING ACTIVITY ─────────────────────────────────────────── */}
      <div>
        <SectionLabel>Verified Coding Activity</SectionLabel>
        <Card>
          <div className="flex items-center justify-between mb-4">
            <p className="font-semibold text-gray-800 dark:text-gray-200">Coding telemetry</p>
          </div>
          <div className="grid grid-cols-3 gap-4 mb-5">
            <div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{totalProblems.toLocaleString()}</p>
              <p className="text-xs text-gray-400">Problems reported</p>
            </div>
            <div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{streak ?? "—"}</p>
              <p className="text-xs text-gray-400">Current streak {streak == null ? "(not available)" : ""}</p>
            </div>
            <div>
              <p className="text-2xl font-black text-gray-900 dark:text-white">{longestStreak ?? "—"}</p>
              <p className="text-xs text-gray-400">Longest streak {longestStreak == null ? "(not available)" : ""}</p>
            </div>
          </div>
          <div className="border-t border-gray-100 dark:border-gray-800 pt-5 mt-2">
            <div className="flex items-center justify-between gap-3 mb-3">
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">Recent accepted submissions</p>
              <span className="text-[10px] text-gray-400">Where the connected platform provides dated records</span>
            </div>
            {(monthly?.recentAccepted ?? []).length > 0 ? <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {(monthly.recentAccepted as Array<{platform:string;title:string;language?:string;difficulty?:string;date:string}>).map((item,index)=><div key={`${item.platform}-${item.title}-${index}`} className="py-2 flex items-center gap-3">
                <span className="h-7 w-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center text-xs">✓</span>
                <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">{item.title}</p><p className="text-[10px] text-gray-400">{item.platform}{item.language ? ` · ${item.language}` : ""}{item.date ? ` · ${new Date(item.date).toLocaleDateString()}` : ""}</p></div>
                {item.difficulty && <span className="text-[10px] text-gray-500">{item.difficulty}</span>}
              </div>)}
            </div> : <p className="text-xs text-gray-400">No recent accepted submission records were returned by the connected platforms.</p>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-gray-100 dark:border-gray-800 pt-5">
            <div>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">LeetCode difficulty breakdown</p>
              <div className="space-y-3">
                {(["easy","medium","hard"] as const).map((level) => {
                  const count = Number(monthly?.difficulty?.[level]) || 0
                  const total = (Number(monthly?.difficulty?.easy)||0)+(Number(monthly?.difficulty?.medium)||0)+(Number(monthly?.difficulty?.hard)||0)
                  const color = level === "easy" ? "#10b981" : level === "medium" ? "#f59e0b" : "#ef4444"
                  return <div key={level}>
                    <div className="flex justify-between text-xs mb-1"><span className="capitalize text-gray-500">{level}</span><span className="font-semibold text-gray-800 dark:text-gray-200">{count.toLocaleString()}</span></div>
                    <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden"><div className="h-full rounded-full" style={{width: total ? `${count/total*100}%` : "0%",background:color}}/></div>
                  </div>
                })}
              </div>
              <p className="text-[10px] text-gray-400 mt-2">Counts are from the connected LeetCode profile.</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">GitHub repository languages</p>
              {(monthly?.languageData ?? []).length ? <div className="space-y-2">
                {(monthly.languageData as Array<{language:string;repositories:number}>).map(item=><div key={item.language} className="flex justify-between text-sm"><span className="text-gray-600 dark:text-gray-300">{item.language}</span><span className="font-semibold text-gray-800 dark:text-gray-200">{item.repositories} repos</span></div>)}
              </div> : <p className="text-xs text-gray-400">Language breakdown is unavailable until repository data is returned by GitHub.</p>}
              <p className="text-[10px] text-gray-400 mt-2">Based on languages detected in the fetched public repositories, not coding time or proficiency.</p>
            </div>
          </div>
        </Card>
      </div>

      {/* ── CONSISTENCY ──────────────────────────────────────────────────────── */}
      <div>
        <SectionLabel>Consistency</SectionLabel>
        <Card>
          <div className="flex items-center justify-between mb-4">
            <p className="font-semibold text-gray-800 dark:text-gray-200">Learning activity</p>
            <div className="flex items-center gap-4 text-xs text-gray-400">
              <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-indigo-200"/>Less</span>
              <span className="flex items-center gap-1"><span className="inline-block h-2 w-2 rounded-sm bg-indigo-500"/>More</span>
            </div>
          </div>
          <div className="overflow-x-auto pb-2"><ActivityGrid data={activityData}/></div><p className="text-[10px] text-gray-400 mt-3">Daily platform activity: LeetCode submission counts, Codeforces submissions and GitHub contributions. These are activity events, not a cross-platform unique-solved count.</p>
        </Card>
      </div>

      </div>

      {/* ── AI STUDY ADVISOR ─────────────────────────────────────────────────── */}
      <div>
        <SectionLabel>Your next best move</SectionLabel>
        <div className="mb-3">
          <p className="font-bold text-gray-900 dark:text-white">AI study advisor</p>
          <p className="text-xs text-gray-400">Recommendations grounded in the performance data available for this profile.</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {recs.map((r,i)=><RecoCard key={i} {...r}/>)}
        </div>
        <p className="text-[10px] text-gray-300 dark:text-gray-600 mt-4 text-center">CodeHiring analytics · verified skills, clearer preparation</p>
      </div>

    </div>
  )
}
