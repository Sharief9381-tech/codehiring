"use client"

import { useState, useEffect, useMemo } from "react"
import {
  X,
  Plus,
  User,
  Mail,
  Phone,
  MapPin,
  BookOpen,
  GraduationCap,
  Code2,
  Linkedin,
  Github,
  Globe,
  Twitter,
  Zap,
  FileText,
  Trophy,
  GitBranch,
  Activity,
} from "lucide-react"
import { extractDashboardMetrics } from "@/frontend/components/student/dashboard/helpers"
import { getCodeHiringScoreBreakdown } from "@/shared/score"

const formInput =
  "bg-background border border-border text-foreground placeholder:text-muted-foreground rounded-xl px-4 py-2.5 w-full focus:outline-none focus:border-violet-500/60 focus:ring-1 focus:ring-violet-500/30 transition-all duration-200 text-sm"
const formLabel =
  "text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1.5 block"
const formCard =
  "rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:border-violet-500/40"

interface Props {
  user: any
  onChange: (data: any) => void
}

export function ProfileForm({ user, onChange }: Props) {
  const [skills, setSkills] = useState<string[]>([])
  const [newSkill, setNewSkill] = useState("")

  useEffect(() => {
    setSkills(Array.isArray(user?.skills) ? user.skills : [])
  }, [user?.skills])

  const metrics = useMemo(() => extractDashboardMetrics(user), [user])
  const scoreBreakdown = useMemo(() => getCodeHiringScoreBreakdown(user), [user])

  const update = (key: string, value: any) => onChange({ ...user, [key]: value })

  const addSkill = () => {
    const s = newSkill.trim()
    if (s && !skills.includes(s)) {
      const next = [...skills, s]
      setSkills(next)
      update("skills", next)
      setNewSkill("")
    }
  }

  const removeSkill = (skill: string) => {
    const next = skills.filter((s) => s !== skill)
    setSkills(next)
    update("skills", next)
  }

  const initials = user?.name
    ? user.name
        .split(" ")
        .filter(Boolean)
        .map((w: string) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "?"

  const gradYear = Number(user?.graduationYear)
  const currentYear = new Date().getFullYear()
  const isGraduate = !!user?.isGraduate || (gradYear > 0 && gradYear <= currentYear)

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      {/* ── LEFT COLUMN ───────────────────────────────────────────── */}
      <div className="xl:col-span-2 space-y-5">
        {/* Personal Info */}
        <div className={formCard}>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-violet-500/10 flex items-center justify-center">
              <User className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Personal Information</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: "Full Name", key: "name", icon: User, placeholder: "Full Name", readOnly: false },
              { label: "Email", key: "email", icon: Mail, placeholder: "Email", readOnly: true },
              { label: "Phone", key: "phone", icon: Phone, placeholder: "+91 9876543210", readOnly: false },
              { label: "Location", key: "location", icon: MapPin, placeholder: "City, Country", readOnly: false },
            ].map(({ label, key, icon: Icon, placeholder, readOnly }) => (
              <div key={key}>
                <label className={formLabel}>{label}</label>
                <div className="relative">
                  <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                  <input
                    className={`${formInput} pl-9${readOnly ? " opacity-60 cursor-not-allowed" : ""}`}
                    placeholder={placeholder}
                    value={user?.[key] || ""}
                    readOnly={readOnly}
                    onChange={(e) => !readOnly && update(key, e.target.value)}
                  />
                </div>
              </div>
            ))}
            <div className="sm:col-span-2">
              <label className={formLabel}>Bio</label>
              <textarea
                rows={3}
                placeholder="Tell recruiters about your projects, goals, and strengths..."
                className={`${formInput} resize-none`}
                value={user?.bio || ""}
                onChange={(e) => update("bio", e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Education */}
        <div className={formCard}>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-violet-500/10 flex items-center justify-center">
              <GraduationCap className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Education</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={formLabel}>College / University</label>
              <div className="relative">
                <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                <input
                  className={`${formInput} pl-9`}
                  placeholder="Your college or university"
                  value={user?.collegeName || user?.collegeCode || ""}
                  onChange={(e) => update("collegeName", e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className={formLabel}>Degree</label>
              <select
                className={`${formInput} appearance-none cursor-pointer`}
                value={user?.degree || "B.Tech"}
                onChange={(e) => update("degree", e.target.value)}
              >
                {["B.Tech", "B.E.", "B.Sc", "M.Tech", "MCA", "MBA"].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={formLabel}>Branch / Major</label>
              <input
                className={formInput}
                placeholder="Computer Science"
                value={user?.branch || ""}
                onChange={(e) => update("branch", e.target.value)}
              />
            </div>
            <div>
              <label className={formLabel}>Graduation Year</label>
              <div className="relative">
                <GraduationCap className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                {user?.graduationYear ? (
                  <>
                    <input
                      className={`${formInput} pl-9 opacity-60 cursor-not-allowed`}
                      value={user.graduationYear}
                      readOnly
                    />
                    <p className="text-xs text-muted-foreground mt-1">Fixed once set</p>
                  </>
                ) : (
                  <select
                    className={`${formInput} pl-9 appearance-none cursor-pointer`}
                    value={user?.graduationYear || ""}
                    onChange={(e) => update("graduationYear", Number(e.target.value))}
                  >
                    <option value="">Select graduation year</option>
                    {[2025, 2026, 2027, 2028, 2029, 2030, 2031].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div>
              <label className={formLabel}>Roll Number</label>
              <input
                className={formInput}
                placeholder="e.g. 22CS174"
                value={user?.rollNumber || ""}
                onChange={(e) => update("rollNumber", e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Social Links */}
        <div className={formCard}>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
              <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Social & Resume Links</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { icon: Linkedin, label: "LinkedIn", key: "linkedinUrl", placeholder: "linkedin.com/in/username" },
              { icon: Github, label: "GitHub", key: "githubUrl", placeholder: "github.com/username" },
              { icon: Globe, label: "Portfolio", key: "portfolioUrl", placeholder: "yourportfolio.com" },
              { icon: Twitter, label: "Twitter / X", key: "twitterUrl", placeholder: "x.com/username" },
              { icon: FileText, label: "Resume URL", key: "resumeUrl", placeholder: "drive.google.com/... or your-site.com/resume.pdf" },
            ].map(({ icon: Icon, label, key, placeholder }) => (
              <div key={key} className={key === "resumeUrl" ? "sm:col-span-2" : ""}>
                <label className={formLabel}>{label}</label>
                <div className="relative">
                  <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                  <input
                    className={`${formInput} pl-9`}
                    placeholder={placeholder}
                    value={user?.[key] || ""}
                    onChange={(e) => update(key, e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Open to Work */}
        <div className={formCard}>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
              <Zap className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Job Availability</h3>
          </div>
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Open to Work</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isGraduate
                  ? "Let recruiters know you are actively looking"
                  : gradYear
                    ? `Visible to recruiters · Class of ${gradYear}`
                    : "Show your placement availability status"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => update("isOpenToWork", !user?.isOpenToWork)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                user?.isOpenToWork ? "bg-emerald-600" : "bg-muted"
              }`}
              role="switch"
              aria-checked={!!user?.isOpenToWork}
              aria-label="Toggle Open to Work"
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-[#ffffff] shadow transition-transform ${
                  user?.isOpenToWork ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* ── RIGHT COLUMN: LIVE PREVIEW & SKILLS ───────────────────── */}
      <div className="space-y-5">
        {/* Real Profile Preview Card */}
        <div className="rounded-2xl border border-border overflow-hidden shadow-xs bg-card transition-all duration-200 hover:border-violet-500/40">
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-zinc-900 dark:bg-zinc-100 text-[#ffffff] dark:text-zinc-950 flex items-center justify-center text-lg font-extrabold shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground truncate">{user?.name || "Your Name"}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {[user?.branch, user?.graduationYear ? `Class of ${user.graduationYear}` : null].filter(Boolean).join(" · ") || "Student"}
                </p>
                {user?.location && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {user.location}
                  </p>
                )}
              </div>
            </div>

            {user?.bio && (
              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">{user.bio}</p>
            )}

            {/* 100% real live stats from connected platforms */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-muted/30 border border-border p-3 text-center">
                <p className="text-base font-extrabold tabular-nums text-foreground">
                  {metrics.totalProblems.toLocaleString("en-US")}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1">
                  <Code2 className="h-3 w-3 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  Solved
                </p>
              </div>
              <div className="rounded-xl bg-muted/30 border border-border p-3 text-center">
                <p className="text-base font-extrabold tabular-nums text-foreground">
                  {metrics.highestRating !== null ? metrics.highestRating.toLocaleString("en-US") : "—"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1">
                  <Trophy className="h-3 w-3 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  Peak Rating
                </p>
              </div>
              <div className="rounded-xl bg-muted/30 border border-border p-3 text-center">
                <p className="text-base font-extrabold tabular-nums text-foreground">
                  {metrics.githubContributions !== null ? metrics.githubContributions.toLocaleString("en-US") : "—"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1">
                  <GitBranch className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  GitHub
                </p>
              </div>
              <div className="rounded-xl bg-muted/30 border border-border p-3 text-center">
                <p className="text-base font-extrabold tabular-nums text-foreground">
                  {scoreBreakdown.total}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 inline-flex items-center gap-1">
                  <Activity className="h-3 w-3 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  Score
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Skills */}
        <div className={formCard}>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-violet-500/10 flex items-center justify-center">
                <Code2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">Skills ({skills.length})</h3>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 mb-3 min-h-[2rem]">
            {skills.length === 0 && (
              <span className="text-xs text-muted-foreground">No skills added yet</span>
            )}
            {skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-muted/30 text-foreground"
              >
                {skill}
                <button
                  type="button"
                  onClick={() => removeSkill(skill)}
                  aria-label={`Remove ${skill}`}
                  className="text-muted-foreground hover:text-destructive transition-colors ml-0.5"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              className={formInput}
              placeholder="Add skill (e.g. React, DSA)..."
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addSkill()
                }
              }}
            />
            <button
              type="button"
              onClick={addSkill}
              aria-label="Add skill"
              className="w-10 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-[#ffffff] dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 flex items-center justify-center transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
