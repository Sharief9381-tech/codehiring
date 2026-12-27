"use client"

import { useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  Plus,
  Trash2,
  User,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import {
  DEFAULT_SECTION_ORDER,
  SECTION_LABELS,
  buildPrintableResumeHTML,
  uid,
  type ResumeData,
  type ResumeSectionKey,
} from "./types"

interface ResumeBuilderProps {
  data: ResumeData
  versionName: string
  onChange: (next: ResumeData) => void
}

const inputCls =
  "w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"

export function ResumeBuilder({ data, versionName, onChange }: ResumeBuilderProps) {
  const [skillInput, setSkillInput] = useState("")
  const order = data.sectionOrder?.length ? data.sectionOrder : DEFAULT_SECTION_ORDER

  const updatePersonal = (field: keyof ResumeData["personal"], value: string) => {
    onChange({ ...data, personal: { ...data.personal, [field]: value } })
  }

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= order.length) return
    const nextOrder = [...order]
    const [moved] = nextOrder.splice(idx, 1)
    nextOrder.splice(target, 0, moved)
    onChange({ ...data, sectionOrder: nextOrder })
  }

  const addSkill = () => {
    const trimmed = skillInput.trim()
    if (!trimmed) return
    const parts = trimmed.split(",").map((s) => s.trim()).filter(Boolean)
    const next = Array.from(new Set([...data.skills, ...parts]))
    onChange({ ...data, skills: next })
    setSkillInput("")
  }

  const openPrintView = (print = false) => {
    const html = buildPrintableResumeHTML(data, versionName)
    const w = window.open("", "_blank")
    if (w) {
      w.document.write(html)
      w.document.close()
      w.focus()
      if (print) setTimeout(() => w.print(), 450)
    }
  }

  const renderSectionBody = (key: ResumeSectionKey) => {
    switch (key) {
      case "summary":
        return (
          <textarea
            rows={3}
            value={data.summary}
            onChange={(e) => onChange({ ...data, summary: e.target.value })}
            placeholder="Write a concise 2–3 line career objective or introduction..."
            aria-label="Professional summary"
            className={inputCls}
          />
        )

      case "education":
        return (
          <div className="space-y-3">
            {data.education.map((edu, i) => (
              <div key={edu.id} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    value={edu.degree}
                    onChange={(e) => {
                      const next = [...data.education]
                      next[i] = { ...edu, degree: e.target.value }
                      onChange({ ...data, education: next })
                    }}
                    placeholder="Degree & branch (e.g., B.Tech in CSE)"
                    className={inputCls}
                  />
                  <input
                    value={edu.institution}
                    onChange={(e) => {
                      const next = [...data.education]
                      next[i] = { ...edu, institution: e.target.value }
                      onChange({ ...data, education: next })
                    }}
                    placeholder="College / University"
                    className={inputCls}
                  />
                  <input
                    value={edu.graduationYear}
                    onChange={(e) => {
                      const next = [...data.education]
                      next[i] = { ...edu, graduationYear: e.target.value }
                      onChange({ ...data, education: next })
                    }}
                    placeholder="Graduation year (e.g., 2026)"
                    className={inputCls}
                  />
                  <div className="flex gap-2">
                    <input
                      value={edu.cgpa}
                      onChange={(e) => {
                        const next = [...data.education]
                        next[i] = { ...edu, cgpa: e.target.value }
                        onChange({ ...data, education: next })
                      }}
                      placeholder="CGPA (optional)"
                      className={inputCls}
                    />
                    <button
                      type="button"
                      aria-label="Remove education entry"
                      onClick={() => onChange({ ...data, education: data.education.filter((x) => x.id !== edu.id) })}
                      className="rounded-xl border border-border px-2.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...data,
                  education: [...data.education, { id: uid("edu"), degree: "", institution: "", graduationYear: "", cgpa: "" }],
                })
              }
              className="gap-1.5 rounded-xl text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Education
            </Button>
          </div>
        )

      case "skills":
        return (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addSkill()
                  }
                }}
                placeholder="Add skill(s), comma-separated (e.g., Python, SQL, React)"
                aria-label="Add technical skill"
                className={inputCls}
              />
              <Button
                type="button"
                size="sm"
                onClick={addSkill}
                className="rounded-xl bg-zinc-900 text-[#ffffff] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 shrink-0"
              >
                Add
              </Button>
            </div>
            {data.skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {data.skills.map((sk) => (
                  <span
                    key={sk}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {sk}
                    <button
                      type="button"
                      aria-label={`Remove ${sk}`}
                      onClick={() => onChange({ ...data, skills: data.skills.filter((x) => x !== sk) })}
                      className="text-muted-foreground hover:text-rose-600"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No technical skills added yet.</p>
            )}
          </div>
        )

      case "projects":
        return (
          <div className="space-y-3">
            {data.projects.map((p, i) => (
              <div key={p.id} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    value={p.name}
                    onChange={(e) => {
                      const next = [...data.projects]
                      next[i] = { ...p, name: e.target.value }
                      onChange({ ...data, projects: next })
                    }}
                    placeholder="Project title"
                    className={inputCls}
                  />
                  <input
                    value={p.technologies}
                    onChange={(e) => {
                      const next = [...data.projects]
                      next[i] = { ...p, technologies: e.target.value }
                      onChange({ ...data, projects: next })
                    }}
                    placeholder="Technologies (e.g., Next.js, MongoDB)"
                    className={inputCls}
                  />
                </div>
                <textarea
                  rows={2}
                  value={p.description}
                  onChange={(e) => {
                    const next = [...data.projects]
                    next[i] = { ...p, description: e.target.value }
                    onChange({ ...data, projects: next })
                  }}
                  placeholder="Describe what you built, your role, and measurable results..."
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <input
                    value={p.githubUrl}
                    onChange={(e) => {
                      const next = [...data.projects]
                      next[i] = { ...p, githubUrl: e.target.value }
                      onChange({ ...data, projects: next })
                    }}
                    placeholder="GitHub or live demo link (optional)"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    aria-label="Remove project"
                    onClick={() => onChange({ ...data, projects: data.projects.filter((x) => x.id !== p.id) })}
                    className="rounded-xl border border-border px-2.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...data,
                  projects: [...data.projects, { id: uid("proj"), name: "", description: "", technologies: "", githubUrl: "" }],
                })
              }
              className="gap-1.5 rounded-xl text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Project
            </Button>
          </div>
        )

      case "experience":
        return (
          <div className="space-y-3">
            {data.experience.map((exp, i) => (
              <div key={exp.id} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5">
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...data.experience]
                      next[i] = { ...exp, role: e.target.value }
                      onChange({ ...data, experience: next })
                    }}
                    placeholder="Role / Title"
                    className={inputCls}
                  />
                  <input
                    value={exp.company}
                    onChange={(e) => {
                      const next = [...data.experience]
                      next[i] = { ...exp, company: e.target.value }
                      onChange({ ...data, experience: next })
                    }}
                    placeholder="Company / Organization"
                    className={inputCls}
                  />
                  <div className="flex gap-2">
                    <input
                      value={exp.duration}
                      onChange={(e) => {
                        const next = [...data.experience]
                        next[i] = { ...exp, duration: e.target.value }
                        onChange({ ...data, experience: next })
                      }}
                      placeholder="Dates (e.g., May–Jul 2025)"
                      className={inputCls}
                    />
                    <button
                      type="button"
                      aria-label="Remove experience"
                      onClick={() => onChange({ ...data, experience: data.experience.filter((x) => x.id !== exp.id) })}
                      className="rounded-xl border border-border px-2.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={exp.description}
                  onChange={(e) => {
                    const next = [...data.experience]
                    next[i] = { ...exp, description: e.target.value }
                    onChange({ ...data, experience: next })
                  }}
                  placeholder="Key responsibilities and outcomes..."
                  className={inputCls}
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...data,
                  experience: [...data.experience, { id: uid("exp"), role: "", company: "", duration: "", description: "" }],
                })
              }
              className="gap-1.5 rounded-xl text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Experience
            </Button>
          </div>
        )

      case "certifications":
        return (
          <div className="space-y-3">
            {data.certifications.map((c, i) => (
              <div key={c.id} className="grid sm:grid-cols-3 gap-2.5 rounded-xl border border-border bg-muted/20 p-3">
                <input
                  value={c.name}
                  onChange={(e) => {
                    const next = [...data.certifications]
                    next[i] = { ...c, name: e.target.value }
                    onChange({ ...data, certifications: next })
                  }}
                  placeholder="Course / Certification name"
                  className={inputCls}
                />
                <input
                  value={c.issuer}
                  onChange={(e) => {
                    const next = [...data.certifications]
                    next[i] = { ...c, issuer: e.target.value }
                    onChange({ ...data, certifications: next })
                  }}
                  placeholder="Issuer (e.g., Coursera, AWS)"
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <input
                    value={c.year}
                    onChange={(e) => {
                      const next = [...data.certifications]
                      next[i] = { ...c, year: e.target.value }
                      onChange({ ...data, certifications: next })
                    }}
                    placeholder="Year"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    aria-label="Remove certification"
                    onClick={() => onChange({ ...data, certifications: data.certifications.filter((x) => x.id !== c.id) })}
                    className="rounded-xl border border-border px-2.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...data,
                  certifications: [...data.certifications, { id: uid("cert"), name: "", issuer: "", year: "" }],
                })
              }
              className="gap-1.5 rounded-xl text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Certification
            </Button>
          </div>
        )

      case "achievements":
        return (
          <div className="space-y-3">
            {data.achievements.map((a, i) => (
              <div key={a.id} className="grid sm:grid-cols-2 gap-2.5 rounded-xl border border-border bg-muted/20 p-3">
                <input
                  value={a.title}
                  onChange={(e) => {
                    const next = [...data.achievements]
                    next[i] = { ...a, title: e.target.value }
                    onChange({ ...data, achievements: next })
                  }}
                  placeholder="Achievement / Contest / Award"
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <input
                    value={a.detail}
                    onChange={(e) => {
                      const next = [...data.achievements]
                      next[i] = { ...a, detail: e.target.value }
                      onChange({ ...data, achievements: next })
                    }}
                    placeholder="Details (rank, rating, outcome)"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    aria-label="Remove achievement"
                    onClick={() => onChange({ ...data, achievements: data.achievements.filter((x) => x.id !== a.id) })}
                    className="rounded-xl border border-border px-2.5 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                onChange({
                  ...data,
                  achievements: [...data.achievements, { id: uid("ach"), title: "", detail: "" }],
                })
              }
              className="gap-1.5 rounded-xl text-xs"
            >
              <Plus className="h-3.5 w-3.5" /> Add Achievement
            </Button>
          </div>
        )
      default:
        return null
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-foreground">Resume Builder — {versionName}</h2>
          <p className="text-xs text-muted-foreground">
            Pre-filled from your CodeHiring profile. Edit any section or reorder them with the arrows.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => openPrintView(false)}
            className="gap-1.5 rounded-xl"
          >
            <Eye className="h-3.5 w-3.5" /> Preview
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openPrintView(true)}
            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0"
          >
            <Download className="h-3.5 w-3.5" /> Download PDF
          </Button>
        </div>
      </div>

      {/* Personal Details (pinned top) */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <User className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-foreground">Personal Details</h3>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>Full name</span>
            <input value={data.personal.name} onChange={(e) => updatePersonal("name", e.target.value)} className={inputCls} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>Email</span>
            <input value={data.personal.email} onChange={(e) => updatePersonal("email", e.target.value)} className={inputCls} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>Phone</span>
            <input value={data.personal.phone} onChange={(e) => updatePersonal("phone", e.target.value)} placeholder="+91 ..." className={inputCls} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>Location</span>
            <input value={data.personal.location} onChange={(e) => updatePersonal("location", e.target.value)} placeholder="City, State" className={inputCls} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>LinkedIn URL</span>
            <input value={data.personal.linkedinUrl} onChange={(e) => updatePersonal("linkedinUrl", e.target.value)} placeholder="https://linkedin.com/in/..." className={inputCls} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            <span>GitHub URL</span>
            <input value={data.personal.githubUrl} onChange={(e) => updatePersonal("githubUrl", e.target.value)} placeholder="https://github.com/..." className={inputCls} />
          </label>
        </div>
      </section>

      {/* Reorderable Sections */}
      {order.map((key, idx) => (
        <section key={key} className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">{SECTION_LABELS[key]}</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={idx === 0}
                aria-label={`Move ${SECTION_LABELS[key]} up`}
                onClick={() => moveSection(idx, -1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-35"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === order.length - 1}
                aria-label={`Move ${SECTION_LABELS[key]} down`}
                onClick={() => moveSection(idx, 1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-35"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {renderSectionBody(key)}
        </section>
      ))}
    </div>
  )
}
