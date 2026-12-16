"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Loader2, Search, TrendingUp, Trophy, Code2, Star, GitBranch, CheckCircle2, Minus, ArrowUpRight } from "lucide-react"

type Platform = { id: string; name: string; username: string; url: string | null; stats: Record<string, number | string | boolean>; recentSubmissions: Array<{ title: string; language?: string | null; difficulty?: string | number | null; date?: string | number | null }> }
type Profile = {
  id: string; name: string; college: string; collegeCode: string; branch: string; degree: string;
  graduationYear: number | null; location: string; bio: string; skills: string[]; isOpenToWork: boolean;
  joinedAt: string | null; links: { github: string | null; linkedin: string | null; portfolio: string | null; twitter: string | null };
  summary: { problemsSolved: number; contests: number; highestRating: number; githubContributions: number; leetcode: { easy: number; medium: number; hard: number; ranking: number; streak: number } };
  platforms: Platform[]
}
type SearchResult = { id: string; name: string; college: string; branch: string; graduationYear: number | null }
type MetricRow = { label: string; left: number | null; right: number | null; higherIsBetter?: boolean; suffix?: string }

const number = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? value : null
const format = (value: number | null, suffix = "") => value === null ? "—" : `${value.toLocaleString()}${suffix}`

function MetricComparison({ row, leftName, rightName }: { row: MetricRow; leftName: string; rightName: string }) {
  const valid = row.left !== null && row.right !== null
  const leftWins = valid && row.left !== row.right && (row.higherIsBetter === false ? row.left! < row.right! : row.left! > row.right!)
  const rightWins = valid && row.left !== row.right && !leftWins
  const max = Math.max(row.left || 0, row.right || 0, 1)
  return <div className="grid grid-cols-[minmax(0,1fr)_minmax(100px,1.15fr)_minmax(0,1fr)] items-center gap-3 border-b border-border py-4 last:border-0">
    <div className={`text-right ${leftWins ? "text-emerald-500" : "text-foreground"}`}><p className="text-lg font-bold tabular-nums">{format(row.left,row.suffix)}</p>{leftWins && <span className="text-[10px] font-semibold uppercase tracking-wide">Ahead</span>}</div>
    <div className="min-w-0 text-center"><p className="text-xs font-medium text-muted-foreground">{row.label}</p><div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted"><div className="rounded-full bg-primary" style={{width:`${row.left === null ? 0 : (row.left/max)*50}%`}}/><div className="ml-auto rounded-full bg-sky-500" style={{width:`${row.right === null ? 0 : (row.right/max)*50}%`}}/></div></div>
    <div className={`${rightWins ? "text-emerald-500" : "text-foreground"}`}><p className="text-lg font-bold tabular-nums">{format(row.right,row.suffix)}</p>{rightWins && <span className="text-[10px] font-semibold uppercase tracking-wide">Ahead</span>}</div>
  </div>
}

function ProfileHeading({ profile, side }: { profile: Profile; side: "left" | "right" }) {
  return <div className={`rounded-xl border border-border bg-card p-4 ${side === "left" ? "text-left" : "text-right"}`}>
    <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{side === "left" ? "You" : "Compared student"}</p>
    <h2 className="mt-1 truncate text-lg font-bold text-foreground">{profile.name}</h2>
    <p className="mt-1 truncate text-xs text-muted-foreground">{[profile.college,profile.branch,profile.graduationYear].filter(Boolean).join(" · ")}</p>
    <p className="mt-2 text-xs text-muted-foreground">{profile.platforms.length} coding platforms connected · {profile.skills.length} skills listed</p>
  </div>
}

function platformMetricRows(left: Platform, right: Platform) {
  const ignored = new Set(["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags"])
  const keys = Object.keys(left.stats).filter(key => !ignored.has(key) && typeof left.stats[key] === "number" && typeof right.stats[key] === "number")
  return keys.slice(0,10).map(key => ({
    label:key.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase()),
    left:number(left.stats[key]), right:number(right.stats[key]),
    higherIsBetter: !/rank|time|penalt/i.test(key)
  }))
}

function platformMetricRows(left: Platform, right: Platform) {
 const ignored=new Set(["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags"])
 return Object.keys(left.stats).filter(k=>!ignored.has(k)&&typeof left.stats[k]==="number"&&typeof right.stats[k]==="number").slice(0,10).map(k=>({label:k.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase()),left:number(left.stats[k]),right:number(right.stats[k]),higherIsBetter:!/rank|time|penalt/i.test(k)}))
}
function PlatformComparison({left,right,rows}:{left:Platform;right:Platform;rows:MetricRow[]}){
 const id=left.id.toLowerCase();
 const header=<div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-bold">{left.name}</h3><span className="text-xs text-muted-foreground">{left.username} vs {right.username}</span></div>;
 if(id.includes("leetcode")) return <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.04] p-4">{header}<p className="mb-3 text-xs font-bold uppercase text-amber-600">Difficulty breakdown</p><div className="grid gap-2 sm:grid-cols-3">{rows.filter(r=>/easy|medium|hard/i.test(r.label)).map(r=><div key={r.label} className="rounded-xl bg-background p-3"><p className="text-xs text-muted-foreground">{r.label}</p><div className="mt-2 flex justify-between text-xl font-bold"><span>{format(r.left)}</span><span>{format(r.right)}</span></div></div>)}</div><div className="mt-3">{rows.filter(r=>!/easy|medium|hard/i.test(r.label)).map(r=><MetricComparison key={r.label} row={r} leftName={left.username} rightName={right.username}/>)}</div></div>;
 if(id.includes("codeforces")||id.includes("atcoder")) return <div className="rounded-2xl border border-sky-500/30 bg-sky-500/[0.05] p-4">{header}<div className="rounded-xl bg-sky-500/10 p-3"><p className="text-xs font-bold uppercase text-sky-700">Contest rating arena</p>{rows.filter(r=>/rating/i.test(r.label)).map(r=><MetricComparison key={r.label} row={r} leftName={left.username} rightName={right.username}/>)}</div><div className="mt-3">{rows.filter(r=>!/rating/i.test(r.label)).map(r=><MetricComparison key={r.label} row={r} leftName={left.username} rightName={right.username}/>)}</div></div>;
 if(id.includes("github")) return <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4">{header}<p className="mb-3 text-xs font-bold uppercase text-emerald-700">Open-source activity</p><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{rows.map(r=><div key={r.label} className="rounded-xl border border-emerald-500/20 bg-background p-3"><p className="text-xs text-muted-foreground">{r.label}</p><div className="mt-2 flex justify-between text-xl font-bold"><span>{format(r.left)}</span><span>{format(r.right)}</span></div></div>)}</div></div>;
 if(id.includes("codechef")) return <div className="rounded-2xl border border-orange-500/30 bg-orange-500/[0.04] p-4">{header}<p className="mb-3 text-xs font-bold uppercase text-orange-700">Rating and contest record</p><div className="grid gap-2 sm:grid-cols-2">{rows.map(r=><MetricComparison key={r.label} row={r} leftName={left.username} rightName={right.username}/>)}</div></div>;
 const theme=id.includes("hackerrank")?"border-green-500/30 bg-green-500/[0.04]":id.includes("hackerearth")?"border-violet-500/30 bg-violet-500/[0.04]":id.includes("geeksforgeeks")?"border-teal-500/30 bg-teal-500/[0.04]":"border-border bg-card";
 return <div className={"rounded-2xl border p-4 "+theme}>{header}<p className="mb-3 text-xs font-bold uppercase text-muted-foreground">{id.includes("hackerrank")?"Skills and badges":id.includes("hackerearth")?"Practice performance":id.includes("geeksforgeeks")?"Problem-solving record":"Platform statistics"}</p><div className="grid gap-2 sm:grid-cols-2">{rows.map(r=><MetricComparison key={r.label} row={r} leftName={left.username} rightName={right.username}/>)}</div></div>;
}

export function ComparisonClient({ studentId }: { studentId: string }) {
  const [data, setData] = useState<{ me: Profile; peer: Profile } | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchResult[]>([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    let active = true
    fetch(`/api/student/compare?studentId=${encodeURIComponent(studentId)}`, { cache: "no-store" })
      .then(async response => { const body = await response.json(); if (!response.ok) throw new Error(body.error || "Unable to load comparison"); return body })
      .then(body => { if (active) setData(body) })
      .catch(err => { if (active) setError(err.message || "Unable to load comparison") })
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

  const comparison = useMemo(() => {
    if (!data) return null
    const a=data.me, b=data.peer
    const rows: MetricRow[] = [
      {label:"Total problems solved*",left:a.summary.problemsSolved,right:b.summary.problemsSolved},
      {label:"Contests participated*",left:a.summary.contests,right:b.summary.contests},
      {label:"Highest coding rating*",left:a.summary.highestRating || null,right:b.summary.highestRating || null},
      {label:"Coding platforms connected",left:a.platforms.length,right:b.platforms.length},
      {label:"GitHub contributions",left:a.summary.githubContributions,right:b.summary.githubContributions},
      {label:"LeetCode · Easy",left:a.summary.leetcode.easy,right:b.summary.leetcode.easy},
      {label:"LeetCode · Medium",left:a.summary.leetcode.medium,right:b.summary.leetcode.medium},
      {label:"LeetCode · Hard",left:a.summary.leetcode.hard,right:b.summary.leetcode.hard},
      {label:"LeetCode global rank",left:a.summary.leetcode.ranking || null,right:b.summary.leetcode.ranking || null,higherIsBetter:false},
      {label:"LeetCode streak (days)",left:a.summary.leetcode.streak || null,right:b.summary.leetcode.streak || null},
    ]
    const scored=rows.filter(row=>row.left!==null && row.right!==null && row.left!==row.right)
    const leftWins=scored.filter(row=>row.higherIsBetter===false ? row.left!<row.right! : row.left!>row.right!).length
    const rightWins=scored.length-leftWins
    const sharedPlatforms=a.platforms.filter(p=>b.platforms.some(q=>q.id===p.id)).length
    return {rows,leftWins,rightWins,tied:rows.filter(row=>row.left!==null && row.left===row.right).length,sharedPlatforms}
  },[data])

  if (loading) return <div className="flex items-center justify-center py-24 text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin"/>Preparing the comparison…</div>
  if (error) return <div className="rounded-xl border border-border bg-card p-8 text-center"><p className="font-semibold text-foreground">{error}</p><Link href="/student/leaderboard" className="mt-4 inline-flex text-sm text-primary hover:underline">Back to leaderboard</Link></div>
  if (!data || !comparison) return null

  const platformPairs=data.me.platforms.map(left=>({left,right:data.peer.platforms.find(p=>p.id===left.id)})).filter(pair=>pair.right)
  const sharedSkills=data.me.skills.filter(skill=>data.peer.skills.some(s=>s.toLowerCase()===skill.toLowerCase()))
  const onlyMine=data.me.skills.filter(skill=>!data.peer.skills.some(s=>s.toLowerCase()===skill.toLowerCase()))
  const onlyPeer=data.peer.skills.filter(skill=>!data.me.skills.some(s=>s.toLowerCase()===skill.toLowerCase()))

  return <div className="mx-auto max-w-6xl space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/student/leaderboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/>Back to leaderboard</Link><span className="text-xs text-muted-foreground">Head-to-head coding performance</span></div>

    <section className="grid gap-3 sm:grid-cols-2">
      <ProfileHeading profile={data.me} side="left"/><ProfileHeading profile={data.peer} side="right"/>
    </section>

    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2"><Trophy className="h-5 w-5 text-primary"/><div><h2 className="font-bold text-foreground">Comparison scorecard</h2><p className="text-xs text-muted-foreground">Wins across metrics where both students have comparable data</p></div></div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-muted/40 p-3"><p className="text-2xl font-black text-emerald-500">{comparison.leftWins}</p><p className="text-xs text-muted-foreground">{data.me.name}</p></div>
        <div className="rounded-xl bg-muted/40 p-3"><p className="text-2xl font-black text-foreground">{comparison.tied}</p><p className="text-xs text-muted-foreground">Tied</p></div>
        <div className="rounded-xl bg-muted/40 p-3"><p className="text-2xl font-black text-sky-500">{comparison.rightWins}</p><p className="text-xs text-muted-foreground">{data.peer.name}</p></div>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3"><span className="text-xs font-semibold text-muted-foreground">YOU</span><span className="text-xs text-muted-foreground">VS</span><span className="text-right text-xs font-semibold text-muted-foreground">STUDENT</span></div>
      {comparison.rows.map(row=><MetricComparison key={row.label} row={row} leftName={data.me.name} rightName={data.peer.name}/>)}
      <p className="mt-3 text-[11px] text-muted-foreground">*Cross-platform totals can overlap or use different definitions. Wins are descriptive comparisons, not an overall ability or employability score. Missing data is excluded.</p>
    </section>

    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2"><Code2 className="h-5 w-5 text-primary"/><div><h2 className="font-bold text-foreground">Platform-by-platform comparison</h2><p className="text-xs text-muted-foreground">{comparison.sharedPlatforms} platform(s) connected by both students</p></div></div>
      {platformPairs.length ? <div className="space-y-4">{platformPairs.map(({left,right})=><div key={left.id}><PlatformComparison left={left} right={right!} rows={platformMetricRows(left,right!)}/><div className="mt-2 flex justify-end gap-4 text-xs"><a href={left.url || "#"} target="_blank" rel="noreferrer" className="text-primary">Your profile <ArrowUpRight className="h-3 w-3"/></a><a href={right!.url || "#"} target="_blank" rel="noreferrer" className="text-primary">Their profile <ArrowUpRight className="h-3 w-3"/></a></div></div>)}</div> : <p className="text-sm text-muted-foreground">No common coding platforms. Connect the same platforms to enable a direct platform comparison.</p>}
      <div className="mt-4 border-t border-border pt-4"><p className="mb-2 text-sm font-semibold text-foreground">Platforms connected</p><div className="grid gap-2 sm:grid-cols-2"><div><p className="mb-1 text-xs text-muted-foreground">You</p><p className="text-sm text-foreground">{data.me.platforms.map(p=>p.name).join(", ") || "None"}</p></div><div><p className="mb-1 text-xs text-muted-foreground">Compared student</p><p className="text-sm text-foreground">{data.peer.platforms.map(p=>p.name).join(", ") || "None"}</p></div></div></div>
    </section>

    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="mb-3 font-bold text-foreground">Skills comparison</h2>
      <p className="mb-3 text-xs text-muted-foreground">Based on skills listed in each CodeHiring profile, not an assessment of proficiency.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><p className="mb-2 text-xs font-semibold text-muted-foreground">Shared skills ({sharedSkills.length})</p><div className="flex flex-wrap gap-2">{sharedSkills.length?sharedSkills.map(s=><span key={s} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">{s}</span>):<span className="text-xs text-muted-foreground">No shared skills listed</span>}</div></div>
        <div><p className="mb-2 text-xs font-semibold text-muted-foreground">Only you list ({onlyMine.length})</p><div className="flex flex-wrap gap-2">{onlyMine.length?onlyMine.map(s=><span key={s} className="rounded-full border border-border px-2.5 py-1 text-xs text-foreground">{s}</span>):<span className="text-xs text-muted-foreground">None</span>}</div></div>
        <div><p className="mb-2 text-xs font-semibold text-muted-foreground">Only they list ({onlyPeer.length})</p><div className="flex flex-wrap gap-2">{onlyPeer.length?onlyPeer.map(s=><span key={s} className="rounded-full border border-border px-2.5 py-1 text-xs text-foreground">{s}</span>):<span className="text-xs text-muted-foreground">None</span>}</div></div>
      </div>
    </section>

    <section className="rounded-xl border border-border bg-card p-4">
      <label className="mb-2 block text-sm font-semibold text-foreground">Compare with another student</label>
      <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, college, branch or graduation year…" className="w-full rounded-lg border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"/></div>
      {query.trim().length>=2 && <div className="mt-2 divide-y divide-border rounded-lg border border-border">{searching?<p className="p-3 text-sm text-muted-foreground">Searching…</p>:results.length?results.map(result=><Link key={result.id} href={`/student/compare/${result.id}`} className="block p-3 hover:bg-muted/40"><p className="text-sm font-medium text-foreground">{result.name}</p><p className="text-xs text-muted-foreground">{[result.college,result.branch,result.graduationYear].filter(Boolean).join(" · ")}</p></Link>):<p className="p-3 text-sm text-muted-foreground">No students found.</p>}</div>}
    </section>
  </div>
}
