"use client"

import { useEffect, useRef, useState } from "react"
import { motion } from "framer-motion"
import {
  Code2,
  CheckCircle2,
  TrendingUp,
  Users,
  Calendar,
  ArrowRight,
  GraduationCap,
  Github,
  Hash,
  Braces,
  Terminal,
  FileCode,
  Cpu,
  BookOpen,
  ShieldCheck,
  FileText,
  FolderGit2,
  Lock,
  Building2,
  Search,
  ClipboardCheck,
  Handshake,
  BarChart3,
} from "lucide-react"

const SUPPORTED_PLATFORMS = [
  { name: "LeetCode", icon: Code2, color: "text-amber-400" },
  { name: "GitHub", icon: Github, color: "text-slate-300" },
  { name: "Codeforces", icon: Hash, color: "text-cyan-400" },
  { name: "CodeChef", icon: Braces, color: "text-rose-400" },
  { name: "HackerRank", icon: Terminal, color: "text-violet-400" },
  { name: "GeeksforGeeks", icon: FileCode, color: "text-emerald-400" },
  { name: "HackerEarth", icon: Cpu, color: "text-indigo-400" },
  { name: "AtCoder", icon: BookOpen, color: "text-purple-400" },
]

// --- Visual panels (exact dark terminal aesthetic, ZERO sample/fake numbers) ---
function ConnectVisual() {
  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="rounded-2xl border border-violet-500/20 bg-zinc-950/95 overflow-hidden shadow-2xl shadow-black/40">
        <div className="flex items-center gap-1.5 px-4 py-2.5 bg-black/40 border-b border-white/6">
          <div className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
          <div className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
          <div className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
          <span className="ml-2 text-[10px] text-zinc-500 font-mono">platform-sync</span>
        </div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {SUPPORTED_PLATFORMS.map(({ name, icon: Icon, color }) => (
              <div
                key={name}
                className="flex items-center gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2"
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${color}`} aria-hidden="true" />
                <span className="text-[11px] font-medium text-zinc-200 truncate">{name}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/6 px-3 py-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="text-[10px] text-emerald-300 font-medium">
              Read-only public sync · No platform passwords required
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ProfileVisual() {
  const items = [
    { icon: Code2, title: "Coding Activity", note: "Pulled directly from connected profiles", color: "text-blue-400" },
    { icon: FolderGit2, title: "Projects & Repositories", note: "Public repositories and student entries", color: "text-cyan-400" },
    { icon: FileText, title: "Validated Resume", note: "Magic-byte checked upload with redaction preview", color: "text-violet-400" },
    { icon: Lock, title: "Privacy Controls", note: "Contact info private until explicitly approved", color: "text-emerald-400" },
  ]
  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="rounded-2xl border border-blue-500/20 bg-zinc-950/95 p-4 space-y-2.5 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/6 pb-2.5">
          <span className="text-xs font-bold text-white">Verified Student Profile</span>
          <ShieldCheck className="h-4 w-4 text-blue-400" aria-hidden="true" />
        </div>
        {items.map(({ icon: Icon, title, note, color }) => (
          <div key={title} className="flex items-start gap-3 rounded-xl border border-white/6 bg-white/[0.02] p-3">
            <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${color}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">{title}</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">{note}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function CollegeVisual() {
  const items = [
    { icon: GraduationCap, title: "Verified Student Roster", desc: "Linked through approved college memberships" },
    { icon: BarChart3, title: "Live Cohort Analytics", desc: "Built strictly from authorized institutional records" },
    { icon: Handshake, title: "Company Network", desc: "Coordinate verified recruiter partnerships" },
    { icon: ClipboardCheck, title: "Drives & Reports", desc: "Print-ready reports and authorized CSV exports" },
  ]
  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="rounded-2xl border border-teal-500/20 bg-zinc-950/95 p-4 space-y-3 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/6 pb-2.5">
          <span className="text-xs font-bold text-white">College Placement Workspace</span>
          <GraduationCap className="h-4 w-4 text-teal-400" aria-hidden="true" />
        </div>
        <div className="grid grid-cols-1 gap-2">
          {items.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3 rounded-xl border border-teal-500/15 bg-teal-500/[0.04] p-3">
              <Icon className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-white">{title}</p>
                <p className="text-[10px] text-zinc-400 mt-0.5">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function DiscoverVisual() {
  const stages = [
    { icon: Building2, label: "Admin-verified company access" },
    { icon: Search, label: "Consent-based candidate search" },
    { icon: Users, label: "Objective side-by-side comparison" },
    { icon: Lock, label: "Explicit contact permission request" },
  ]
  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="rounded-2xl border border-emerald-500/20 bg-zinc-950/95 p-4 space-y-2.5 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/6 pb-2.5">
          <span className="text-xs font-bold text-white">Authorized Recruiter Discovery</span>
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        </div>
        {stages.map(({ icon: Icon, label }, i) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-white/6 bg-white/[0.02] px-3.5 py-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[10px] font-bold text-emerald-400">
              {i + 1}
            </span>
            <Icon className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium text-zinc-200">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function HiringVisual() {
  const pipeline = [
    { icon: FileText, label: "Job Posted", note: "Safety-screened listing" },
    { icon: Users, label: "Application", note: "Direct or campus drive" },
    { icon: ClipboardCheck, label: "Shortlisting", note: "Authorized recruiter review" },
    { icon: Calendar, label: "Interview", note: "Connected round scheduling" },
    { icon: CheckCircle2, label: "Offer", note: "Tracked acceptance & status" },
  ]
  return (
    <div className="w-full max-w-sm mx-auto">
      <div className="rounded-2xl border border-amber-500/20 bg-zinc-950/95 p-4 space-y-2 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/6 pb-2.5 mb-1">
          <span className="text-xs font-bold text-white">Structured Hiring Pipeline</span>
          <Calendar className="h-4 w-4 text-amber-400" aria-hidden="true" />
        </div>
        {pipeline.map(({ icon: Icon, label, note }, i) => (
          <div key={label} className="flex items-center gap-3 rounded-lg border border-amber-500/15 bg-amber-500/[0.04] px-3 py-2">
            <Icon className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white">{label}</p>
              <p className="text-[10px] text-zinc-400">{note}</p>
            </div>
            <span className="text-[10px] font-mono text-zinc-600">0{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const STEPS = [
  {
    id: "connect",
    tag: "01 / Student",
    headline: "Connect coding platforms",
    sub: "Students link supported coding accounts and synchronize real activity directly from each source platform — without sharing passwords.",
    accent: "violet",
    icon: Code2,
    visual: <ConnectVisual />,
  },
  {
    id: "profile",
    tag: "02 / Platform",
    headline: "Build a verified profile",
    sub: "Coding statistics, skills, projects, and validated resumes combine into one structured profile governed by student privacy controls.",
    accent: "blue",
    icon: TrendingUp,
    visual: <ProfileVisual />,
  },
  {
    id: "college",
    tag: "03 / College",
    headline: "College placement insights",
    sub: "Placement officers oversee verified student cohorts, coordinate campus drives, track real analytics, and generate audit-ready reports.",
    accent: "teal",
    icon: GraduationCap,
    visual: <CollegeVisual />,
  },
  {
    id: "discover",
    tag: "04 / Recruiter",
    headline: "Recruiter discovery",
    sub: "Verified recruiters discover consenting students based on authorized real information and request contact details explicitly.",
    accent: "emerald",
    icon: Users,
    visual: <DiscoverVisual />,
  },
  {
    id: "hired",
    tag: "05 / Outcome",
    headline: "Interviews and hiring",
    sub: "Manage applications, shortlisting, interviews, and offers end to end — protected by anti-spam limits and recruitment-safety moderation.",
    accent: "amber",
    icon: Calendar,
    visual: <HiringVisual />,
  },
]

const ACCENT: Record<string, { text: string; border: string; bg: string; dot: string }> = {
  violet:  { text: "text-violet-400",  border: "border-violet-500/30",  bg: "bg-violet-500/8",  dot: "bg-violet-400" },
  blue:    { text: "text-blue-400",    border: "border-blue-500/30",    bg: "bg-blue-500/8",    dot: "bg-blue-400" },
  teal:    { text: "text-teal-400",    border: "border-teal-500/30",    bg: "bg-teal-500/8",    dot: "bg-teal-400" },
  emerald: { text: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/8", dot: "bg-emerald-400" },
  amber:   { text: "text-amber-400",   border: "border-amber-500/30",   bg: "bg-amber-500/8",   dot: "bg-amber-400" },
}

export function ProductShowcase() {
  const containerRef = useRef<HTMLDivElement>(null)
  const sectionRefs = useRef<(HTMLDivElement | null)[]>([])
  const [activeStep, setActiveStep] = useState(0)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = sectionRefs.current.findIndex((el) => el === entry.target)
            if (idx !== -1) setActiveStep(idx)
          }
        }
      },
      { rootMargin: "-40% 0px -40% 0px", threshold: 0.1 },
    )
    for (const el of sectionRefs.current) {
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [])

  return (
    <section className="relative py-20 bg-background overflow-hidden">
      <motion.div
        className="absolute inset-0 pointer-events-none"
        animate={{ opacity: [0.3, 0.5, 0.3] }}
        transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      >
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_60%_40%_at_50%_50%,var(--glow-color),transparent)]"
          style={{ "--glow-color": "rgba(139,92,246,0.08)" } as React.CSSProperties}
        />
      </motion.div>

      <div className="mx-auto max-w-6xl px-6">
        {/* Header — exact original layout */}
        <div className="text-center mb-12">
          <motion.p
            animate={{ color: ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6"] }}
            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
            className="text-xs font-bold uppercase tracking-widest mb-4"
          >
            Product
          </motion.p>
          <h2 className="text-4xl sm:text-5xl font-black text-foreground tracking-tight mb-4">
            See CodeHiring in Action
          </h2>
          <p className="text-zinc-500 max-w-md mx-auto text-sm leading-relaxed">
            From connecting coding platforms to structured hiring — every step runs on verified, authorized data.
          </p>
        </div>

        {/* Scroll-driven layout — exact original layout */}
        <div ref={containerRef} className="relative">
          {/* Sticky progress indicator - left rail */}
          <div className="hidden lg:flex flex-col gap-0 absolute -left-12 top-0 bottom-0 justify-center">
            <div className="relative flex flex-col gap-6 items-center">
              <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-px bg-white/8" />
              {STEPS.map((step, i) => {
                const acc = ACCENT[step.accent]
                return (
                  <motion.button
                    key={step.id}
                    type="button"
                    aria-label={`Jump to ${step.headline}`}
                    onClick={() => sectionRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "center" })}
                    className={`relative z-10 w-6 h-6 rounded-full border-2 transition-all duration-300 flex items-center justify-center text-[11px] font-black ${
                      activeStep === i
                        ? `${acc.dot.replace("bg-", "border-")} bg-background shadow-lg`
                        : "border-white/15 bg-background"
                    }`}
                  >
                    <span className={activeStep >= i ? acc.text : "text-zinc-700"}>{i + 1}</span>
                  </motion.button>
                )
              })}
            </div>
          </div>

          {/* Alternating steps */}
          <div className="space-y-16 lg:space-y-24">
            {STEPS.map((step, i) => {
              const acc = ACCENT[step.accent]
              const isEven = i % 2 === 0

              return (
                <div
                  key={step.id}
                  ref={(el) => { sectionRefs.current[i] = el }}
                  className={`flex flex-col ${isEven ? "lg:flex-row" : "lg:flex-row-reverse"} items-center gap-12 lg:gap-20`}
                >
                  {/* Text side */}
                  <motion.div
                    initial={{ opacity: 0, x: isEven ? -30 : 30 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-100px" }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                    className="flex-1 min-w-0"
                  >
                    <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-widest mb-5 ${acc.border} ${acc.bg} ${acc.text}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${acc.dot}`} />
                      {step.tag}
                    </div>
                    <h3 className="text-3xl sm:text-4xl font-black text-foreground leading-tight tracking-tight mb-4">
                      {step.headline}
                    </h3>
                    <p className="text-base text-zinc-400 leading-relaxed max-w-md mb-8">
                      {step.sub}
                    </p>
                    {i < STEPS.length - 1 ? (
                      <motion.div
                        animate={{ y: [0, 6, 0] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                        className="flex items-center gap-2 text-xs text-zinc-700"
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="w-px h-4 bg-white/10 mx-auto" />
                          <ArrowRight className={`h-4 w-4 ${ACCENT[STEPS[i + 1].accent].text} rotate-90`} aria-hidden="true" />
                        </div>
                        <span className="text-zinc-600">then</span>
                      </motion.div>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.4 }}
                        className="flex items-center gap-3"
                      >
                        <div className="h-px flex-1 max-w-[48px] bg-white/10" />
                        <span className={`text-sm font-bold ${acc.text}`}>
                          From connected coding profile to structured offer, all in one place.
                        </span>
                      </motion.div>
                    )}
                  </motion.div>

                  {/* Visual side */}
                  <motion.div
                    initial={{ opacity: 0, x: isEven ? 30 : -30 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-100px" }}
                    transition={{ duration: 0.6, ease: "easeOut", delay: 0.1 }}
                    className="flex-1 w-full max-w-sm lg:max-w-none"
                  >
                    <div className="relative">
                      <div className={`absolute inset-0 rounded-3xl blur-3xl opacity-20 ${acc.bg}`} />
                      <div className="relative">{step.visual}</div>
                    </div>
                  </motion.div>
                </div>
              )
            })}
          </div>

          {/* Final outcome banner — exact original layout */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mt-12 rounded-3xl border border-white/8 bg-gradient-to-r from-violet-500/8 via-blue-500/5 to-emerald-500/8 p-8 text-center overflow-hidden relative"
          >
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_50%,rgba(139,92,246,0.08),transparent)]" />
            <div className="relative z-10">
              <h3 className="text-2xl font-black text-foreground mb-2">The entire hiring loop. Connected.</h3>
              <p className="text-zinc-500 text-sm max-w-md mx-auto mb-6">
                Connect platforms &rarr; Verified profile &rarr; College &amp; recruiter discovery &rarr; Structured offers.
                No fabricated metrics. Just authorized real data.
              </p>
              <div className="flex items-center justify-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-500/12 border border-violet-500/25 text-violet-400 text-xs font-bold">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
                  Verified skills
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-500/12 border border-blue-500/25 text-blue-400 text-xs font-bold">
                  <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse" />
                  Privacy by default
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 text-xs font-bold">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Real data only
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
