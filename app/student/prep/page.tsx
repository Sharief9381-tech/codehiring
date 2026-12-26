"use client"

import { useState, useEffect, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import {
  Brain, Code2, BookOpen, Building2, ChevronRight, ArrowLeft,
  Play, Trophy, Target, CheckCircle2, XCircle, Timer, Loader2,
  BarChart3, Zap, AlertCircle, RotateCcw, Star, TrendingUp,
  FileText, Cpu, Users, Award, ChevronDown, ChevronUp, Flag,
  ExternalLink, Sparkles, MessageCircle,
} from "lucide-react"
import { HiringReport } from "@/frontend/components/student/hiring-report"
import { ProctoredShell, type ViolationLog } from "@/frontend/components/student/proctor"
import { AssessmentLeaderboard } from "@/frontend/components/student/assessment-history"
import { ALL_COMPANIES } from "@/backend/lib/companies-data"
import { SmartResume } from "@/frontend/components/student/smart-resume"
import { VoiceCoach } from "@/frontend/components/student/voice-coach"
import { CommunicationVoiceModel } from "@/frontend/components/student/communication-voice-model"
import { VoiceConversation } from "@/frontend/components/student/voice-conversation"

// Full problem editor — loaded dynamically to avoid SSR issues
const ProblemEditor = dynamic(
  () => import("@/frontend/components/student/problem-editor"),
  { ssr: false, loading: () => (
    <div className="h-screen flex items-center justify-center" style={{ background: "#0d1117", color: "#8b949e", fontSize: 14 }}>
      Loading editor...
    </div>
  )}
)

// --- Types --------------------------------------------------------------------
type Path = "aptitude" | "coding" | "cs" | "company" | "communication"

interface MCQ { id: number; question: string; options: string[]; correct: number; explanation: string; topic: string; passage?: string }
interface CodingQ { id: number; title: string; difficulty: string; statement: string; constraints: string; example: { input: string; output: string; explanation: string }; hints: string[]; topic: string }

// --- Company data -------------------------------------------------------------
const COMPANIES = [
  { id:"tcs",       name:"TCS",          abbr:"TC", color:"#7c3aed", logo:"🔷", duration:75,  questions:60, difficulty:"Medium",    sections:["quantitative","advanced-aptitude","advanced-coding"], desc:"TCS NQT - National Qualifier Test",      category:"Service",    roles:["Systems Engineer","Developer","Analyst"] },
  { id:"infosys",   name:"Infosys",       abbr:"IN", color:"#059669", logo:"🟢", duration:95,  questions:65, difficulty:"Medium",    sections:["quantitative","logical","verbal","coding"], desc:"InfyTQ Certification Test",              category:"Service",    roles:["Systems Engineer","Technology Analyst"] },
  { id:"wipro",     name:"Wipro",         abbr:"WI", color:"#0284c7", logo:"🔵", duration:60,  questions:55, difficulty:"Easy",      sections:["quantitative","logical","verbal","coding"], desc:"Wipro NLTH Online Test",                 category:"Service",    roles:["Project Engineer","Software Developer"] },
  { id:"cognizant", name:"Cognizant",     abbr:"CG", color:"#0891b2", logo:"🔹", duration:70,  questions:55, difficulty:"Easy",      sections:["quantitative","logical","verbal","coding"], desc:"Cognizant GenC Elevate",                 category:"Service",    roles:["Programmer Analyst","GenC Developer"] },
  { id:"capgemini", name:"Capgemini",     abbr:"CA", color:"#0369a1", logo:"🔷", duration:75,  questions:60, difficulty:"Medium",    sections:["quantitative","logical","verbal","coding"], desc:"Capgemini Technical Assessment",         category:"Service",    roles:["Software Engineer","Associate Consultant"] },
  { id:"accenture", name:"Accenture",     abbr:"AC", color:"#a21caf", logo:"🟣", duration:90,  questions:90, difficulty:"Medium",    sections:["quantitative","logical","verbal","coding"], desc:"Accenture Cognitive & Technical",        category:"Service",    roles:["Associate Software Engineer","Analyst"] },
  { id:"hcl",       name:"HCL",           abbr:"HC", color:"#16a34a", logo:"🟩", duration:60,  questions:50, difficulty:"Easy",      sections:["quantitative","logical","verbal","coding"], desc:"HCL Graduate Engineer Trainee",          category:"Service",    roles:["Graduate Engineer Trainee","Developer"] },
  { id:"tech-mahindra", name:"Tech Mahindra", abbr:"TM", color:"#dc2626", logo:"🔴", duration:60, questions:50, difficulty:"Easy", sections:["quantitative","logical","verbal","coding"], desc:"Tech Mahindra SmartHire",               category:"Service",    roles:["Software Engineer","Associate Engineer"] },
  { id:"deloitte",  name:"Deloitte",      abbr:"DE", color:"#15803d", logo:"🟢", duration:80,  questions:50, difficulty:"Medium",    sections:["quantitative","logical","verbal"],          desc:"Deloitte Campus Hiring Test",            category:"Consulting", roles:["Analyst","Consultant","Technology Analyst"] },
  { id:"pwc",       name:"PwC",           abbr:"PW", color:"#d97706", logo:"🟠", duration:70,  questions:45, difficulty:"Medium",    sections:["quantitative","logical","verbal"],          desc:"PwC Campus Assessment",                  category:"Consulting", roles:["Associate","Technology Analyst"] },
  { id:"kpmg",      name:"KPMG",          abbr:"KP", color:"#1d4ed8", logo:"🔵", duration:75,  questions:50, difficulty:"Medium",    sections:["quantitative","logical","verbal"],          desc:"KPMG Graduate Hiring",                   category:"Consulting", roles:["Associate","Analyst"] },
  { id:"ey",        name:"EY",            abbr:"EY", color:"#f59e0b", logo:"🟡", duration:70,  questions:45, difficulty:"Medium",    sections:["quantitative","logical","verbal"],          desc:"EY Campus Assessment",                   category:"Consulting", roles:["Associate","Consultant"] },
  { id:"amazon",    name:"Amazon",        abbr:"AZ", color:"#f59e0b", logo:"📦", duration:90,  questions:2,  difficulty:"Hard",      sections:["coding","logical"],                        desc:"Amazon Online Assessment (OA)",          category:"Product",    roles:["SDE-1","Software Engineer","SDE Intern"] },
  { id:"microsoft", name:"Microsoft",     abbr:"MS", color:"#3b82f6", logo:"🪟", duration:90,  questions:3,  difficulty:"Hard",      sections:["coding","logical"],                        desc:"Microsoft OA + Coding Rounds",           category:"Product",    roles:["SDE","Software Engineer","PM"] },
  { id:"google",    name:"Google",        abbr:"GO", color:"#ef4444", logo:"🔍", duration:60,  questions:2,  difficulty:"Very Hard", sections:["coding"],                                  desc:"Google Coding Screen",                   category:"Product",    roles:["SWE","L3 Engineer"] },
  { id:"adobe",     name:"Adobe",         abbr:"AD", color:"#ef4444", logo:"📐", duration:75,  questions:3,  difficulty:"Hard",      sections:["coding","logical"],                        desc:"Adobe Online Assessment",                category:"Product",    roles:["MTS","Software Engineer"] },
  { id:"oracle",    name:"Oracle",        abbr:"OR", color:"#dc2626", logo:"🔴", duration:90,  questions:3,  difficulty:"Hard",      sections:["coding","quantitative"],                   desc:"Oracle OA - DSA + Aptitude",             category:"Product",    roles:["Applications Engineer","Software Engineer"] },
  { id:"atlassian", name:"Atlassian",     abbr:"AT", color:"#0052cc", logo:"⚡", duration:75,  questions:3,  difficulty:"Hard",      sections:["coding","logical"],                        desc:"Atlassian Coding Assessment",            category:"Product",    roles:["Software Engineer","Developer"] },
  { id:"salesforce",name:"Salesforce",    abbr:"SF", color:"#00a1e0", logo:"☁️", duration:70,  questions:3,  difficulty:"Hard",      sections:["coding","logical"],                        desc:"Salesforce OA",                          category:"Product",    roles:["Associate MTS","Software Engineer"] },
  { id:"qualcomm",  name:"Qualcomm",      abbr:"QC", color:"#3253dc", logo:"📡", duration:90,  questions:3,  difficulty:"Hard",      sections:["coding","quantitative"],                   desc:"Qualcomm Coding + Technical",            category:"Product",    roles:["Engineer","Software Engineer"] },
]

const SECTION_LABELS: Record<string, string> = {
  quantitative:      "Quantitative Aptitude",
  "advanced-aptitude": "Advanced Aptitude",
  verbal:            "Verbal Ability",
  "basic-coding":    "Basic Coding",
  "advanced-coding": "Advanced Coding",
  // legacy aliases
  logical: "Logical Reasoning",
  coding:  "Coding",
}

const SECTION_QTY: Record<string, number> = {
  quantitative:      15,
  "advanced-aptitude": 12,
  verbal:            10,
  "basic-coding":    1,
  "advanced-coding": 1,
  // legacy
  logical: 12,
  coding:  2,
}

// Company-specific overrides for section question counts
const COMPANY_SECTION_QTY: Record<string, Record<string, number>> = {
  tcs:       { "advanced-coding": 3 },
  infosys:   { "advanced-coding": 2 },
  wipro:     { "advanced-coding": 2 },
  cognizant: { "advanced-coding": 2 },
  hcl:       { "basic-coding": 5, "advanced-coding": 1 },
  amazon:    { "basic-coding": 1, "advanced-coding": 1 },
  google:    { "advanced-coding": 2 },
  microsoft: { "advanced-coding": 2 },
}

// Section type: determines which component handles it
function isCodingSection(sectionKey: string): boolean {
  return sectionKey === "basic-coding" || sectionKey === "advanced-coding" || sectionKey === "coding"
}

// Clean assessment example input/output → plain stdin numbers
// Converts "nums=[2,7,11,15], target=9" → "2 7 11 15\n9"
// Converts "[0,1]" → "0 1"
function cleanStdin(raw: string): string {
  if (!raw) return ""
  // If it's already plain (just numbers/spaces/newlines) return as-is
  if (/^[\d\s\-+.]+$/.test(raw.trim())) return raw.trim()
  // Extract all numbers from the string in order
  const parts: string[] = []
  // Match named args like nums=[2,7,11,15], target=9 → split by comma-space at top level
  // Strategy: find all [...] arrays and standalone numbers
  const arrayMatches = raw.match(/\[([^\]]*)\]/g)
  const remainder = raw.replace(/\[([^\]]*)\]/g, "")
  if (arrayMatches) {
    for (const arr of arrayMatches) {
      const nums = arr.replace(/[\[\]]/g, "").split(",").map(s => s.trim()).filter(Boolean)
      parts.push(nums.join(" "))
    }
  }
  // Extract remaining standalone numbers (e.g. target=9 → 9)
  const standalones = remainder.match(/-?\d+(\.\d+)?/g)
  if (standalones) parts.push(...standalones)
  return parts.join("\n").trim() || raw.trim()
}

// --- Aptitude topics ----------------------------------------------------------
const APT_TOPICS = [
  { id: "number-system",   name: "Number System",              icon: "#" },
  { id: "simplification",  name: "Simplification",             icon: "=" },
  { id: "percentages",     name: "Percentages",                icon: "%" },
  { id: "profit-loss",     name: "Profit & Loss",              icon: "₹" },
  { id: "si-ci",           name: "Simple & Compound Interest", icon: "%" },
  { id: "ratio-prop",      name: "Ratio & Proportion",         icon: "∶" },
  { id: "averages",        name: "Averages",                   icon: "x̄" },
  { id: "mixture",         name: "Mixture & Alligation",       icon: "⚗" },
  { id: "time-work",       name: "Time & Work",                icon: "⚙" },
  { id: "pipes-cisterns",  name: "Pipes & Cisterns",           icon: "🚰" },
  { id: "boats-streams",   name: "Boats & Streams",            icon: "⛵" },
  { id: "ages",            name: "Problems on Ages",           icon: "🎂" },
  { id: "mensuration",     name: "Mensuration",                icon: "📐" },
  { id: "geometry",        name: "Geometry",                   icon: "📏" },
  { id: "algebra",         name: "Algebra",                    icon: "𝑥" },
  { id: "coord-geo",       name: "Coordinate Geometry",        icon: "📈" },
  { id: "permcomb",        name: "Permutation & Combination",  icon: "∑" },
  { id: "probability",     name: "Probability",                icon: "🎲" },
  { id: "data-interp",     name: "Data Interpretation",        icon: "📊" },
  { id: "data-suff",       name: "Data Sufficiency",           icon: "✅" },
  { id: "quad-eq",         name: "Quadratic Equations",        icon: "²" },
  { id: "num-series",      name: "Number Series",              icon: "🔢" },
  { id: "quantity-comp",   name: "Quantity Comparison",        icon: "⚖️" },
  // Logical Reasoning topics (served from QUANTITATIVE_BANK)
  { id: "coding-decoding",       name: "Coding-Decoding",              icon: "🔐" },
  { id: "blood-relations",       name: "Blood Relations",              icon: "🩸" },
  { id: "direction-sense",       name: "Direction Sense",              icon: "🧭" },
  { id: "ranking-ordering",      name: "Ranking & Ordering",           icon: "🏆" },
  { id: "syllogism",             name: "Syllogism",                    icon: "🔗" },
  { id: "seating-arrangement",   name: "Seating Arrangement",          icon: "💺" },
  { id: "puzzles",               name: "Puzzles",                      icon: "🧩" },
  { id: "inequality",            name: "Inequality",                   icon: "≠" },
  { id: "input-output",          name: "Input-Output",                 icon: "⇄" },
  { id: "data-sufficiency",      name: "Data Sufficiency (Logical)",   icon: "📋" },
  { id: "statement-assumptions", name: "Statement & Assumptions",      icon: "💭" },
  { id: "cause-effect",          name: "Cause & Effect",               icon: "⚡" },
  { id: "assertion-reasoning",   name: "Assertion & Reasoning",        icon: "🎯" },
  { id: "analogy",               name: "Analogy",                      icon: "🔁" },
  { id: "classification",        name: "Classification",               icon: "🗂️" },
  { id: "course-of-action",      name: "Course of Action",             icon: "📌" },
  { id: "mirror-water-images",   name: "Mirror & Water Images",        icon: "🪞" },
  { id: "paper-folding",         name: "Paper Folding & Cutting",      icon: "✂️" },
  { id: "cubes-dice",            name: "Cubes & Dice",                 icon: "🎲" },
  { id: "calendar-clock",        name: "Calendar & Clock",             icon: "🗓️" },
  { id: "venn-diagrams",         name: "Venn Diagrams",                icon: "🔵" },
  // Verbal Ability topics (served from COMMUNICATION_BANK)
  { id: "reading-comprehension", name: "Reading Comprehension",  icon: "📰" },
  { id: "vocabulary",            name: "Vocabulary",              icon: "🔤" },
  { id: "grammar",               name: "Grammar",                 icon: "📖" },
  { id: "para-jumbles",          name: "Para Jumbles",            icon: "🔀" },
  { id: "cloze-test",            name: "Cloze Test",              icon: "📝" },
  { id: "idioms-phrases",        name: "Idioms & Phrases",        icon: "💬" },
  { id: "sentence-improvement",  name: "Sentence Improvement",    icon: "✏️" },
  { id: "active-passive",        name: "Active & Passive Voice",  icon: "🔄" },
  { id: "direct-indirect",       name: "Direct & Indirect Speech",icon: "📢" },
]

// --- Aptitude category groups ------------------------------------------------
const APT_CATEGORIES = [
  {
    id: "quantitative",
    name: "Quantitative Aptitude",
    icon: "🔢",
    color: "#f59e0b",
    desc: "Master arithmetic, algebra, geometry and number problems essential for every placement test.",
    subtitle: "Arithmetic · Algebra · Geometry",
    tags: ["Number System", "Percentages", "Time & Work", "Profit & Loss"],
    extraCount: 17,
    exerciseCount: "2,300+ questions",
    topicIds: ["number-system","simplification","percentages","profit-loss","si-ci","ratio-prop","averages","mixture","time-work","pipes-cisterns","boats-streams","ages","mensuration","geometry","algebra","coord-geo","permcomb","probability","quad-eq","quantity-comp","num-series"],
  },
  {
    id: "logical",
    name: "Logical Reasoning",
    icon: "🧠",
    color: "#8b5cf6",
    desc: "Sharpen your reasoning with Coding-Decoding, Blood Relations, Syllogism, Seating Arrangement and more.",
    subtitle: "Puzzles · Syllogism · Series",
    tags: ["Coding-Decoding", "Seating Arrangement", "Syllogism", "Venn Diagrams"],
    extraCount: 17,
    exerciseCount: "2,000+ questions",
    topicIds: ["coding-decoding","blood-relations","direction-sense","ranking-ordering","syllogism","seating-arrangement","puzzles","inequality","input-output","data-sufficiency","statement-assumptions","cause-effect","assertion-reasoning","analogy","classification","course-of-action","mirror-water-images","paper-folding","cubes-dice","calendar-clock","venn-diagrams"],
  },
  {
    id: "data-interpretation",
    name: "Communication",
    icon: "🎤",
    color: "#10b981",
    desc: "Master written English and spoken communication — grammar, vocabulary, reading comprehension, sentence skills, and AI voice practice for HR & GD rounds.",
    subtitle: "Written · Spoken · AI Voice Coach",
    tags: ["Direct & Indirect Speech", "Active & Passive Voice", "Sentence Improvement", "Idioms & Phrases"],
    extraCount: 6,
    exerciseCount: "900 questions · Voice Coach",
    topicIds: ["reading-comprehension","vocabulary","grammar","para-jumbles","cloze-test","idioms-phrases","sentence-improvement","active-passive","direct-indirect"],
  },
]

// --- CS topics ----------------------------------------------------------------
const CS_TOPICS = [
  { id: "os",   name: "Operating Systems",   icon: "💻", color: "#8b5cf6" },
  { id: "cn",   name: "Computer Networks",   icon: "🌐", color: "#06b6d4" },
  { id: "oops", name: "OOP Concepts",        icon: "🧩", color: "#f59e0b" },
  { id: "java", name: "Java",                icon: "☕", color: "#ef4444" },
  { id: "sql",  name: "SQL",                 icon: "🔍", color: "#10b981" },
]

// --- Communication topics -----------------------------------------------------
const COMM_TOPICS = [
  { id: "reading-comprehension", name: "Reading Comprehension",    icon: "📰", color: "#f97316" },
  { id: "vocabulary",            name: "Vocabulary",               icon: "🔤", color: "#14b8a6" },
  { id: "grammar",               name: "Grammar",                  icon: "📖", color: "#3b82f6" },
  { id: "para-jumbles",          name: "Para Jumbles",             icon: "🔀", color: "#a855f7" },
  { id: "cloze-test",            name: "Cloze Test",               icon: "📝", color: "#ef4444" },
  { id: "idioms-phrases",        name: "Idioms & Phrases",         icon: "💬", color: "#f59e0b" },
  { id: "sentence-improvement",  name: "Sentence Improvement",     icon: "✏️", color: "#8b5cf6" },
  { id: "active-passive",        name: "Active & Passive Voice",   icon: "🔄", color: "#06b6d4" },
  { id: "direct-indirect",       name: "Direct & Indirect Speech", icon: "📢", color: "#10b981" },
]

// --- DSA topics ---------------------------------------------------------------
const DSA_TOPICS = [
  { id: "arrays",       name: "Arrays",        color: "#6366f1" },
  { id: "strings",      name: "Strings",       color: "#8b5cf6" },
  { id: "linked-lists", name: "Linked Lists",  color: "#ec4899" },
  { id: "trees",        name: "Trees",         color: "#10b981" },
  { id: "graphs",       name: "Graphs",        color: "#f59e0b" },
  { id: "dp",           name: "Dynamic Programming", color: "#ef4444" },
  { id: "sorting",      name: "Sorting",       color: "#06b6d4" },
  { id: "recursion",    name: "Recursion",     color: "#84cc16" },
]

// --- Shared components --------------------------------------------------------
function PathCard({ icon, label, desc, color, onClick, badge }: {
  icon: React.ReactNode; label: string; desc: string; color: string; onClick: () => void; badge?: string
}) {
  return (
    <button onClick={onClick}
      className="group relative w-full rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 p-6 text-left transition-all hover:scale-[1.02] hover:shadow-xl"
      style={{ borderColor: `${color}30` }}>
      {badge && (
        <span className="absolute top-3 right-3 text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={{ background: `${color}20`, color }}>
          {badge}
        </span>
      )}
      <div className="flex h-12 w-12 items-center justify-center rounded-xl mb-4"
        style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
        <span style={{ color }}>{icon}</span>
      </div>
      <p className="font-bold text-lg text-foreground mb-1">{label}</p>
      <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
      <div className="flex items-center gap-1 mt-4 text-sm font-semibold" style={{ color }}>
        Start <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
      </div>
    </button>
  )
}

function ProgressBar({ value, color = "#7c3aed" }: { value: number; color?: string }) {
  return (
    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value}%`, background: color }} />
    </div>
  )
}

function ScoreBadge({ score }: { score: number }) {
  const color = score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444"
  const label = score >= 80 ? "Excellent" : score >= 60 ? "Good" : "Needs Work"
  return (
    <div className="text-center">
      <p className="text-6xl font-black tabular-nums" style={{ color }}>{score}%</p>
      <span className="inline-block mt-2 px-3 py-1 rounded-full text-sm font-semibold"
        style={{ background: `${color}20`, color }}>{label}</span>
    </div>
  )
}

// --- MCQ Quiz component -------------------------------------------------------
function MCQQuiz({ questions, onComplete }: { questions: MCQ[]; onComplete: (score: number, answers: number[], qs: MCQ[]) => void }) {
  const [cur, setCur] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [answers, setAnswers] = useState<number[]>([])

  const q = questions[cur]

  const choose = (i: number) => setSelected(i)

  const next = () => {
    if (selected === null) return
    const newAnswers = [...answers, selected]
    if (cur + 1 < questions.length) {
      setAnswers(newAnswers)
      setCur(c => c + 1)
      setSelected(null)
    } else {
      const correct = newAnswers.filter((a, i) => a === questions[i].correct).length
      const score = Math.round((correct / questions.length) * 100)
      onComplete(score, newAnswers, questions)
    }
  }

  return (
    <div className="space-y-5">
      {/* Progress */}
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Question {cur + 1} of {questions.length}</span>
        <div className="flex items-center gap-2">
          {(q as any).difficulty && (() => {
            const d = (q as any).difficulty as string
            const dColor = d === "Easy" ? "#10b981" : d === "Medium" ? "#f59e0b" : "#ef4444"
            return (
              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                style={{ background: `${dColor}15`, color: dColor, border: `1px solid ${dColor}40` }}>
                {d}
              </span>
            )
          })()}
          <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-violet-500/15 text-violet-500">
            {q.topic}
          </span>
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10">
        <div className="h-full rounded-full transition-all" style={{ width: `${((cur + 1) / questions.length) * 100}%`, background: "linear-gradient(90deg,#7c3aed,#6366f1)" }} />
      </div>

      {/* Passage — shown for Reading Comprehension questions */}
      {q.passage && (
        <div className="rounded-xl p-4 border border-orange-500/25 bg-orange-500/5">
          <p className="text-[10px] font-bold uppercase tracking-wider mb-2 text-orange-500">📄 Read the Passage</p>
          <div className="max-h-48 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin" }}>
            <p className="text-sm leading-relaxed text-foreground">{q.passage}</p>
          </div>
        </div>
      )}

      {/* Question */}
      <div className="rounded-xl p-5 bg-card border border-border">
        <p className="text-base font-medium leading-relaxed text-foreground">{q.question}</p>
      </div>

      {/* Options — no correct/wrong shown during the test */}
      <div className="space-y-2.5">
        {q.options.map((opt, i) => (
          <button key={i} onClick={() => choose(i)}
            className="w-full flex items-center gap-3 p-4 rounded-xl transition-all text-left bg-card border border-border hover:border-violet-500/40"
            style={selected === i
              ? { borderColor: "#7c3aed", background: "#4c1d95", color: "#ffffff" }
              : {}}
            onMouseEnter={e => { if (selected !== i) e.currentTarget.style.borderColor = "rgba(124,58,237,0.4)" }}
            onMouseLeave={e => { if (selected !== i) e.currentTarget.style.borderColor = "" }}>
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors ${selected === i ? "bg-violet-400 text-white" : "bg-muted text-muted-foreground"}`}>
              {["A", "B", "C", "D"][i]}
            </span>
            <span className="text-sm font-medium" style={selected === i ? { color: "#ffffff" } : {}}>{opt}</span>
          </button>
        ))}
      </div>

      {/* Next / Finish — no submit step, just move forward */}
      <button onClick={next} disabled={selected === null}
        className="w-full h-11 rounded-xl font-semibold text-white disabled:opacity-40 transition-all flex items-center justify-center gap-2"
        style={{ background: "linear-gradient(135deg,#7c3aed,#6366f1)" }}>
        {cur + 1 === questions.length ? "Finish & See Results" : "Next Question"}
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  )
}

// --- Coding Question component ------------------------------------------------
function CodingQuestion({ q, index, total, onNext }: { q: CodingQ; index: number; total: number; onNext: () => void }) {
  const [code, setCode] = useState(`// ${q.title}\n// Write your solution here\n\nfunction solution() {\n  \n}`)
  const [showHint, setShowHint] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const diffColor = q.difficulty === "Easy" ? "#10b981" : q.difficulty === "Medium" ? "#f59e0b" : "#ef4444"

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">Problem {index + 1} of {total}</span>
        <span className="text-xs px-2 py-0.5 rounded-full font-semibold" style={{ background: `${diffColor}20`, color: diffColor }}>
          {q.difficulty}
        </span>
      </div>

      <div className="rounded-xl border border-border bg-card/50 p-5 space-y-3">
        <h3 className="font-bold text-foreground">{q.title}</h3>
        <p className="text-sm text-muted-foreground leading-relaxed">{q.statement}</p>
        {q.constraints && (
          <p className="text-xs text-muted-foreground font-mono bg-muted/30 rounded px-3 py-1.5">Constraints: {q.constraints}</p>
        )}
        {q.example && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-muted/30 p-3">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Input</p>
              <p className="text-xs font-mono text-foreground">{q.example.input ?? "-"}</p>
            </div>
            <div className="rounded-lg bg-muted/30 p-3">
              <p className="text-xs font-semibold text-muted-foreground mb-1">Output</p>
              <p className="text-xs font-mono text-foreground">{q.example.output ?? "-"}</p>
            </div>
          </div>
        )}
        {q.example?.explanation && (
          <p className="text-xs text-muted-foreground">Explanation: {q.example.explanation}</p>
        )}
      </div>

      {/* Code editor */}
      <div className="rounded-xl overflow-hidden border border-border">
        <div className="flex items-center justify-between px-4 py-2 bg-black/40 border-b border-border">
          <span className="text-xs text-emerald-400 font-mono">solution.js</span>
          <span className="text-xs text-muted-foreground">{q.topic}</span>
        </div>
        <textarea
          value={code}
          onChange={e => setCode(e.target.value)}
          className="w-full bg-black/60 text-emerald-300 font-mono text-sm p-4 resize-none focus:outline-none"
          rows={10}
          spellCheck={false}
        />
      </div>

      {/* Hints */}
      {q.hints?.length > 0 && (
        <button onClick={() => setShowHint(!showHint)}
          className="flex items-center gap-2 text-sm text-amber-400 hover:text-amber-300 transition-colors">
          {showHint ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          {showHint ? "Hide hints" : "Show hints"}
        </button>
      )}
      {showHint && q.hints && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-1">
          {q.hints.map((h, i) => <p key={i} className="text-sm text-amber-300">! {h}</p>)}
        </div>
      )}

      {submitted ? (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto mb-2" />
          <p className="font-semibold text-emerald-400">Submitted!</p>
          <button onClick={onNext}
            className="mt-3 px-6 py-2 rounded-xl font-semibold text-white text-sm"
            style={{ background: "linear-gradient(135deg,#7c3aed,#6366f1)" }}>
            {index + 1 === total ? "See Results" : "Next Problem"}
          </button>
        </div>
      ) : (
        <div className="flex gap-3">
          <button className="flex-1 h-11 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all flex items-center justify-center gap-2">
            <Play className="h-4 w-4" /> Run Code
          </button>
          <button onClick={() => { setSubmitted(true) }}
            className="flex-1 h-11 rounded-xl font-semibold text-white text-sm flex items-center justify-center gap-2"
            style={{ background: "linear-gradient(135deg,#7c3aed,#6366f1)" }}>
            Submit <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}

// --- Results screen -----------------------------------------------------------
function Results({ score, answers, questions, company, section, onRetry, onBack }: {
  score: number; answers: number[]; questions: MCQ[]; company: any; section: string;
  onRetry: () => void; onBack: () => void
}) {
  const correct = answers.filter((a, i) => a === questions[i]?.correct).length
  const color = score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444"
  const topicMap: Record<string, { correct: number; total: number }> = {}
  questions.forEach((q, i) => {
    if (!topicMap[q.topic]) topicMap[q.topic] = { correct: 0, total: 0 }
    topicMap[q.topic].total++
    if (answers[i] === q.correct) topicMap[q.topic].correct++
  })
  const weak = Object.entries(topicMap).filter(([, v]) => v.correct / v.total < 0.6).map(([k]) => k)

  return (
    <div className="space-y-6 max-w-xl mx-auto">
      <ScoreBadge score={score} />

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Correct", value: correct, color: "#10b981" },
          { label: "Wrong", value: questions.length - correct, color: "#ef4444" },
          { label: "Total", value: questions.length, color: "#6366f1" },
        ].map(s => (
          <div key={s.label} className="rounded-xl border border-border bg-card/40 p-4 text-center">
            <p className="text-2xl font-black" style={{ color: s.color }}>{s.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Topic-wise breakdown */}
      <div className="rounded-xl border border-border bg-card/40 p-5">
        <p className="text-sm font-semibold text-foreground mb-4">Topic Breakdown</p>
        <div className="space-y-3">
          {Object.entries(topicMap).map(([topic, v]) => {
            const pct = Math.round((v.correct / v.total) * 100)
            const c = pct >= 80 ? "#10b981" : pct >= 60 ? "#f59e0b" : "#ef4444"
            return (
              <div key={topic}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-muted-foreground">{topic}</span>
                  <span className="font-semibold" style={{ color: c }}>{pct}%</span>
                </div>
                <ProgressBar value={pct} color={c} />
              </div>
            )
          })}
        </div>
      </div>

      {/* AI recommendations */}
      {weak.length > 0 && (
        <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-5">
          <div className="flex items-center gap-2 mb-3">
            <Cpu className="h-4 w-4 text-violet-400" />
            <p className="text-sm font-semibold text-foreground">AI Recommended Topics</p>
          </div>
          <p className="text-xs text-muted-foreground mb-3">Focus on these to improve your {company.name} score:</p>
          <div className="flex flex-wrap gap-2">
            {weak.map(t => (
              <span key={t} className="text-xs px-3 py-1 rounded-full border border-violet-500/30 text-violet-300 bg-violet-500/10">
                📚 {t}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Review answers */}
      <div className="space-y-3">
        <p className="text-sm font-semibold text-foreground">Review Answers</p>
        {questions.map((q, i) => {
          const ok = answers[i] === q.correct
          return (
            <div key={q.id} className={`rounded-xl border p-4 ${ok ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5"}`}>
              <div className="flex items-start gap-3">
                {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" /> : <XCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground font-medium">{q.question}</p>
                  {!ok && <p className="text-xs text-emerald-400 mt-1">Correct: {q.options[q.correct]}</p>}
                  <p className="text-xs text-muted-foreground mt-1">{q.explanation}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex gap-3">
        <button onClick={onRetry}
          className="flex-1 h-11 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all flex items-center justify-center gap-2">
          <RotateCcw className="h-4 w-4" /> Retry
        </button>
        <button onClick={onBack}
          className="flex-1 h-11 rounded-xl font-semibold text-white text-sm flex items-center justify-center gap-2"
          style={{ background: "linear-gradient(135deg,#7c3aed,#6366f1)" }}>
          Back to Assessments
        </button>
      </div>
    </div>
  )
}

// --- Company Assessment flow --------------------------------------------------
type AssessStage = "info" | "roadmap" | "instructions" | "section" | "results" | "coding" | "report"

interface LiveSectionPattern {
  id: string; name: string; questions: number; timeMinutes: number
  difficulty: string; topics: string[]; isCoding: boolean
}
interface LivePattern {
  sections: LiveSectionPattern[]
  totalQuestions: number
  totalTime: number
  notes: string
  source: string
  fresh: boolean
}

function CompanyAssessment({ company, onBack }: { company: typeof ALL_COMPANIES[0]; onBack: () => void }) {
  const [stage, setStage] = useState<AssessStage>("info")
  const [curSection, setCurSection] = useState(0)
  const [sectionScores, setSectionScores] = useState<Record<string, number>>({})
  // Raw marks per section: { sectionKey: { correct: number; total: number } }
  const [sectionRaw, setSectionRaw] = useState<Record<string, { correct: number; total: number }>>({})
  const [questions, setQuestions] = useState<MCQ[]>([])
  const [codingQs, setCodingQs] = useState<CodingQ[]>([])
  const [codingIdx, setCodingIdx] = useState(0)
  const [loading, setLoading] = useState(false)
  const [answers, setAnswers] = useState<number[]>([])
  const [allQuestions, setAllQuestions] = useState<MCQ[]>([])
  const [allAnswers, setAllAnswers] = useState<number[]>([])

  // Live pattern from web search — overrides static company data
  const [livePattern, setLivePattern] = useState<LivePattern | null>(null)
  const [patternLoading, setPatternLoading] = useState(true)
  // Snapshot of pattern used for the current assessment — locked at startAssessment
  const patternSnapshot = useRef<LivePattern | null>(null)

  // Derived: use live pattern sections if available, else fall back to static
  const activeSections = livePattern?.sections?.map(s => s.id) ?? company.sections
  const activeDuration = livePattern?.totalTime ?? company.duration
  const activeQuestions = livePattern?.totalQuestions ?? company.questions

  const [timeLeft, setTimeLeft] = useState(activeDuration * 60)
  const [timeTaken, setTimeTaken] = useState(0)
  const [hiringReport, setHiringReport] = useState<any>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [violationLog, setViolationLog] = useState<ViolationLog>({ tabSwitches: 0, fullscreenExits: 0, copyAttempts: 0, pasteAttempts: 0, cameraViolations: 0 })
  const [proctorActive, setProctorActive] = useState(false)
  const [showLeaderboard, setShowLeaderboard] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Fetch live exam pattern when company is selected ──────────────────────
  useEffect(() => {
    setPatternLoading(true)
    fetch("/api/student/company-assessment-pattern", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company: company.id }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.pattern?.sections?.length > 0) {
          setLivePattern({
            sections:       data.pattern.sections,
            totalQuestions: data.pattern.totalQuestions,
            totalTime:      data.pattern.totalTime,
            notes:          data.pattern.notes ?? "",
            source:         data.source ?? "fallback",
            fresh:          data.fresh ?? false,
          })
          // Sync timer to live duration
          setTimeLeft((data.pattern.totalTime ?? company.duration) * 60)
        }
      })
      .catch(() => {})
      .finally(() => setPatternLoading(false))
  }, [company.id])

  const section = activeSections[curSection]
  const isCoding = isCodingSection(section)
  const totalScore = Object.values(sectionScores).length > 0
    ? Math.round(Object.values(sectionScores).reduce((a, b) => a + b, 0) / Object.values(sectionScores).length)
    : 0

  // Timer
  useEffect(() => {
    if (stage === "section" || stage === "coding") {
      timerRef.current = setInterval(() => {
        setTimeLeft(t => Math.max(0, t - 1))
        setTimeTaken(t => t + 1)
      }, 1000)
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [stage])

  const formatTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`

  const loadSection = async (sectionKey: string, patternOverride?: typeof livePattern) => {
    setLoading(true)
    const pattern = patternOverride ?? livePattern
    try {
      // Get question count, topics AND difficulty from live pattern
      const liveSection = pattern?.sections?.find(s => s.id === sectionKey)
      const liveCount      = liveSection?.questions
      const liveTopics     = liveSection?.topics?.length ? liveSection.topics : undefined
      const liveDifficulty = liveSection?.difficulty
      const count = liveCount ?? COMPANY_SECTION_QTY[company.id]?.[sectionKey] ?? SECTION_QTY[sectionKey] ?? 5
      const res = await fetch("/api/student/generate-assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company:    company.id,
          section:    sectionKey,
          count,
          ...(liveTopics     ? { topics:     liveTopics     } : {}),
          ...(liveDifficulty ? { difficulty: liveDifficulty } : {}),
        }),
      })
      const data = await res.json()
      if (isCodingSection(sectionKey)) {
        setCodingQs(data.questions ?? [])
        setCodingIdx(0)
        setStage("coding")
      } else {
        setQuestions(data.questions ?? [])
        setStage("section")
      }
    } catch {
      setStage("section")
    } finally { setLoading(false) }
  }

  const startAssessment = () => {
    // Snapshot the live pattern at start time — guarantees counts/duration
    // match exactly what was shown on the info screen
    const snapshot = livePattern
    patternSnapshot.current = snapshot
    const duration = snapshot?.totalTime ?? company.duration
    setCurSection(0)
    setSectionScores({})
    setSectionRaw({})
    setAllQuestions([])
    setAllAnswers([])
    setTimeLeft(duration * 60)
    setTimeTaken(0)
    setProctorActive(true)
    const firstSection = snapshot?.sections?.map(s => s.id)?.[0] ?? activeSections[0]
    loadSection(firstSection, snapshot)
  }

  const generateReport = async (finalScore: number, finalScores: Record<string, number>, qs: MCQ[], ans: number[], rawMarks?: Record<string, { correct: number; total: number }>) => {
    setProctorActive(false)
    setReportLoading(true)
    try {
      const nonCodingQs = qs.filter(q => q.options?.length > 0)
      const topicScores: Record<string, any> = {}
      nonCodingQs.forEach((q, i) => {
        if (!topicScores[q.topic]) topicScores[q.topic] = { correct: 0, total: 0 }
        topicScores[q.topic].total++
        if (ans[i] === q.correct) topicScores[q.topic].correct++
      })
      const topicPct: Record<string, number> = {}
      Object.entries(topicScores).forEach(([k, v]: any) => { topicPct[k] = Math.round((v.correct / v.total) * 100) })

      const res = await fetch("/api/student/hiring-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: company.id,
          companyName: company.name,
          targetRole: activeSections.includes("advanced-coding") || activeSections.includes("coding") ? "Software Developer" : "Systems Engineer",
          scores: { overall: finalScore, sections: finalScores },
          sectionRaw: rawMarks ?? sectionRaw,
          candidateRatings: {
            aptitude:       finalScores.quantitative    ?? finalScores["advanced-aptitude"] ?? finalScores.logical ?? 0,
            coding:         finalScores["advanced-coding"] ?? finalScores["basic-coding"] ?? finalScores.coding ?? 0,
            dsa:            finalScores["advanced-coding"] ?? finalScores.coding ?? 0,
            csFoundations:  finalScores.technical       ?? finalScores["advanced-aptitude"] ?? finalScores.logical ?? 0,
            // Only include communication if company actually has a verbal section
            ...(activeSections.includes("verbal") || activeSections.includes("communication")
              ? { communication: finalScores.verbal ?? finalScores.communication ?? 50 }
              : {}),
          },
          // Pass which sections were in the assessment so report AI knows what to include
          activeSections,
          violations: violationLog,
          timeStats: { totalTime: Math.round(timeTaken / 60), avgTimePerQ: qs.length > 0 ? Math.round(timeTaken / qs.length) : 60 },
          topicScores: topicPct,
          testHistory: [],
        }),
      })
      const data = await res.json()
      setHiringReport(data.report)

      // Save to assessment history
      try {
        await fetch("/api/student/assessment-history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            company: company.id,
            companyName: company.name,
            sections: activeSections,
            overallScore: finalScore,
            sectionScores: finalScores,
            timeTaken,
            violations: violationLog,
            readinessScore: data.report?.readinessScore ?? 0,
            selectionProbability: data.report?.selectionProbability?.overall ?? 0,
            verdict: data.report?.hrReport?.verdict ?? "",
          }),
        })
      } catch {}

      setStage("report")
    } catch {
      setStage("results")
    } finally { setReportLoading(false) }
  }

  const sectionDone = (score: number, ans: number[], qs: MCQ[]) => {
    // Track raw correct/total for this section
    const correct = ans.filter((a, i) => a === qs[i]?.correct).length
    const newRaw = { ...sectionRaw, [section]: { correct, total: qs.length } }
    setSectionRaw(newRaw)

    const newScores = { ...sectionScores, [section]: score }
    const newQs = [...allQuestions, ...qs]
    const newAnswers = [...allAnswers, ...ans]
    setSectionScores(newScores)
    setAllQuestions(newQs)
    setAllAnswers(newAnswers)

    const snap = patternSnapshot.current
    const snapSections = snap?.sections?.map(s => s.id) ?? activeSections
    const next = curSection + 1
    if (next < snapSections.length) {
      setCurSection(next)
      loadSection(snapSections[next], snap ?? undefined)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
      const nonCoding = newQs.filter(q => q.options?.length > 0)
      const nonAns = newAnswers.slice(0, nonCoding.length)
      const finalScore = nonCoding.length > 0
        ? Math.round(nonAns.filter((a, i) => a === nonCoding[i]?.correct).length / nonCoding.length * 100)
        : Math.round(Object.values(newScores).reduce((a, b) => a + b, 0) / Object.values(newScores).length)
      setAnswers(newAnswers)
      setQuestions(newQs)
      generateReport(finalScore, newScores, newQs, newAnswers, newRaw)
    }
  }

  const codingDone = () => {
    const snap = patternSnapshot.current
    const snapSections = snap?.sections?.map(s => s.id) ?? activeSections
    const next = curSection + 1

    // Calculate actual coding score based on problems attempted/submitted
    // Check localStorage for accepted code — if code saved = problem was submitted
    let solvedCount = 0
    const total = codingQs.length || 1
    codingQs.forEach(q => {
      const syntheticId = `prep-${(q.title ?? "problem").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}`
      // Check if any language has accepted code saved (means they submitted)
      const langs = ["Python", "JavaScript", "TypeScript", "Java", "C++", "C"]
      const attempted = langs.some(lang => {
        try { return !!localStorage.getItem(`accepted_code_${syntheticId}_${lang}`) } catch { return false }
      })
      if (attempted) solvedCount++
    })

    // Score = (solved / total) * 100, minimum 0 if nothing attempted
    const codingScore = total > 0 ? Math.round((solvedCount / total) * 100) : 0
    // Use the actual section key (could be "coding", "advanced-coding", or "basic-coding")
    const codingSectionKey = section
    const newRaw = { ...sectionRaw, [codingSectionKey]: { correct: solvedCount, total } }
    setSectionRaw(newRaw)
    const newScores = { ...sectionScores, [codingSectionKey]: codingScore }
    setSectionScores(newScores)
    if (next < snapSections.length) {
      setCurSection(next)
      loadSection(snapSections[next], snap ?? undefined)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
      const finalScore = Math.round(Object.values(newScores).reduce((a, b) => a + b, 0) / Object.values(newScores).length)
      generateReport(finalScore, newScores, allQuestions, allAnswers, newRaw)
    }
  }

  const roadmapReqs = [
    { label: "Quantitative", pct: activeSections.includes("quantitative") ? 65 : 0, topic: "Probability, Time & Work" },
    { label: "Logical Reasoning", pct: activeSections.includes("advanced-aptitude") || activeSections.includes("logical") ? 78 : 0, topic: "Syllogisms, Seating Arrangement" },
    { label: "Verbal Ability", pct: activeSections.includes("verbal") ? 72 : 0, topic: "Reading Comprehension" },
    { label: "Coding", pct: (activeSections.includes("coding") || activeSections.includes("basic-coding") || activeSections.includes("advanced-coding")) ? 55 : 0, topic: "Arrays, Strings, Basic DP" },
  ].filter(r => r.pct > 0)

  // -- INFO --
  if (stage === "info") return (
    <div className="max-w-xl mx-auto space-y-6">
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <div className="rounded-2xl border p-6 space-y-4" style={{ borderColor: `${company.color}30`, background: `${company.color}08` }}>
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl text-lg font-black text-white"
            style={{ background: company.color }}>
            {company.abbr}
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-foreground">{company.name}</h2>
            <p className="text-sm text-muted-foreground">{company.desc}</p>
          </div>
          {/* Live pattern badge */}
          {!patternLoading && (
            <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${livePattern?.fresh ? "bg-emerald-500/15 text-emerald-400" : "bg-amber-500/15 text-amber-400"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${livePattern?.fresh ? "bg-emerald-400" : "bg-amber-400"}`} />
              {livePattern?.fresh ? "Live Pattern" : "Cached Pattern"}
            </div>
          )}
          {patternLoading && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400">
              <Loader2 className="h-3 w-3 animate-spin" /> Fetching…
            </div>
          )}
        </div>

        {/* Stats row — uses live pattern data */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Duration", value: `${activeDuration} min`, icon: <Timer className="h-4 w-4" /> },
            { label: "Questions", value: activeQuestions, icon: <FileText className="h-4 w-4" /> },
            { label: "Difficulty", value: company.difficulty, icon: <Target className="h-4 w-4" /> },
          ].map(s => (
            <div key={s.label} className="rounded-xl border border-border bg-card/50 p-4 text-center">
              <div className="flex justify-center mb-1 text-muted-foreground">{s.icon}</div>
              <p className="font-bold text-foreground">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Live section breakdown */}
        <div>
          <p className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
            Sections
            {livePattern?.source === "web+ai" && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold">
                🌐 Live from Web
              </span>
            )}
          </p>
          {patternLoading ? (
            <div className="space-y-2">
              {[1,2,3].map(i => (
                <div key={i} className="h-12 rounded-xl bg-muted/20 animate-pulse" />
              ))}
            </div>
          ) : livePattern?.sections?.length ? (
            <div className="space-y-2">
              {livePattern.sections.map((s, i) => {
                const isCod = s.isCoding
                const dotColor = isCod ? "#6366f1" : "#10b981"
                return (
                  <div key={s.id} className="flex items-center gap-3 rounded-xl border border-border bg-card/40 px-4 py-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white"
                      style={{ background: company.color + "99" }}>{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{s.name}</p>
                      {s.topics?.length > 0 && (
                        <p className="text-[10px] text-muted-foreground truncate">{s.topics.slice(0, 4).join(" · ")}</p>
                      )}
                    </div>
                    <div className="shrink-0 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{s.questions}Q</span>
                      <span>{s.timeMinutes}m</span>
                      <span className="px-2 py-0.5 rounded-full font-medium"
                        style={{ background: `${dotColor}15`, color: dotColor }}>
                        {isCod ? "Coding" : s.difficulty}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {activeSections.map(s => (
                <span key={s} className="text-xs px-3 py-1 rounded-full border border-border bg-card/40 text-foreground font-medium">
                  {SECTION_LABELS[s] ?? s}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Notes from web */}
        {livePattern?.notes && (
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-300 leading-relaxed">{livePattern.notes}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setStage("roadmap")}
          className="h-12 rounded-xl border border-border bg-card/40 font-semibold text-sm text-foreground hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center justify-center gap-2">
          <TrendingUp className="h-4 w-4 text-primary" /> Prepare First
        </button>
        <button
          onClick={() => setStage("instructions")}
          disabled={patternLoading}
          className="h-12 rounded-xl font-semibold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
          style={{ background: `linear-gradient(135deg,${company.color},${company.color}cc)` }}>
          {patternLoading
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Fetching Pattern…</>
            : <><Play className="h-4 w-4" /> Start Assessment</>
          }
        </button>
      </div>
    </div>
  )

  // -- ROADMAP --
  if (stage === "roadmap") return (
    <div className="max-w-xl mx-auto space-y-5">
      <button onClick={() => setStage("info")} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6">
        <div className="flex items-center gap-3 mb-5">
          <Cpu className="h-5 w-5 text-primary" />
          <h3 className="font-bold text-foreground">AI Preparation Roadmap</h3>
          <span className="ml-auto text-xs text-muted-foreground">{company.name}</span>
        </div>
        <div className="space-y-4">
          {roadmapReqs.map(r => {
            const c = r.pct >= 75 ? "#10b981" : r.pct >= 60 ? "#f59e0b" : "#ef4444"
            return (
              <div key={r.label}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-medium text-foreground">{r.label}</span>
                  <span className="text-sm font-bold tabular-nums" style={{ color: c }}>{r.pct}%</span>
                </div>
                <ProgressBar value={r.pct} color={c} />
                <p className="text-xs text-muted-foreground mt-1">Recommended: {r.topic}</p>
              </div>
            )
          })}
        </div>
      </div>
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
        <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
          <Star className="h-4 w-4 text-amber-400" /> Recommended Study Plan
        </p>
        <div className="space-y-2">
          {["Week 1: Master Quantitative - focus on speed and accuracy", "Week 2: Logical Reasoning patterns - practice daily sets", "Week 3: Verbal & Coding - mock tests every alternate day", "Week 4: Full-length mocks - time yourself strictly"].map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
              <span className="text-amber-400 font-bold shrink-0">{i + 1}.</span> {s}
            </div>
          ))}
        </div>
      </div>
      <button onClick={() => setStage("instructions")}
        className="w-full h-12 rounded-xl font-semibold text-white flex items-center justify-center gap-2"
        style={{ background: `linear-gradient(135deg,${company.color},${company.color}cc)` }}>
        <Play className="h-4 w-4" /> I'm Ready - Start Assessment
      </button>
    </div>
  )

  // -- INSTRUCTIONS --
  if (stage === "instructions") return (
    <div className="max-w-xl mx-auto space-y-5">
      <h3 className="text-xl font-bold text-foreground">Assessment Instructions</h3>
      <div className="rounded-xl border border-border bg-card/40 p-5 space-y-3">
        {[
          `Total duration: ${activeDuration} minutes`,
          `${activeSections.length} sections - complete all in sequence`,
          "Each section has its own set of questions generated for you",
          "For MCQs: select your answer and click Next",
          "For Coding: write your solution and click Submit",
          "No going back to previous questions",
          "Timer runs continuously - manage your time",
        ].map((t, i) => (
          <div key={i} className="flex items-start gap-3 text-sm">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold mt-0.5">{i + 1}</span>
            <span className="text-muted-foreground">{t}</span>
          </div>
        ))}
      </div>
      {/* Section summary before starting */}
      <div className="rounded-xl border border-border bg-card/40 p-4 space-y-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Section Breakdown</p>
        {(livePattern?.sections ?? activeSections.map(id => ({ id, name: SECTION_LABELS[id] ?? id, questions: COMPANY_SECTION_QTY[company.id]?.[id] ?? SECTION_QTY[id] ?? 5, isCoding: isCodingSection(id) }))).map((s: any, i: number) => (
          <div key={s.id ?? i} className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <span className="h-5 w-5 flex items-center justify-center rounded-full text-[10px] font-black text-white shrink-0"
                style={{ background: company.color + "99" }}>{i + 1}</span>
              <span className="text-foreground font-medium">{s.name}</span>
            </div>
            <span className="text-muted-foreground text-xs">{s.questions}Q · {s.isCoding ? "Coding" : "MCQ"}</span>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 flex items-start gap-3">
        <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
        <p className="text-sm text-amber-300">
          Questions are AI-generated specifically for {company.name} pattern
          {livePattern?.fresh ? " using the latest 2025 exam data" : ""}. They simulate the real exam experience.
        </p>
      </div>
      {loading ? (
        <div className="flex items-center justify-center gap-3 py-8">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Generating your {company.name} assessment…</p>
        </div>
      ) : (
        <button onClick={startAssessment}
          className="w-full h-12 rounded-xl font-bold text-white flex items-center justify-center gap-2 text-base"
          style={{ background: `linear-gradient(135deg,${company.color},${company.color}cc)` }}>
          <Zap className="h-5 w-5" /> Start {company.name} Assessment
        </button>
      )}
    </div>
  )

  // -- LOADING SECTION --
  if (loading) {
    const content = (
      <div className="flex flex-col items-center justify-center min-h-screen gap-5">
        <div className="relative">
          <div className="h-14 w-14 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <Cpu className="absolute inset-0 m-auto h-6 w-6 text-primary" />
        </div>
        <div className="text-center">
          <p className="font-bold text-lg text-foreground">Generating {SECTION_LABELS[section]} Questions</p>
          <p className="text-sm text-muted-foreground mt-1">AI is creating {company.name}-pattern questions for you…</p>
        </div>
      </div>
    )
    return proctorActive ? (
      <ProctoredShell companyName={company.name} onViolation={setViolationLog} onAbort={() => { setProctorActive(false); setStage("info") }}>
        {content}
      </ProctoredShell>
    ) : content
  }

  // -- Exam top bar (shared between section & coding) --
  const ExamTopBar = () => (
    <div className="sticky top-0 z-10"
      style={{ background: "rgba(9,9,11,0.95)", backdropFilter: "blur(12px)", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
      <div className="max-w-3xl mx-auto px-4 md:px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-black text-white shrink-0"
            style={{ background: company.color }}>
            {company.abbr}
          </div>
          <div>
            <p className="text-xs" style={{ color: "#71717A" }}>{company.name} . Section {curSection + 1}/{(patternSnapshot.current?.sections?.length ?? activeSections.length)}</p>
            <p className="font-semibold text-sm" style={{ color: "#FAFAFA" }}>{SECTION_LABELS[section]}</p>
          </div>
        </div>
        {/* Section progress dots */}
        <div className="hidden sm:flex items-center gap-1.5">
          {(patternSnapshot.current?.sections?.map(s => s.id) ?? activeSections).map((s, i) => (
            <div key={s} className="h-2 rounded-full transition-all"
              style={{
                width: i === curSection ? 24 : 8,
                background: i <= curSection ? company.color : "rgba(255,255,255,0.12)",
              }} />
          ))}
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl"
          style={{ border: "1px solid rgba(255,255,255,0.08)", background: "rgba(24,24,27,0.6)" }}>
          <Timer className="h-4 w-4" style={{ color: "#a78bfa" }} />
          <span className="text-sm font-mono font-bold"
            style={{ color: timeLeft < 300 ? "#f87171" : "#FAFAFA" }}>
            {formatTime(timeLeft)}
          </span>
        </div>
      </div>
    </div>
  )

  // -- MCQ SECTION --
  if (stage === "section") {
    const content = (
      <div className="min-h-screen">
        <ExamTopBar />
        <div className="max-w-3xl mx-auto px-4 md:px-6 py-6">
          <MCQQuiz questions={questions} onComplete={sectionDone} />
        </div>
      </div>
    )
    return (
      <ProctoredShell companyName={company.name} onViolation={setViolationLog} onAbort={() => { setProctorActive(false); setStage("info") }}>
        {content}
      </ProctoredShell>
    )
  }

  // -- CODING SECTION — uses the full ProblemEditor for every coding question --
  if (stage === "coding") {
    const q = codingQs[codingIdx]
    const isLast = codingIdx + 1 >= codingQs.length

    // Store AI question into sessionStorage so ProblemEditor can read it
    const syntheticId = `prep-${company.id}-${curSection}-q${codingIdx}`
    if (q) {
      try {
        // Build inputFormat / outputFormat from the example if not provided by AI
        const exIn  = q.example?.input  ?? ""
        const exOut = q.example?.output ?? ""
        const exExp = q.example?.explanation ?? ""

        // Derive a readable inputFormat hint from the example input
        const derivedInputFormat = exIn
          ? `Read input as described in the problem. Example input: ${exIn}`
          : "Read input from stdin as described in the problem statement."
        const derivedOutputFormat = exOut
          ? `Print the result. Example output: ${exOut}`
          : "Print the answer on a single line."

        const problemData = {
          title:        q.title,
          difficulty:   q.difficulty,
          badge:        q.difficulty,
          desc:         q.statement ?? q.title,
          inputFormat:  derivedInputFormat,
          outputFormat: derivedOutputFormat,
          constraints:  q.constraints
            ? (Array.isArray(q.constraints) ? q.constraints : [q.constraints])
            : [],
          examples: exIn
            ? [{ input: exIn, output: exOut, explanation: exExp }]
            : [],
          // Test cases — public example + hidden test cases from AI hints
          // Public test 1: the example given
          stdin1:    cleanStdin(exIn),
          expected1: cleanStdin(exOut),
          public1:   true,
          // Public test 2: hints-based edge case (empty/single element)
          stdin2:    q.hints?.[0] ? "" : "",
          expected2: "",
          public2:   true,
          // Hidden test 3: larger input (generated from constraints)
          stdin3:    "",
          expected3: "",
          public3:   false,
          // Hidden test 4
          stdin4:    "",
          expected4: "",
          public4:   false,
          // Hidden test 5
          stdin5:    "",
          expected5: "",
          public5:   false,
          static: false, // false so problem-detail API can generate proper test cases
        }
        sessionStorage.setItem(`problem_v10_${syntheticId}`, JSON.stringify(problemData))
      } catch {}
    }

    const content = (
      <div className="h-screen flex flex-col" style={{ background: "#0d1117" }}>
        {/* Thin exam top bar showing progress */}
        <div className="flex items-center justify-between px-4 py-2 border-b shrink-0"
          style={{ background: "#161b22", borderColor: "#30363d", fontSize: 12 }}>
          <div className="flex items-center gap-3" style={{ color: "#8b949e" }}>
            <span className="font-semibold" style={{ color: "#e6edf3" }}>{company.name}</span>
            <span>·</span>
            <span>Problem {codingIdx + 1} of {codingQs.length}</span>
          </div>
          {/* Only show Next/Finish button when there are multiple problems */}
          {codingQs.length > 1 && (
            <button
              onClick={() => { if (codingIdx + 1 < codingQs.length) { setCodingIdx(i => i + 1) } else { codingDone() } }}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white transition-all"
              style={{ background: isLast ? "#238636" : "#7c3aed", border: `1px solid ${isLast ? "#2ea043" : "#6d28d9"}` }}>
              {isLast ? "Finish Section" : "Next Problem →"}
            </button>
          )}
        </div>
        {/* Full problem editor fills remaining space */}
        <div className="flex-1 min-h-0">
          <ProblemEditor problemId={syntheticId} />
        </div>
      </div>
    )

    return (
      <ProctoredShell companyName={company.name} onViolation={setViolationLog} onAbort={() => { setProctorActive(false); setStage("info") }}>
        {content}
      </ProctoredShell>
    )
  }

  // -- GENERATING REPORT --
  if (reportLoading) return (
    <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5" style={{ background: "var(--background)" }}>
      <div className="relative">
        <div className="h-16 w-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
        <Cpu className="absolute inset-0 m-auto h-7 w-7 text-primary" />
      </div>
      <div className="text-center">
        <p className="font-bold text-xl text-foreground">Generating AI Recruitment Report</p>
        <p className="text-sm text-muted-foreground mt-1">Analysing performance . Benchmarking . Creating personalised roadmap…</p>
      </div>
    </div>
  )

  // -- AI HIRING REPORT --
  if (stage === "report" && hiringReport) return (
    <div className="flex-1 p-4 md:p-8 max-w-screen-xl mx-auto w-full">
      {showLeaderboard && (
        <AssessmentLeaderboard
          company={company.id}
          companyName={company.name}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
      <div className="max-w-3xl mx-auto space-y-4">
        <button onClick={() => setShowLeaderboard(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400 text-sm font-semibold hover:bg-amber-500/20 transition-all">
          <Trophy className="h-4 w-4" /> View Leaderboard - See how you rank vs others
        </button>
        <HiringReport
          report={hiringReport}
          companyColor={company.color}
          onRetry={() => { setStage("instructions"); setSectionScores({}); setAllQuestions([]); setAllAnswers([]); setHiringReport(null) }}
          onBack={onBack}
        />
      </div>
    </div>
  )

  // -- RESULTS (fallback if report failed) --
  if (stage === "results") {
    const nonCodingQs = allQuestions.filter(q => q.options?.length > 0)
    const nonCodingAnswers = allAnswers.slice(0, nonCodingQs.length)
    const finalScore = nonCodingQs.length > 0
      ? Math.round(nonCodingAnswers.filter((a, i) => a === nonCodingQs[i]?.correct).length / nonCodingQs.length * 100)
      : totalScore || 70

    return (
      <div className="max-w-xl mx-auto space-y-5">
        <h3 className="text-xl font-bold text-foreground text-center">{company.name} - Assessment Complete</h3>
        {nonCodingQs.length > 0 ? (
          <Results
            score={finalScore}
            answers={nonCodingAnswers}
            questions={nonCodingQs}
            company={company}
            section="full"
            onRetry={() => { setStage("instructions"); setSectionScores({}); setAllQuestions([]); setAllAnswers([]) }}
            onBack={onBack}
          />
        ) : (
          <div className="space-y-5">
            <ScoreBadge score={totalScore || 0} />
            <p className="text-center text-sm text-muted-foreground">Assessment complete. Score based on your submissions.</p>
            <button onClick={onBack}
              className="w-full h-12 rounded-xl font-semibold text-white"
              style={{ background: "linear-gradient(135deg,#7c3aed,#6366f1)" }}>
              Back to Assessments
            </button>
          </div>
        )}
      </div>
    )
  }

  return null
}

// --- Topic Practice (Aptitude / CS / Coding) ---------------------------------
function TopicPractice({ pathId, topic, onBack, aptDifficulty = "Medium+Hard" }: { pathId: Path; topic: { id: string; name: string }; onBack: () => void; aptDifficulty?: string }) {
  const [stage, setStage] = useState<"loading" | "quiz" | "results">("loading")
  const [questions, setQuestions] = useState<MCQ[]>([])
  const [score, setScore] = useState(0)
  const [answers, setAnswers] = useState<number[]>([])

  const sectionMap: Record<Path, string> = {
    aptitude: "quantitative",
    cs: "logical",
    coding: "coding",
    company: "quantitative",
    communication: "verbal",
  }

  const companyMap: Record<Path, string> = {
    aptitude: "tcs",
    cs: "infosys",
    coding: "amazon",
    company: "tcs",
    communication: "infosys",
  }

  useEffect(() => {
    ;(async () => {
    // ── Map topic IDs to canonical topic names + section ─────────────────────
    const TOPIC_NAME_MAP: Record<string, { name: string; section: string }> = {
      // Quantitative
      "number-system": { name: "Number System", section: "aptitude" },
      "simplification": { name: "Simplification", section: "aptitude" },
      "percentages": { name: "Percentages", section: "aptitude" },
      "profit-loss": { name: "Profit & Loss", section: "aptitude" },
      "si-ci": { name: "Simple & Compound Interest", section: "aptitude" },
      "ratio-prop": { name: "Ratio & Proportion", section: "aptitude" },
      "averages": { name: "Averages", section: "aptitude" },
      "mixture": { name: "Mixture & Alligation", section: "aptitude" },
      "time-work": { name: "Time & Work", section: "aptitude" },
      "pipes-cisterns": { name: "Pipes & Cisterns", section: "aptitude" },
      "boats-streams": { name: "Boats & Streams", section: "aptitude" },
      "ages": { name: "Problems on Ages", section: "aptitude" },
      "mensuration": { name: "Mensuration", section: "aptitude" },
      "geometry": { name: "Geometry", section: "aptitude" },
      "algebra": { name: "Algebra", section: "aptitude" },
      "coord-geo": { name: "Coordinate Geometry", section: "aptitude" },
      "permcomb": { name: "Permutation & Combination", section: "aptitude" },
      "probability": { name: "Probability", section: "aptitude" },
      "data-interp": { name: "Data Interpretation", section: "aptitude" },
      "data-suff": { name: "Data Sufficiency", section: "aptitude" },
      "quad-eq": { name: "Quadratic Equations", section: "aptitude" },
      "num-series": { name: "Number Series", section: "aptitude" },
      "quantity-comp": { name: "Quantity Comparison", section: "aptitude" },
      // Logical Reasoning
      "coding-decoding": { name: "Coding-Decoding", section: "logical" },
      "blood-relations": { name: "Blood Relations", section: "logical" },
      "direction-sense": { name: "Direction Sense", section: "logical" },
      "ranking-ordering": { name: "Ranking & Ordering", section: "logical" },
      "syllogism": { name: "Syllogism", section: "logical" },
      "seating-arrangement": { name: "Seating Arrangement", section: "logical" },
      "puzzles": { name: "Puzzles", section: "logical" },
      "inequality": { name: "Inequality", section: "logical" },
      "input-output": { name: "Input-Output", section: "logical" },
      "data-sufficiency": { name: "Data Sufficiency", section: "logical" },
      "statement-assumptions": { name: "Statement & Assumptions", section: "logical" },
      "cause-effect": { name: "Cause & Effect", section: "logical" },
      "assertion-reasoning": { name: "Assertion & Reasoning", section: "logical" },
      "analogy": { name: "Analogy", section: "logical" },
      "classification": { name: "Classification", section: "logical" },
      "course-of-action": { name: "Course of Action", section: "logical" },
      "mirror-water-images": { name: "Mirror & Water Images", section: "logical" },
      "paper-folding": { name: "Paper Folding & Cutting", section: "logical" },
      "cubes-dice": { name: "Cubes & Dice", section: "logical" },
      "calendar-clock": { name: "Calendar & Clock", section: "logical" },
      "venn-diagrams": { name: "Venn Diagrams", section: "logical" },
      // Communication / Verbal
      "direct-indirect": { name: "Direct & Indirect Speech", section: "verbal" },
      "active-passive": { name: "Active & Passive Voice", section: "verbal" },
      "sentence-improvement": { name: "Sentence Improvement", section: "verbal" },
      "idioms-phrases": { name: "Idioms & Phrases", section: "verbal" },
      "cloze-test": { name: "Cloze Test", section: "verbal" },
      "para-jumbles": { name: "Para Jumbles", section: "verbal" },
      "grammar": { name: "Grammar", section: "verbal" },
      "reading-comprehension": { name: "Reading Comprehension", section: "verbal" },
      "vocabulary": { name: "Vocabulary", section: "verbal" },
    }

    // ── Full Aptitude Mock: 60Q from all 3 banks (25 Quant + 20 Logic + 15 Verbal) ──
    if (topic.id === "mock-aptitude") {
      const { QUANTITATIVE_BANK, LOGICAL_REASONING_BANK } = await import("@/backend/lib/quantitative-reasoning")
      const { COMMUNICATION_BANK } = await import("@/backend/lib/communication-bank")

      const pickFromBank = (bank: any[], perTopic: number, topics: string[]) => {
        const picked: any[] = []
        for (const topicName of topics) {
          const pool = bank.filter(q =>
            q.topic === topicName && (q.difficulty === "Medium" || q.difficulty === "Hard")
          ).sort(() => Math.random() - 0.5)
          picked.push(...pool.slice(0, perTopic))
        }
        return picked.sort(() => Math.random() - 0.5)
      }

      // 25 Quant — 1 from each of 23 topics (+ 2 from highest-count topics)
      const quantTopics = ["Percentages","Time & Work","Profit & Loss","Ratio & Proportion","Averages",
        "Number System","Simplification","Simple & Compound Interest","Mixture & Alligation",
        "Pipes & Cisterns","Boats & Streams","Problems on Ages","Mensuration","Geometry",
        "Algebra","Coordinate Geometry","Permutation & Combination","Probability",
        "Data Interpretation","Data Sufficiency","Quadratic Equations","Number Series","Quantity Comparison"]
      const quantQs = pickFromBank(QUANTITATIVE_BANK, 1, quantTopics).slice(0, 25)

      // 20 Logic — 1 from each of 20 topics
      const logicTopics = ["Coding-Decoding","Blood Relations","Direction Sense","Ranking & Ordering",
        "Syllogism","Seating Arrangement","Puzzles","Input-Output","Data Sufficiency","Cause & Effect",
        "Mirror & Water Images","Paper Folding & Cutting","Cubes & Dice","Calendar & Clock",
        "Venn Diagrams","Analogy","Classification","Course of Action","Statement & Assumptions","Number Series"]
      const logicQs = pickFromBank(LOGICAL_REASONING_BANK, 1, logicTopics).slice(0, 20)

      // 15 Verbal — from all 9 verbal topics (~2 each)
      const verbalTopics = ["Direct & Indirect Speech","Active & Passive Voice","Sentence Improvement",
        "Idioms & Phrases","Cloze Test","Para Jumbles","Grammar","Reading Comprehension","Vocabulary"]
      const verbalQs = pickFromBank(COMMUNICATION_BANK, 2, verbalTopics).slice(0, 15)

      const allQs = [...quantQs, ...logicQs, ...verbalQs].map((q, i) => ({
        id: i + 1, question: q.question, options: q.options,
        correct: q.correct, explanation: q.explanation, topic: q.topic, difficulty: q.difficulty,
        passage: q.passage,
      }))

      setQuestions(allQs); setStage("quiz"); return
    }

    // ── Individual topic: questions from static bank ──────────────────────────
    const mapped = TOPIC_NAME_MAP[topic.id]
    if (mapped) {
      try {
        const res = await fetch("/api/student/generate-practice-questions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: mapped.name,
            section: mapped.section,
            count: 20,
            difficulty: aptDifficulty,
          }),
        })
        const data = await res.json()
        if (data.questions?.length) {
          const qs = data.questions.map((q: any, i: number) => ({
            id: i + 1,
            question:    q.question,
            options:     q.options,
            correct:     q.correct,
            explanation: q.explanation,
            topic:       q.topic ?? mapped.name,
            difficulty:  q.difficulty,
            passage:     q.passage,
          }))
          setQuestions(qs); setStage("quiz"); return
        }
      } catch {}
    }

    // ── Fallback: company-style assessment for unmapped topics ────────────────
    fetch("/api/student/generate-assessment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company: companyMap[pathId],
        section: sectionMap[pathId],
        count: 15,
        topic: topic.name,
      }),
    })
      .then(r => r.json())
      .then(d => { setQuestions(d.questions ?? []); setStage("quiz") })
      .catch(() => setStage("quiz"))
    })()
  }, [])

  if (stage === "loading") return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">Generating {topic.name} questions…</p>
    </div>
  )

  if (stage === "results") return (
    <div className="max-w-xl mx-auto space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <Results
        score={score} answers={answers} questions={questions}
        company={{ name: topic.name, color: "#7c3aed" }} section={topic.id}
        onRetry={() => { setStage("loading"); setScore(0); setAnswers([]) }}
        onBack={onBack}
      />
    </div>
  )

  if (questions.length === 0) return (
    <div className="text-center py-24">
      <p className="text-muted-foreground">Could not load questions. Please try again.</p>
      <button onClick={onBack} className="mt-4 text-sm text-primary hover:underline">Go back</button>
    </div>
  )

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <button onClick={onBack} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <h3 className="font-bold text-xl text-foreground">{topic.name} Practice</h3>
      <MCQQuiz questions={questions} onComplete={(s, ans) => { setScore(s); setAnswers(ans); setStage("results") }} />
    </div>
  )
}

// --- Company Assessment Grid (Unstop-style) -----------------------------------
function CompanyAssessmentGrid({ onSelect, onBack }: { onSelect: (c: any) => void; onBack: () => void }) {
  const [categoryFilter, setCategoryFilter] = useState<string>("All")
  const [companyFilter, setCompanyFilter]   = useState<string>("All")
  const [roleFilter, setRoleFilter]         = useState<string>("All")
  const [search, setSearch]                 = useState("")
  // Best scores per company from assessment history
  const [bestScores, setBestScores]         = useState<Record<string, number>>({})

  // Load best scores on mount
  useEffect(() => {
    fetch("/api/student/assessment-history", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d?.history) return
        const bests: Record<string, number> = {}
        for (const a of d.history) {
          const co = a.company
          if (!bests[co] || a.overallScore > bests[co]) bests[co] = a.overallScore
        }
        setBestScores(bests)
      })
      .catch(() => {})
  }, [])

  const categories = ["All", "IT Services", "Product", "Consulting", "BFSI", "Core Engg", "Telecom", "Analytics", "Pharma", "FMCG", "EV/Auto", "Defence"]
  const allRoles = ["All", ...Array.from(new Set(ALL_COMPANIES.flatMap(c => (c as any).roles ?? [])))]

  const filtered = ALL_COMPANIES.filter(c => {
    const cat = categoryFilter === "All" || (c as any).category === categoryFilter
    const comp = companyFilter === "All" || c.name.toLowerCase().includes(companyFilter.toLowerCase())
    const role = roleFilter === "All" || ((c as any).roles ?? []).includes(roleFilter)
    const srch = !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.desc.toLowerCase().includes(search.toLowerCase()) || (c as any).category?.toLowerCase().includes(search.toLowerCase())
    return cat && comp && role && srch
  })

  const clearAll = () => { setCategoryFilter("All"); setCompanyFilter("All"); setRoleFilter("All"); setSearch("") }

  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full space-y-5">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <div>
          <h2 className="text-xl font-bold text-foreground">Choose From The Top Roles</h2>
          <p className="text-sm text-muted-foreground">AI generates real previous-year pattern questions for each company</p>
        </div>
      </div>

      {/* Filters - Unstop style */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Category */}
        <div className="relative">
          <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
            className="appearance-none pl-4 pr-8 py-2 rounded-full border border-border bg-card text-sm font-medium text-foreground cursor-pointer focus:outline-none focus:border-primary/50 transition-all">
            {categories.map(c => <option key={c} value={c}>{c === "All" ? "Category: All" : c}</option>)}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        </div>

        {/* Company - search input */}
        <div className="relative">
          <input
            value={companyFilter === "All" ? "" : companyFilter}
            onChange={e => setCompanyFilter(e.target.value || "All")}
            placeholder="Search company..."
            className="pl-9 pr-8 py-2 rounded-full border border-border bg-card text-sm font-medium text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-all w-48"
          />
          <svg viewBox="0 0 24 24" className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          {companyFilter !== "All" && (
            <button onClick={() => setCompanyFilter("All")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs">✕</button>
          )}
        </div>

        {/* Role */}
        <div className="relative">
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
            className="appearance-none pl-4 pr-8 py-2 rounded-full border border-border bg-card text-sm font-medium text-foreground cursor-pointer focus:outline-none focus:border-primary/50 transition-all">
            <option value="All">Select Role</option>
            {allRoles.slice(1).map(r => <option key={r} value={r}>{r}</option>)}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        </div>

        {/* Search */}
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search company…"
          className="pl-4 pr-4 py-2 rounded-full border border-border bg-card text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-all w-40"
        />

        {/* Clear */}
        {(categoryFilter !== "All" || companyFilter !== "All" || roleFilter !== "All" || search) && (
          <button onClick={clearAll} className="text-sm font-semibold text-red-500 hover:text-red-400 transition-colors">
            Clear All
          </button>
        )}

        <span className="ml-auto text-xs text-muted-foreground">{filtered.length} companies</span>
      </div>

      {/* Category quick pills */}
      <div className="flex gap-2 flex-wrap">
        {categories.map(cat => (
          <button key={cat} onClick={() => setCategoryFilter(cat)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition-all ${categoryFilter === cat ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}>
            {cat}
          </button>
        ))}
      </div>

      {/* Grid - Unstop card style */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Building2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="font-semibold">No companies match your filters</p>
          <button onClick={clearAll} className="mt-2 text-sm text-primary hover:underline">Clear filters</button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map(c => {
            const diffColor = (c as any).difficulty === "Easy" ? "#10b981"
              : (c as any).difficulty === "Hard" || (c as any).difficulty === "Very Hard" ? "#ef4444"
              : "#f59e0b"
            const best      = bestScores[c.id]
            const completed = best !== undefined && best >= 85
            return (
              <div key={c.id}
                className={`group rounded-2xl border bg-card hover:shadow-xl transition-all overflow-hidden flex flex-col cursor-pointer ${completed ? "border-emerald-400/60 dark:border-emerald-500/50 ring-1 ring-emerald-400/30" : "border-border hover:border-primary/30"}`}
                onClick={() => onSelect(c)}>
                {/* Logo area */}
                <div className="relative flex items-center justify-center h-32 border-b border-border/60"
                  style={{ background: `${c.color}10` }}>
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl text-3xl font-black text-white shadow-lg"
                    style={{ background: `linear-gradient(135deg,${c.color},${c.color}cc)` }}>
                    {(c as any).logo ?? c.abbr}
                  </div>
                  {/* Completed badge */}
                  {completed && (
                    <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold shadow">
                      ✓ Cleared
                    </div>
                  )}
                  {/* Best score (if attempted but not cleared) */}
                  {!completed && best !== undefined && (
                    <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold shadow">
                      Best: {best}%
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="p-4 flex-1 flex flex-col">
                  <p className="text-sm font-bold text-foreground group-hover:text-primary transition-colors mb-0.5">
                    {((c as any).roles ?? ["Software Engineer"])[0]}
                  </p>
                  <p className="text-xs text-muted-foreground mb-3">{c.name}</p>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1 mb-3">
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold border"
                      style={{ background: `${diffColor}15`, color: diffColor, borderColor: `${diffColor}30` }}>
                      {(c as any).difficulty}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-white/5 text-muted-foreground border border-border">
                      {c.duration} min
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-white/5 text-muted-foreground border border-border">
                      {c.questions} Qs
                    </span>
                  </div>

                  {/* Start/Retake button */}
                  <button
                    className={`mt-auto w-full h-9 rounded-xl border text-sm font-semibold transition-all ${completed ? "border-emerald-400/50 text-emerald-600 hover:bg-emerald-500 hover:text-white hover:border-emerald-500 dark:text-emerald-400" : "border-border text-foreground hover:bg-primary hover:text-white hover:border-primary"}`}
                    onClick={(e) => { e.stopPropagation(); onSelect(c) }}>
                    {completed ? "Retake Test" : best !== undefined ? "Try Again" : "Start Test"}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// --- MAIN PAGE ----------------------------------------------------------------
export default function PrepHubPage() {
  const [activePath, setActivePath] = useState<Path | null>(null)
  const [activeCompany, setActiveCompany] = useState<typeof ALL_COMPANIES[0] | null>(null)
  const [activeTopic, setActiveTopic] = useState<{ id: string; name: string } | null>(null)
  const [subView, setSubView] = useState<"home" | "topics" | "learn" | "mock" | "voice">("home")
  const [voiceTab, setVoiceTab] = useState<"comm" | "general" | "chat">("chat")
  const [aptCategory, setAptCategory] = useState<string | null>(null)
  const [aptDifficulty, setAptDifficulty] = useState<"Medium+Hard"|"Medium"|"Hard"|"Easy">("Medium+Hard")
  const [showPracticeMenu, setShowPracticeMenu] = useState(false)
  const [studentYear, setStudentYear] = useState<number | null>(null)
  const [fromPractice, setFromPractice] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  // Role filter states for company grid
  const [roleSearch, setRoleSearch]       = useState("")
  const [roleCategory, setRoleCategory]   = useState("All")
  const [roleCompany, setRoleCompany]     = useState("")
  const [roleName, setRoleName]           = useState("")

  // Detect student year
  useEffect(() => {
    fetch("/api/auth/user", { credentials: "include", cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        const gy = d?.user?.graduationYear
        if (!gy) return
        const now = new Date()
        const cur = now.getFullYear()
        const academicYear = now.getMonth() >= 6 ? cur : cur - 1
        const yr = Math.min(Math.max(5 - (Number(gy) - academicYear), 1), 4)
        setStudentYear(yr)
      })
      .catch(() => {})
  }, [])

  // Auto-open track from ?track= param or /student/practice/{track} path
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#smart-resume") {
      router.push("/student/resume-analyzer")
      window.history.replaceState(null, "", window.location.pathname)
    }
    // Use searchParams hook (reactive to URL changes) + fallback to window.location
    const trackFromParam = searchParams?.get("track") ?? new URLSearchParams(window.location.search).get("track")
    const pathnameTrack = window.location.pathname.match(/\/student\/practice\/(aptitude|coding|communication)/)?.[1]
    const track = pathnameTrack || trackFromParam
    if (track === "aptitude" || track === "coding" || track === "communication") {
      setActivePath(track as Path)
      setSubView("topics")
      setFromPractice(true)
      if (trackFromParam && !pathnameTrack) {
        window.history.replaceState(null, "", window.location.pathname)
      }
    }
  }, [searchParams])

  // Lock body scroll when any overlay is open — nothing to lock now
  useEffect(() => {
    const anyOpen = false
    if (anyOpen) {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
      document.body.style.overflow = "hidden"
      document.body.style.paddingRight = `${scrollbarWidth}px`
    } else {
      document.body.style.overflow = ""
      document.body.style.paddingRight = ""
    }
    return () => {
      document.body.style.overflow = ""
      document.body.style.paddingRight = ""
    }
  }, [])

  // null = loading, 1 = first year (no company grids), 2-4 = show company grids
  const isFirstYear = studentYear === 1
  const isSecondYear = studentYear === 2
  const yearLoaded  = studentYear !== null

  // Block 1st and 2nd year students from seeing Prep Track
  // Show loading until year is confirmed, then redirect if needed
  useEffect(() => {
    if (yearLoaded && (isFirstYear || isSecondYear)) {
      const isPracticeRoute = window.location.pathname.startsWith("/student/practice/")
      if (!isPracticeRoute) {
        window.location.replace("/student/learn")
      }
    }
  }, [yearLoaded, isFirstYear, isSecondYear])

  // While year is loading OR if 1st/2nd year (before redirect fires), show blank
  if (!yearLoaded || isFirstYear || isSecondYear) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-6 w-6 rounded-full border-2 border-t-transparent border-primary animate-spin" />
          <p className="text-sm">Loading…</p>
        </div>
      </div>
    )
  }

  // -- COMPANY ASSESSMENT --
  if (activePath === "company" && activeCompany) {
    return (
      <div className="flex-1 p-4 md:p-8 max-w-screen-xl mx-auto w-full">
        <CompanyAssessment company={activeCompany} onBack={() => { setActiveCompany(null); setActivePath(null) }} />
      </div>
    )
  }

  // -- TOPIC PRACTICE --
  if (activeTopic) {
    return (
      <div className="flex-1 p-4 md:p-8 max-w-screen-xl mx-auto w-full">
        <TopicPractice pathId={activePath!} topic={activeTopic} onBack={() => setActiveTopic(null)} aptDifficulty={aptDifficulty} />
      </div>
    )
  }

  // -- PATH DETAIL --
  if (activePath) {
    const pathMeta = {
      aptitude:      { label: "Aptitude",           color: "#f59e0b", topics: APT_TOPICS },
      coding:        { label: "Coding / DSA",        color: "#6366f1", topics: DSA_TOPICS.map(t => ({ ...t, icon: "💻" })) },
      cs:            { label: "CS Fundamentals",     color: "#10b981", topics: CS_TOPICS },
      company:       { label: "Company Assessments", color: "#7c3aed", topics: [] },
      communication: { label: "Communication",       color: "#10b981", topics: COMM_TOPICS },
    }[activePath] ?? { label: "Practice", color: "#7c3aed", topics: [] }

    if (activePath === "company") {
      return <CompanyAssessmentGrid onSelect={(c) => setActiveCompany(c as any)} onBack={() => setActivePath(null)} />
    }

    return (
      <div className="flex-1 p-4 md:p-8 max-w-screen-xl mx-auto w-full space-y-6">
        <div className="flex items-center gap-4">
          <button onClick={() => {
            if (fromPractice) {
              router.push("/student/practice")
            } else {
              setActivePath(null)
              setSubView("home")
            }
          }}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <h2 className="text-xl font-bold text-foreground">{pathMeta.label}</h2>
        </div>

        {/* Sub-nav */}
        <div className="flex gap-2 flex-wrap">
          {[
            { v: "home", l: "Overview" },
            { v: "learn", l: "Learn" },
            { v: "topics", l: activePath === "coding" ? "Topic Practice" : "Topic Tests" },
            { v: "mock", l: "Full Mock" },
            ...(activePath === "communication" ? [{ v: "voice", l: "🎤 Voice Coach" }] : []),
          ].map(({ v, l }) => (
            <button key={v} onClick={() => { setSubView(v as any); setAptCategory(null) }}
              className="px-4 py-2 rounded-xl text-sm font-medium transition-all"
              style={subView === v
                ? { background: `${pathMeta.color}20`, color: pathMeta.color, border: `1px solid ${pathMeta.color}30` }
                : { background: "transparent", color: "var(--muted-foreground)", border: "1px solid var(--border)" }}>
              {l}
            </button>
          ))}
        </div>

        {/* Learn */}
        {subView === "learn" && activePath === "communication" && (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-base font-semibold text-foreground">Topic Guide</p>
                <p className="text-xs text-muted-foreground mt-0.5">Select a topic to start practising questions</p>
              </div>
              <span className="text-xs px-3 py-1 rounded-full font-semibold"
                style={{ background: `${pathMeta.color}15`, color: pathMeta.color }}>
                {pathMeta.topics.length} topics
              </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pathMeta.topics.map((t: any) => {
                const commGuide: Record<string, { emoji: string; points: string[] }> = {
                  "direct-indirect": {
                    emoji: "📢",
                    points: ["Tense shifts back one step in reported speech","'will' → 'would', 'can' → 'could', 'may' → 'might'","Time expressions: 'today' → 'that day', 'tomorrow' → 'the next day'","Questions use statement word order (no inversion)","Imperatives → 'asked/told + to-infinitive'"],
                  },
                  "active-passive": {
                    emoji: "🔄",
                    points: ["Present Simple: is/am/are + V3","Past Simple: was/were + V3","Present Continuous: is/am/are + being + V3","Modal verbs: modal + be + V3","Imperative: Let + object + be + V3"],
                  },
                  "sentence-improvement": {
                    emoji: "✏️",
                    points: ["Check subject-verb agreement carefully","Identify correct tense consistency","Spot redundant or misplaced words","Use articles (a/an/the) correctly","Watch for parallelism in lists"],
                  },
                  "idioms-phrases": {
                    emoji: "💬",
                    points: ["Learn meaning in context, not literally","Common groups: body parts, colours, animals","Practice identifying tone (positive/negative)","Link phrases to real-life situations","Elimination strategy: rule out clearly wrong options"],
                  },
                  "cloze-test": {
                    emoji: "📝",
                    points: ["Read the full passage before filling blanks","Look for contextual clues in surrounding sentences","Match part of speech (noun/verb/adjective)","Check for collocations and idioms","Eliminate options that break sentence flow"],
                  },
                  "para-jumbles": {
                    emoji: "🔀",
                    points: ["Find the opening sentence (general/introductory)","Link sentences using pronouns and connectors","Look for cause-effect and chronological clues","The last sentence often concludes or summarises","Practice with 4-sentence sets first"],
                  },
                  "grammar": {
                    emoji: "📖",
                    points: ["Articles: 'a' before consonant sounds, 'an' before vowel sounds","Prepositions follow fixed collocations","Avoid double negatives","Adjective vs adverb: adjectives modify nouns, adverbs modify verbs","Pronoun-antecedent agreement is essential"],
                  },
                  "reading-comprehension": {
                    emoji: "📰",
                    points: ["Read the questions before the passage","Identify the main idea in the first and last paragraphs","Inference questions — stay close to the text","Vocabulary-in-context: use surrounding words as clues","Eliminate options that are too extreme or off-topic"],
                  },
                  "vocabulary": {
                    emoji: "🔤",
                    points: ["Synonyms: choose the word closest in meaning","Antonyms: choose the word opposite in meaning","One-word substitution: match the definition exactly","Use prefix/suffix clues (mis-, un-, -tion, -ous)","Eliminate clearly wrong options using process of elimination"],
                  },
                }
                const guide = commGuide[t.id] || { emoji: t.icon || "📖", points: ["Review key concepts","Practice with MCQs","Focus on accuracy"] }
                return (
                  <div key={t.id} className="group rounded-2xl border overflow-hidden transition-all duration-200 hover:shadow-lg hover:shadow-black/10 dark:hover:shadow-black/30 bg-card"
                    style={{ borderColor: `${t.color || pathMeta.color}25` }}>
                    {/* Card header */}
                    <div className="p-4 pb-3" style={{ background: `${t.color || pathMeta.color}08` }}>
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl text-lg font-bold"
                          style={{ background: `${t.color || pathMeta.color}20`, color: t.color || pathMeta.color }}>
                          {guide.emoji}
                        </div>
                        <div>
                          <p className="font-bold text-sm text-foreground">{t.name}</p>
                          <p className="text-[10px] text-muted-foreground">{guide.points.length} key rules</p>
                        </div>
                      </div>
                    </div>
                    {/* Key points */}
                    <div className="px-4 py-3 space-y-1.5">
                      {guide.points.map((p: string, i: number) => (
                        <div key={i} className="flex items-start gap-2">
                          <span className="text-[10px] rounded px-1 py-0.5 font-bold shrink-0 mt-0.5"
                            style={{ background: `${t.color || pathMeta.color}20`, color: t.color || pathMeta.color }}>
                            {i + 1}
                          </span>
                          <p className="text-xs text-muted-foreground leading-relaxed">{p}</p>
                        </div>
                      ))}
                    </div>
                    {/* Practice button */}
                    <div className="px-4 pb-4 pt-1">
                      <button onClick={() => setActiveTopic({ id: t.id, name: t.name })}
                        className="w-full h-9 rounded-xl text-xs font-bold text-white transition-all hover:opacity-90 active:scale-95 flex items-center justify-center gap-1.5"
                        style={{ background: `linear-gradient(135deg,${t.color || pathMeta.color},${t.color || pathMeta.color}bb)` }}>
                        Practice {t.name} →
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Voice Coach — Communication only */}
        {subView === "voice" && activePath === "communication" && (
          <div className="space-y-5">
            {/* Tab switcher */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl"
              style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
              {[
                { id: "chat" as const,    label: "🗣️ Voice Chat",            desc: "Natural conversation" },
                { id: "comm" as const,    label: "🎙️ Communication",         desc: "Grammar · Vocab · Fluency" },
                { id: "general" as const, label: "🤝 Voice Coach",            desc: "HR · GD · Interview" },
              ].map(tab => (
                <button key={tab.id} onClick={() => setVoiceTab(tab.id)}
                  className="py-2 px-2 rounded-lg text-[11px] font-semibold transition-all text-center"
                  style={
                    voiceTab === tab.id
                      ? { background: "rgba(99,102,241,0.18)", color: "#a5b4fc", border: "1px solid rgba(99,102,241,0.35)" }
                      : { color: "var(--muted-foreground)" }
                  }>
                  <p>{tab.label}</p>
                  <p className="text-[9px] opacity-55 font-normal mt-0.5">{tab.desc}</p>
                </button>
              ))}
            </div>
            {voiceTab === "chat"    && <VoiceConversation />}
            {voiceTab === "comm"    && <CommunicationVoiceModel />}
            {voiceTab === "general" && <VoiceCoach />}
          </div>
        )}

        {/* Learn — Formula Cards (non-communication paths) */}
        {subView === "learn" && activePath !== "communication" && (
          <div className="space-y-6">
            {/* Aptitude: category-first drill-down */}
            {activePath === "aptitude" && !aptCategory && (
              <>
                <div>
                  <p className="text-base font-semibold text-foreground">What do you want to learn?</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Choose a category to see formula cards and concepts</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {APT_CATEGORIES.map(cat => (
                    <button key={cat.id} onClick={() => setAptCategory(cat.id)}
                      className="group rounded-2xl border text-left p-6 transition-all hover:shadow-lg hover:shadow-black/20 hover:scale-[1.02] flex flex-col gap-3"
                      style={{ borderColor: `${cat.color}30`, background: `${cat.color}08` }}>
                      {/* Icon */}
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl font-bold text-white"
                        style={{ background: cat.color }}>{typeof cat.icon === 'string' && cat.icon.length <= 2 ? cat.name[0] : cat.icon}</div>
                      {/* Title + subtitle */}
                      <div>
                        <p className="font-bold text-lg text-foreground">{cat.name}</p>
                        {(cat as any).subtitle && (
                          <p className="text-xs font-semibold mt-0.5" style={{ color: cat.color }}>{(cat as any).subtitle}</p>
                        )}
                        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{cat.desc}</p>
                      </div>
                      {/* Tags */}
                      {(cat as any).tags && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {((cat as any).tags as string[]).map((tag: string) => (
                            <span key={tag} className="text-[11px] px-2.5 py-0.5 rounded-full border font-medium"
                              style={{ borderColor: `${cat.color}40`, color: cat.color, background: `${cat.color}10` }}>
                              {tag}
                            </span>
                          ))}
                          {(cat as any).extraCount > 0 && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full border font-medium text-muted-foreground border-white/10 bg-white/5">
                              +{(cat as any).extraCount} more
                            </span>
                          )}
                        </div>
                      )}
                      {/* Footer */}
                      <div className="flex items-center justify-between mt-auto pt-2">
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          ⚡ {(cat as any).exerciseCount ?? "100+"} exercises
                        </span>
                        <span className="flex items-center gap-1 text-sm font-semibold" style={{ color: cat.color }}>
                          Start <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Aptitude: formula cards for selected category */}
            {activePath === "aptitude" && aptCategory && (() => {
              const cat = APT_CATEGORIES.find(c => c.id === aptCategory)!
              const catTopics = APT_TOPICS.filter(t => cat.topicIds.includes(t.id))
              return (
                <>
                  <div className="flex items-center gap-3">
                    <button onClick={() => setAptCategory(null)}
                      className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                      <ArrowLeft className="h-4 w-4" /> Back
                    </button>
                    <span className="text-muted-foreground">·</span>
                    <p className="text-base font-semibold text-foreground">{cat.name}</p>
                    <span className="text-xs px-3 py-1 rounded-full font-semibold ml-auto"
                      style={{ background: `${cat.color}15`, color: cat.color }}>
                      {catTopics.length} topics
                    </span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {catTopics.map((t: any) => {
                const noteMap: Record<string, {
                  formula: string; trick: string; points: string[]; example: string; emoji: string
                }> = {
                  "number-system": {
                    emoji: "🔢", formula: "HCF × LCM = P₁ × P₂",
                    trick: "🧠 Trick: Unit digit cycles — 2(4), 3(4), 7(4), 9(2). Trailing zeros = ⌊n/5⌋+⌊n/25⌋+…",
                    points: ["Factors of p^a×q^b → (a+1)(b+1) total","Sum of factors = (p^(a+1)−1)/(p−1)×…","Remainder shortcut: a^n mod m = cycle"],
                    example: "HCF(48,180)=12; 7^35 unit digit: 35 mod 4=3 → unit=3"
                  },
                  "series": {
                    emoji: "🔢", formula: "AP: aₙ = a+(n−1)d ; GP: aₙ = arⁿ⁻¹",
                    trick: "🧠 Trick: Find the difference between consecutive terms. If 2nd diff is constant → AP of differences. If ratio is constant → GP.",
                    points: ["AP sum = n/2×(2a+(n−1)d)","GP sum = a(rⁿ−1)/(r−1)","Perfect squares/cubes: 1,4,9,16… or 1,8,27,64…"],
                    example: "2,6,12,20,30… differences: 4,6,8,10 (AP with d=2) → next diff=12, next term=42"
                  },
                  "simplification": {
                    emoji: "=", formula: "BODMAS: B → O → D → M → A → S",
                    trick: "🧠 Trick: Never skip order! Always brackets first. Left-to-right for ×÷ and +−.",
                    points: ["Brackets → Orders (powers) → ÷ → × → + → −","For fractions: find LCM of denominators first","Approximation: round to nearest whole"],
                    example: "45÷9×3+15−8 = 5×3+15−8 = 15+7 = 22"
                  },
                  "percentages": {
                    emoji: "%", formula: "% = (Part / Whole) × 100",
                    trick: "🧠 Trick: Successive discounts a% + b% ≠ (a+b)%. Use: a+b−ab/100",
                    points: ["Increase: (New−Old)/Old × 100","Profit% = (SP−CP)/CP × 100","x% of y = y% of x (swap trick!)"],
                    example: "CP=200, SP=250 → Profit% = 50/200×100 = 25%"
                  },
                  "profit-loss": {
                    emoji: "₹", formula: "Profit = SP − CP ; SP = CP(1 + P%/100)",
                    trick: "🧠 Trick: Two items same SP, one profit x%, other loss x% → always net LOSS of x²/100 %",
                    points: ["Discount = MP − SP","Marked price MP = SP/(1 − D%/100)","False weight gain% = (true−false)/false × 100"],
                    example: "MP=500, 20% disc → SP=400; CP=320 → Profit=80 (25%)"
                  },
                  "si-ci": {
                    emoji: "🏦", formula: "SI = PRT/100 ; CI = P[(1+R/100)^T − 1]",
                    trick: "🧠 Trick: CI−SI for 2 yrs = P(R/100)². If sum doubles in n yrs at SI, Rate = 100/n",
                    points: ["Half-yearly: rate÷2, time×2","CI for 3 yrs−SI for 3 yrs = PR²(300+R)/10⁶","Effective annual rate (half-yearly) = (1+R/200)²−1"],
                    example: "P=10000, R=10%, T=2: SI=2000, CI=2100, Diff=100"
                  },
                  "ratio-prop": {
                    emoji: "∶", formula: "a:b = c:d ↔ ad = bc (Cross multiply)",
                    trick: "🧠 Trick: To combine A:B and B:C → make B common by LCM",
                    points: ["Mean proportional of a,b = √(ab)","Duplicate ratio a:b = a²:b²","Partnership profit ∝ Capital × Time"],
                    example: "A:B=2:3, B:C=4:5 → B LCM=12 → A:B:C=8:12:15"
                  },
                  "averages": {
                    emoji: "x̄", formula: "Average = Sum / Count",
                    trick: "🧠 Trick: When a value is replaced: new avg = old avg ± (difference/n)",
                    points: ["Avg speed (equal dist) = 2v₁v₂/(v₁+v₂)","All values +k → avg +k","Age: if avg stays same after replacement, difference = years × count"],
                    example: "8 persons avg +2.5 when 65kg replaced: new person = 65+8×2.5 = 85kg"
                  },
                  "mixture": {
                    emoji: "⚗", formula: "Cheaper qty : Dearer qty = (D−Mean) : (Mean−C)",
                    trick: "🧠 Trick: Draw a cross (alligation cross). Mean must be BETWEEN the two values.",
                    points: ["Replacement: final = V×((V−r)/V)^n","Profit by water: water% = profit/(100+profit)","Three-component: use weighted average"],
                    example: "₹45 & ₹60 to get ₹50: ratio=(60−50):(50−45)=2:1"
                  },
                  "time-work": {
                    emoji: "⚙", formula: "Work = Rate × Time ; 1/A + 1/B = 1/T",
                    trick: "🧠 Trick: Use LCM of all days as total work. Then daily work = LCM/days.",
                    points: ["A+B together: T = AB/(A+B)","Efficiency ∝ 1/time (more efficient = fewer days)","M×D = work; M1D1 = M2D2 (men-days formula)"],
                    example: "A=12d, B=18d → LCM=36; A does 3/day, B does 2/day → together 5/day → 36/5=7.2d"
                  },
                  "pipes-cisterns": {
                    emoji: "🚰", formula: "Net rate = Σfill − Σdrain ; Capacity = rate × time",
                    trick: "🧠 Trick: Treat fill pipe as +ve, drain as −ve. Same as time-work!",
                    points: ["Leak: 1/fill − 1/leak = 1/net fill time","Alternate pipes: track per cycle","Replacement: P(1−r/V)^n"],
                    example: "A fills in 6h, B empties in 8h → net=1/6−1/8=1/24 → fills in 24h"
                  },
                  "boats-streams": {
                    emoji: "⛵", formula: "DS = B+S ; US = B−S ; B = (DS+US)/2",
                    trick: "🧠 Trick: DS+US=2×Boat speed; DS−US=2×Stream speed. Always remember!",
                    points: ["Round trip time = 2D×B/(B²−S²)","If upstream time = k × downstream, then (B−S)/(B+S)=1/k","Distance = Speed × Time"],
                    example: "DS=12, US=4 → Boat=8, Stream=4"
                  },
                  "ages": {
                    emoji: "🎂", formula: "Present Age = Past Age + Years elapsed",
                    trick: "🧠 Trick: Set up 2 equations from 2 conditions. Ratio problems: assign variables as multiples.",
                    points: ["n years ago: subtract n from both","n years hence: add n to both","Sum/ratio: solve simultaneous equations"],
                    example: "A:B=3:1 now; 4 yrs ago ratio=4:1 → (3x−4)/(x−4)=4 → x=12, A=36, B=12"
                  },
                  "mensuration": {
                    emoji: "📐", formula: "Area of circle = πr² ; TSA cube = 6a²",
                    trick: "🧠 Trick: When sphere melts into cylinder/cone, volumes are equal. Volume = πr²h for cylinder.",
                    points: ["Heron's formula: s=(a+b+c)/2; A=√(s(s−a)(s−b)(s−c))","Frustum V = πh/3(R²+Rr+r²)","Diagonal of cuboid = √(l²+b²+h²)"],
                    example: "Sphere r=3 → V=4/3π×27=36π melted into wire of d=0.4 → L=900cm"
                  },
                  "speed-distance": {
                    emoji: "🚆", formula: "Speed = Distance / Time ; Relative speed",
                    trick: "🧠 Trick: Same direction: |S1−S2|. Opposite: S1+S2. Train passes pole in length/speed.",
                    points: ["Avg speed (equal dist) = 2S1×S2/(S1+S2)","Train crosses platform: dist = train length + platform length","Boats: same as streams formula"],
                    example: "Train 300m at 60km/h passes pole: time=300/60×3.6=18s"
                  },
                  "probability": {
                    emoji: "🎲", formula: "P(E) = Favourable outcomes / Total outcomes",
                    trick: "🧠 Trick: P(A∪B) = P(A)+P(B)−P(A∩B). Complement: P(not A) = 1−P(A).",
                    points: ["Independent: P(A∩B)=P(A)×P(B)","Mutually exclusive: P(A∩B)=0","Cards: 52 total, 4 suits×13 cards"],
                    example: "2 dice, P(sum=7) = 6/36 = 1/6"
                  },
                }

                const note = noteMap[t.id] || {
                  emoji: t.icon || "📖",
                  formula: "Practice regularly to master this topic",
                  trick: "🧠 Tip: Study formulas first, then solve examples",
                  points: ["Review key concepts","Solve variety of problems","Time yourself"],
                  example: "Click Practice to start solving questions"
                }

                return (
                  <div key={t.id} className="group rounded-2xl border overflow-hidden transition-all duration-200 hover:shadow-lg hover:shadow-black/10 dark:hover:shadow-black/30 bg-card"
                    style={{ borderColor: `${t.color || pathMeta.color}25` }}>

                    {/* Card header */}
                    <div className="p-4 pb-3" style={{ background: `${t.color || pathMeta.color}08` }}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl text-lg font-bold"
                            style={{ background: `${t.color || pathMeta.color}20`, color: t.color || pathMeta.color }}>
                            {note.emoji}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-foreground">{t.name}</p>
                            <p className="text-[10px] text-muted-foreground">{note.points.length} key formulas</p>
                          </div>
                        </div>
                      </div>

                      {/* THE MAIN FORMULA — big and prominent */}
                      <div className="rounded-xl px-3 py-2.5 mt-1"
                        style={{ background: `${t.color || pathMeta.color}15`, border: `1px solid ${t.color || pathMeta.color}30` }}>
                        <p className="text-[10px] font-semibold uppercase tracking-wider mb-1"
                          style={{ color: `${t.color || pathMeta.color}cc` }}>⚡ Core Formula</p>
                        <p className="text-xs font-mono font-bold text-foreground leading-relaxed">{note.formula}</p>
                      </div>
                    </div>

                    {/* Trick / Mnemonic */}
                    <div className="px-4 py-2.5 border-b" style={{ borderColor: `${t.color || pathMeta.color}15` }}>
                      <p className="text-xs text-muted-foreground leading-relaxed">{note.trick}</p>
                    </div>

                    {/* Key points */}
                    <div className="px-4 py-3 space-y-1.5">
                      {note.points.map((p, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <span className="text-[10px] rounded px-1 py-0.5 font-bold shrink-0 mt-0.5"
                            style={{ background: `${t.color || pathMeta.color}20`, color: t.color || pathMeta.color }}>
                            {i + 1}
                          </span>
                          <p className="text-xs text-muted-foreground leading-relaxed">{p}</p>
                        </div>
                      ))}
                    </div>

                    {/* Example */}
                    <div className="mx-4 mb-3 rounded-xl px-3 py-2 bg-amber-500/5 border border-amber-500/20">
                      <p className="text-[9px] font-bold text-amber-500 uppercase tracking-wider mb-0.5">Solved Example</p>
                      <p className="text-xs text-muted-foreground leading-relaxed">{note.example}</p>
                    </div>

                    {/* Practice button */}
                    <div className="px-4 pb-4">
                      <button onClick={() => setActiveTopic({ id: t.id, name: t.name })}
                        className="w-full h-9 rounded-xl text-xs font-bold text-white transition-all hover:opacity-90 active:scale-95 flex items-center justify-center gap-1.5"
                        style={{ background: `linear-gradient(135deg,${cat.color},${cat.color}bb)` }}>
                        Practice {t.name} →
                      </button>
                    </div>
                  </div>
                )
              })}
                  </div>
                </>
              )
            })()}

            {/* Non-aptitude paths: show all topics directly */}
            {activePath !== "aptitude" && (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-base font-semibold text-foreground">Formula Cards</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Memorize the highlighted formula first</p>
                  </div>
                  <span className="text-xs px-3 py-1 rounded-full font-semibold"
                    style={{ background: `${pathMeta.color}15`, color: pathMeta.color }}>
                    {pathMeta.topics.length} topics
                  </span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {pathMeta.topics.map((t: any) => (
                    <div key={t.id} className="group rounded-2xl border overflow-hidden transition-all duration-200 hover:shadow-lg hover:shadow-black/10 dark:hover:shadow-black/30 flex flex-col bg-card"
                      style={{ borderColor: `${t.color || pathMeta.color}25` }}>
                      <div className="p-4 pb-3" style={{ background: `${t.color || pathMeta.color}08` }}>
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl text-lg font-bold"
                            style={{ background: `${t.color || pathMeta.color}20`, color: t.color || pathMeta.color }}>
                            {t.icon}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-foreground">{t.name}</p>
                          </div>
                        </div>
                      </div>
                      <div className="px-4 pb-4 pt-3 mt-auto">
                        <button onClick={() => setActiveTopic({ id: t.id, name: t.name })}
                          className="w-full h-9 rounded-xl text-xs font-bold text-white transition-all hover:opacity-90 active:scale-95"
                          style={{ background: `linear-gradient(135deg,${t.color || pathMeta.color},${t.color || pathMeta.color}bb)` }}>
                          Practice {t.name} →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Overview */}
        {subView === "home" && (
          <div className="space-y-5">
            <div className="rounded-2xl border p-6" style={{ borderColor: `${pathMeta.color}30`, background: `${pathMeta.color}08` }}>
              <h3 className="font-bold text-foreground mb-2">Learning Path</h3>
              <div className="flex items-center gap-3 flex-wrap">
                {["Learn", "Practice Topics", "Topic Test", "Full Mock"].map((s, i) => (
                  <div key={s} className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{s}</span>
                    {i < 3 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                  </div>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button onClick={() => setSubView("learn")}
                className="rounded-xl border border-border bg-card/40 hover:border-primary/30 p-5 text-left transition-all group">
                <BookOpen className="h-5 w-5 mb-3" style={{ color: pathMeta.color }} />
                <p className="font-semibold text-foreground">Learn - Notes & Concepts</p>
                <p className="text-xs text-muted-foreground mt-1">Key formulas, rules and examples for every topic</p>
              </button>
              <button onClick={() => setSubView("mock")}
                className="rounded-xl border border-border bg-card/40 hover:border-primary/30 p-5 text-left transition-all group">
                <Trophy className="h-5 w-5 mb-3" style={{ color: pathMeta.color }} />
                <p className="font-semibold text-foreground">Full Mock Test</p>
                <p className="text-xs text-muted-foreground mt-1">Timed full-length mock covering all topics</p>
              </button>
            </div>
          </div>
        )}

        {/* Topics */}
        {subView === "topics" && (
          <>
            {/* Aptitude: category-first */}
            {activePath === "aptitude" && !aptCategory && (
              <div className="space-y-6">
                <div>
                  <p className="text-base font-semibold text-foreground">What do you want to test?</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Choose a category, then pick a topic to practise</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {APT_CATEGORIES.map(cat => (
                    <button key={cat.id} onClick={() => setAptCategory(cat.id)}
                      className="group rounded-2xl border text-left p-6 transition-all hover:shadow-lg hover:shadow-black/20 hover:scale-[1.02] flex flex-col gap-3"
                      style={{ borderColor: `${cat.color}30`, background: `${cat.color}08` }}>
                      {/* Icon */}
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl font-bold text-white"
                        style={{ background: cat.color }}>{typeof cat.icon === 'string' && cat.icon.length <= 2 ? cat.name[0] : cat.icon}</div>
                      {/* Title + subtitle */}
                      <div>
                        <p className="font-bold text-lg text-foreground">{cat.name}</p>
                        {(cat as any).subtitle && (
                          <p className="text-xs font-semibold mt-0.5" style={{ color: cat.color }}>{(cat as any).subtitle}</p>
                        )}
                        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{cat.desc}</p>
                      </div>
                      {/* Tags */}
                      {(cat as any).tags && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {((cat as any).tags as string[]).map((tag: string) => (
                            <span key={tag} className="text-[11px] px-2.5 py-0.5 rounded-full border font-medium"
                              style={{ borderColor: `${cat.color}40`, color: cat.color, background: `${cat.color}10` }}>
                              {tag}
                            </span>
                          ))}
                          {(cat as any).extraCount > 0 && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full border font-medium text-muted-foreground border-white/10 bg-white/5">
                              +{(cat as any).extraCount} more
                            </span>
                          )}
                        </div>
                      )}
                      {/* Footer */}
                      <div className="flex items-center justify-between mt-auto pt-2">
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          ⚡ {(cat as any).exerciseCount ?? "100+"} exercises
                        </span>
                        <span className="flex items-center gap-1 text-sm font-semibold" style={{ color: cat.color }}>
                          Start <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Aptitude: subtopics for selected category */}
            {activePath === "aptitude" && aptCategory && (() => {
              const cat = APT_CATEGORIES.find(c => c.id === aptCategory)!
              const catTopics = APT_TOPICS.filter(t => cat.topicIds.includes(t.id))
              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button onClick={() => setAptCategory(null)}
                        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                        <ArrowLeft className="h-4 w-4" /> Back
                      </button>
                      <span className="text-muted-foreground">·</span>
                      <p className="text-base font-semibold text-foreground">{cat.name}</p>
                    </div>
                    {/* Difficulty filter */}
                    <div className="flex items-center gap-1 rounded-xl border border-border bg-card/40 p-1">
                      {(["Medium+Hard","Medium","Hard","Easy"] as const).map(d => (
                        <button key={d}
                          onClick={() => setAptDifficulty(d)}
                          className="px-3 py-1 rounded-lg text-xs font-semibold transition-all"
                          style={aptDifficulty === d ? {
                            background: d === "Easy" ? "#10b98120" : d === "Medium" ? "#f59e0b20" : d === "Hard" ? "#ef444420" : "#7c3aed20",
                            color: d === "Easy" ? "#10b981" : d === "Medium" ? "#f59e0b" : d === "Hard" ? "#ef4444" : "#a78bfa",
                            border: `1px solid ${d === "Easy" ? "#10b98140" : d === "Medium" ? "#f59e0b40" : d === "Hard" ? "#ef444440" : "#7c3aed40"}`,
                          } : { color: "var(--muted-foreground)" }}>
                          {d === "Medium+Hard" ? "All" : d}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {catTopics.map((t: any) => (
                      <button key={t.id} onClick={() => setActiveTopic({ id: t.id, name: t.name })}
                        className="group rounded-xl border border-border bg-card/40 hover:border-primary/30 hover:bg-card p-5 text-left transition-all hover:scale-[1.02]">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl mb-3 text-lg"
                          style={{ background: `${cat.color}15`, border: `1px solid ${cat.color}30` }}>
                          {t.icon}
                        </div>
                        <p className="font-semibold text-foreground">{t.name}</p>
                        <p className="text-xs text-muted-foreground mt-1 group-hover:text-primary transition-colors flex items-center gap-1">
                          20 questions · {aptDifficulty === "Medium+Hard" ? "Med+Hard" : aptDifficulty} <ChevronRight className="h-3 w-3" />
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })()}

            {/* Non-aptitude: show all topics directly */}
            {activePath !== "aptitude" && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {pathMeta.topics.map((t: any) => (
                  <button key={t.id} onClick={() => {
                    // For coding: navigate to problems page filtered by topic
                    if (activePath === "coding") {
                      router.push(`/student/problems?topic=${t.id}`)
                    } else {
                      setActiveTopic({ id: t.id, name: t.name })
                    }
                  }}
                    className="group rounded-xl border border-border bg-card/40 hover:border-primary/30 hover:bg-card p-5 text-left transition-all hover:scale-[1.02]">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl mb-3 text-lg"
                      style={{ background: `${t.color || pathMeta.color}15`, border: `1px solid ${t.color || pathMeta.color}30` }}>
                      {t.icon}
                    </div>
                    <p className="font-semibold text-foreground">{t.name}</p>
                    <p className="text-xs text-muted-foreground mt-1 group-hover:text-primary transition-colors flex items-center gap-1">
                      {activePath === "coding" ? "Solve Problems" : "Practice"} <ChevronRight className="h-3 w-3" />
                    </p>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* Full mock */}
        {subView === "mock" && (
          <div className="max-w-md mx-auto text-center space-y-5 py-8">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl mx-auto"
              style={{ background: `${pathMeta.color}15` }}>
              <Trophy className="h-8 w-8" style={{ color: pathMeta.color }} />
            </div>
            <div>
              <h3 className="text-xl font-bold text-foreground">Full {pathMeta.label} Mock</h3>
              <p className="text-sm text-muted-foreground mt-2">25 Quant · 20 Logical · 15 Verbal · All Medium/Hard · No repeats · ~45 min</p>
            </div>
            <button onClick={() => {
              const firstTopic = pathMeta.topics[0]
              if (firstTopic) setActiveTopic({ id: "mock-" + activePath, name: `${pathMeta.label} Full Mock` })
            }}
              className="w-full h-12 rounded-xl font-bold text-white flex items-center justify-center gap-2"
              style={{ background: `linear-gradient(135deg,${pathMeta.color},${pathMeta.color}cc)` }}>
              <Play className="h-5 w-5" /> Start Mock Test
            </button>
          </div>
        )}
      </div>
    )
  }

  // -- HOME --
  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full space-y-6">

      {/* 3D Hero Header */}
      <div className="relative overflow-hidden rounded-3xl p-8"
        style={{
          background: "linear-gradient(135deg,rgba(124,58,237,0.85) 0%,rgba(99,102,241,0.85) 50%,rgba(79,70,229,0.85) 100%)",
          boxShadow: "0 20px 40px rgba(124,58,237,0.25),inset 0 1px 0 rgba(255,255,255,0.15)",
        }}>
        <div className="absolute -top-16 -left-16 h-64 w-64 rounded-full opacity-20 blur-3xl pointer-events-none" style={{ background:"radial-gradient(#7c3aed,transparent)" }} />
        <div className="absolute -bottom-16 -right-16 h-64 w-64 rounded-full opacity-20 blur-3xl pointer-events-none" style={{ background:"radial-gradient(#6366f1,transparent)" }} />
        <div className="relative z-10 flex items-center gap-4 flex-wrap">
          <div className="relative shrink-0">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background:"linear-gradient(135deg,#7c3aed,#6366f1)", boxShadow:"0 8px 24px rgba(124,58,237,0.4),inset 0 1px 0 rgba(255,255,255,0.2)" }}>
              <Flag className="h-7 w-7 text-white" />
            </div>
            <div className="absolute top-1.5 left-1.5 h-2 w-2 rounded-full bg-white/30 blur-sm" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-black text-white tracking-tight">Prep Track</h2>
            <p className="text-sm mt-1" style={{ color:"rgba(255,255,255,0.75)" }}>AI-powered assessments . company patterns . real results</p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0 ml-auto">
            <button onClick={() => router.push("/resume-analyzer")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all hover:scale-105"
              style={{ background:"rgba(236,72,153,0.22)", color:"#f9a8d4", border:"1.5px solid rgba(236,72,153,0.55)" }}>
              <Sparkles className="h-5 w-5" /> Smart Resume
            </button>
            <button onClick={() => router.push("/student/prep/history")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all hover:scale-105"
              style={{ background:"rgba(245,158,11,0.22)", color:"#fcd34d", border:"1.5px solid rgba(245,158,11,0.55)" }}>
              <Trophy className="h-5 w-5" /> History
            </button>
          </div>
        </div>
        <div className="relative z-10 mt-6 pt-5 border-t border-white/20 grid grid-cols-3 gap-4">
          {[
            { label:"Companies",   value:"189+",            icon:<Building2 className="h-4 w-4" />, color:"#c4b5fd" },
            { label:"AI Questions",value:"Real Patterns",    icon:<Cpu className="h-4 w-4" />,       color:"#6ee7b7" },
            { label:"Topics",      value:"Apt . DSA . Comm", icon:<Target className="h-4 w-4" />,   color:"#fcd34d" },
          ].map(s => (
            <div key={s.label} className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background:"rgba(255,255,255,0.15)", border:"1px solid rgba(255,255,255,0.25)", color:s.color }}>{s.icon}</div>
              <div>
                <p className="text-sm font-black text-white">{s.value}</p>
                <p className="text-[11px] font-medium" style={{ color:"rgba(255,255,255,0.75)" }}>{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Company Prep Tracks - Choose From The Top Roles */}
      {yearLoaded && !isFirstYear && (
        <div className="space-y-4">
          {/* constants computed inline from component-level state */}
          {(() => {
            const CATEGORIES = ["All", "IT Services", "Product", "Consulting", "BFSI", "Core Engg", "Telecom", "Analytics", "Pharma", "FMCG", "EV/Auto", "Defence"]
            const CATEGORY_MAP: Record<string, string[]> = {
              "IT Services":  ["tcs","infosys","wipro","cognizant","capgemini","hcl","tech-mahindra","accenture","ibm","ltimindtree"],
              "Product":      ["google","microsoft","amazon","meta","apple","adobe","oracle","sap","salesforce"],
              "Consulting":   ["deloitte","pwc","ey","kpmg","mckinsey","bcg","bain"],
              "BFSI":         ["jpmorgan","goldman","morgan-stanley","barclays","hsbc","citi","axis","hdfc","icici"],
              "Core Engg":    ["l&t","siemens","bosch","honeywell","ge","tata-motors","mahindra"],
              "Telecom":      ["airtel","jio","nokia","ericsson","qualcomm"],
              "Analytics":    ["mu-sigma","fractal","tiger-analytics","latentview"],
              "Pharma":       ["dr-reddys","cipla","sun-pharma","astrazeneca"],
              "FMCG":         ["hul","pepsico","nestle","itc"],
              "EV/Auto":      ["tesla","ola-electric","ather","tvs"],
              "Defence":      ["drdo","isro","hal","bhel"],
            }
            const allCompanies = ALL_COMPANIES
            const visibleIds = roleCategory === "All" ? allCompanies.map(c => c.id) : (CATEGORY_MAP[roleCategory] ?? [])
            const filtered = allCompanies.filter(c => {
              if (!visibleIds.includes(c.id)) return false
              if (roleCompany && c.id !== roleCompany) return false
              if (roleSearch && !c.name.toLowerCase().includes(roleSearch.toLowerCase())) return false
              return true
            })
            return (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-base font-bold text-foreground">Choose From The Top Roles</p>
                    <p className="text-xs text-muted-foreground">AI generates real previous-year pattern questions for each company</p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold border border-primary/20 shrink-0">{allCompanies.length} companies</span>
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <select value={roleCategory} onChange={e => setRoleCategory(e.target.value)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-border bg-card text-foreground focus:outline-none focus:border-primary/50">
                    <option value="All">Category: All</option>
                    {CATEGORIES.slice(1).map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <div className="relative">
                    <input
                      value={roleSearch}
                      onChange={e => { setRoleSearch(e.target.value); setRoleCompany("") }}
                      placeholder="Search company..."
                      className="text-xs pl-8 pr-3 py-1.5 rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 w-44 transition-all"
                    />
                    <svg viewBox="0 0 24 24" className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                    </svg>
                    {roleSearch && (
                      <button onClick={() => setRoleSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs">✕</button>
                    )}
                  </div>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {CATEGORIES.map(cat => (
                    <button key={cat} onClick={() => setRoleCategory(cat)}
                      className={`text-[11px] px-3 py-1 rounded-full font-semibold border transition-all ${
                        roleCategory === cat ? "bg-primary/20 text-primary border-primary/40" : "bg-transparent text-muted-foreground border-border hover:border-primary/30"
                      }`}>
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {filtered.map(c => (
                    <div key={c.id}
                      className="rounded-2xl border border-border bg-card/40 flex flex-col items-center gap-3 p-5 hover:border-primary/30 hover:shadow-lg transition-all cursor-pointer"
                      onClick={() => { setActivePath("company"); setActiveCompany(c) }}>
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl font-black text-xl text-white" style={{ background: c.color }}>
                        {c.abbr}
                      </div>
                      <div className="text-center">
                        <p className="font-bold text-sm text-foreground">{c.desc || c.name}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{c.name}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap justify-center">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${c.difficulty === "Easy" ? "bg-emerald-500/15 text-emerald-400" : c.difficulty === "Hard" || c.difficulty === "Very Hard" ? "bg-red-500/15 text-red-400" : "bg-blue-500/15 text-blue-400"}`}>{c.difficulty}</span>
                        <span className="text-[10px] text-muted-foreground">{c.duration} min</span>
                        <span className="text-[10px] text-muted-foreground">{c.questions} Qs</span>
                      </div>
                      <button className="w-full mt-auto py-2 rounded-xl text-xs font-bold border border-border text-foreground hover:bg-primary/10 hover:border-primary/40 hover:text-primary transition-all">
                        Start Test
                      </button>
                    </div>
                  ))}
                  {filtered.length === 0 && <div className="col-span-4 text-center py-12 text-muted-foreground text-sm">No companies found.</div>}
                </div>
              </>
            )
          })()}
        </div>
      )}
    </div>
  )
}


