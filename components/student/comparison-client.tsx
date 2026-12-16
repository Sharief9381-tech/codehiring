"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ExternalLink, Github, Linkedin, Loader2, Search, Trophy, Code2, Star, GitBranch, Briefcase, MapPin, GraduationCap } from "lucide-react"

type Platform = { id: string; name: string; username: string; url: string | null; stats: Record<string, number | string | boolean>; recentSubmissions: Array<{ title: string; language?: string | null; difficulty?: string | number | null; date?: string | number | null }> }
type Profile = {
  id: string; name: string; college: string; collegeCode: string; branch: string; degree: string;
  graduationYear: number | null; location: string; bio: string; skills: string[]; isOpenToWork: boolean;
  joinedAt: string | null; links: { github: string | null; linkedin: string | null; portfolio: string | null; twitter: string | null };
  summary: { problemsSolved: number; contests: number; highestRating: number; githubContributions: number; leetcode: { easy: number; medium: number; hard: number; ranking: number; streak: number } };
  platforms: Platform[]
}
type SearchResult = { id: string; name: string; college: string; branch: string; graduationYear: number | null }

function Metric({ label, value, icon: Icon }: { label: string; value: string | number; icon: any }) {
  return <div className="rounded-xl border border-border bg-card p-4"><div className="mb-2 flex items-center gap-2 text-muted-foreground"><Icon className="h-4 w-4" /><span className="text-xs">{label}</span></div><p className="text-2xl font-bold text-foreground">{value}</p></div>
}

function ProfileColumn({ profile, label }: { profile: Profile; label: string }) {
  return (
    <section className="min-w-0 space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-xl font-black text-primary">{profile.name.split(/\s+/).map(part => part[0]).slice(0,2).join("").toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-foreground">{profile.name}</h2>
            <p className="text-sm text-muted-foreground">{[profile.degree, profile.branch].filter(Boolean).join(" · ") || "Course details not provided"}</p>
            <p className="mt-1 text-sm text-muted-foreground">{profile.college}</p>
            {profile.graduationYear && <p className="text-xs text-muted-foreground">Graduation year: {profile.graduationYear}</p>}
          </div>
          {profile.isOpenToWork && <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-500">Open to work</span>}
        </div>
        {profile.location && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="h-4 w-4" />{profile.location}</p>}
        {profile.bio && <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{profile.bio}</p>}
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          {profile.links.github && <a className="inline-flex items-center gap-1 text-primary hover:underline" href={profile.links.github} target="_blank" rel="noreferrer"><Github className="h-4 w-4"/>GitHub</a>}
          {profile.links.linkedin && <a className="inline-flex items-center gap-1 text-primary hover:underline" href={profile.links.linkedin} target="_blank" rel="noreferrer"><Linkedin className="h-4 w-4"/>LinkedIn</a>}
          {profile.links.portfolio && <a className="inline-flex items-center gap-1 text-primary hover:underline" href={profile.links.portfolio} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4"/>Portfolio</a>}
        </div>
        {profile.skills.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{profile.skills.map(skill => <span key={skill} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">{skill}</span>)}</div>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Metric label="Problems solved*" value={profile.summary.problemsSolved} icon={Code2}/>
        <Metric label="Contests*" value={profile.summary.contests} icon={Trophy}/>
        <Metric label="Highest rating*" value={profile.summary.highestRating || "—"} icon={Star}/>
        <Metric label="GitHub contributions" value={profile.summary.githubContributions} icon={GitBranch}/>
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-3 font-semibold text-foreground">LeetCode breakdown</h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="text-xl font-bold text-emerald-500">{profile.summary.leetcode.easy}</p><p className="text-xs text-muted-foreground">Easy</p></div>
          <div><p className="text-xl font-bold text-amber-500">{profile.summary.leetcode.medium}</p><p className="text-xs text-muted-foreground">Medium</p></div>
          <div><p className="text-xl font-bold text-rose-500">{profile.summary.leetcode.hard}</p><p className="text-xs text-muted-foreground">Hard</p></div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm"><p className="text-muted-foreground">Global rank <strong className="float-right text-foreground">{profile.summary.leetcode.ranking || "—"}</strong></p><p className="text-muted-foreground">Streak <strong className="float-right text-foreground">{profile.summary.leetcode.streak || "—"}</strong></p></div>
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="mb-3 font-semibold text-foreground">Coding platform profiles ({profile.platforms.length})</h3>
        {profile.platforms.length ? <div className="space-y-3">{profile.platforms.map(platform => <div key={platform.id} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-foreground">{platform.name}</p><p className="text-xs text-muted-foreground">@{platform.username}</p></div>{platform.url && <a href={platform.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Open profile <ExternalLink className="h-3 w-3"/></a>}</div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{Object.entries(platform.stats).filter(([key]) => !["submissionCalendar","recentAcSubmissions","submissions","contests","contributionCalendar","languages","tags"].includes(key)).map(([key,value]) => <div key={key} className="rounded-md bg-muted/40 p-2"><p className="break-words text-sm font-semibold text-foreground">{String(value)}</p><p className="break-words text-[10px] text-muted-foreground">{key.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase())}</p></div>)}</div>
          {platform.recentSubmissions.length > 0 && <div className="mt-3 border-t border-border pt-2"><p className="mb-2 text-xs font-medium text-muted-foreground">Recent accepted submissions (cached)</p><div className="space-y-1">{platform.recentSubmissions.map((item,index)=><div key={index} className="flex flex-wrap justify-between gap-2 text-xs"><span className="text-foreground">{item.title}</span><span className="text-muted-foreground">{[item.language,item.difficulty].filter(Boolean).join(" · ")}</span></div>)}</div></div>}
        </div>)}</div> : <p className="text-sm text-muted-foreground">No connected coding platforms.</p>}
      </div>
    </section>
  )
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

  if (loading) return <div className="flex items-center justify-center py-24 text-muted-foreground"><Loader2 className="mr-2 h-5 w-5 animate-spin"/>Loading both coding profiles…</div>
  if (error) return <div className="rounded-xl border border-border bg-card p-8 text-center"><p className="font-semibold text-foreground">{error}</p><Link href="/student/leaderboard" className="mt-4 inline-flex text-sm text-primary hover:underline">Back to leaderboard</Link></div>
  if (!data) return null

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/student/leaderboard" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4"/>Back to leaderboard</Link><p className="text-xs text-muted-foreground">*Totals are calculated from cached platform data and may overlap across platforms.</p></div>
    <div className="rounded-xl border border-border bg-card p-4">
      <label className="mb-2 block text-sm font-semibold text-foreground">Compare with another student</label>
      <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, college, branch or graduation year…" className="w-full rounded-lg border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/40"/></div>
      {query.trim().length >= 2 && <div className="mt-2 divide-y divide-border rounded-lg border border-border">{searching ? <p className="p-3 text-sm text-muted-foreground">Searching…</p> : results.length ? results.map(result=><Link key={result.id} href={`/student/compare/${result.id}`} className="block p-3 hover:bg-muted/40"><p className="text-sm font-medium text-foreground">{result.name}</p><p className="text-xs text-muted-foreground">{[result.college,result.branch,result.graduationYear].filter(Boolean).join(" · ")}</p></Link>) : <p className="p-3 text-sm text-muted-foreground">No students found.</p>}</div>}
    </div>
    <div className="grid gap-5 xl:grid-cols-2">
      <ProfileColumn profile={data.me} label="Your coding profile"/>
      <ProfileColumn profile={data.peer} label="Selected student"/>
    </div>
    <p className="text-xs text-muted-foreground">Comparison uses the latest cached statistics available in CodeHiring. Platform totals and contest counts may use different definitions; compare metrics within the same platform where possible. Missing values are shown as unavailable rather than inferred.</p>
  </div>
}
