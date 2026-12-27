"use client"

import { useEffect, useMemo, useState } from "react"
import { Briefcase, CheckCircle2, Info, Target, XCircle } from "lucide-react"
import { evaluateResumeAgainstJob, type ResumeData } from "./types"

interface ResumeJobMatcherProps {
  builderData: ResumeData
  versionName: string
}

interface RealJob {
  _id: string
  title: string
  companyName: string
  description?: string
  skills?: string[]
  minCGPA?: number
  allowedBranches?: string[]
  allowedGradYears?: number[]
}

export function ResumeJobMatcher({ builderData, versionName }: ResumeJobMatcherProps) {
  const [jobs, setJobs] = useState<RealJob[]>([])
  const [loadingJobs, setLoadingJobs] = useState(true)
  const [selectedJobId, setSelectedJobId] = useState<string>("")
  const [pastedJD, setPastedJD] = useState("")

  useEffect(() => {
    fetch("/api/student/jobs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.jobs)) setJobs(d.jobs)
      })
      .catch(() => {})
      .finally(() => setLoadingJobs(false))
  }, [])

  const selectedJob = useMemo(
    () => jobs.find((j) => j._id === selectedJobId) ?? null,
    [jobs, selectedJobId],
  )

  const match = useMemo(() => {
    const text = [selectedJob?.title ?? "", selectedJob?.description ?? "", pastedJD].filter(Boolean).join("\n")
    if (!selectedJob && !pastedJD.trim()) return null
    return evaluateResumeAgainstJob(builderData, {
      jobSkills: selectedJob?.skills ?? [],
      jobText: text,
      minCGPA: selectedJob?.minCGPA,
      allowedBranches: selectedJob?.allowedBranches,
      allowedGradYears: selectedJob?.allowedGradYears,
    })
  }, [builderData, selectedJob, pastedJD])

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-foreground">Job-Specific Resume Matching</h2>
        <p className="text-xs text-muted-foreground">
          Compare <strong className="text-foreground">{versionName}</strong> against an active job or any pasted job description.
        </p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <span>
          This keyword comparison helps you spot relevant gaps — it does not guarantee passing any employer&apos;s screening or ATS system.
        </span>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-foreground flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5 text-muted-foreground" /> Select an active job on CodeHiring
          </span>
          <select
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            disabled={loadingJobs}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">{loadingJobs ? "Loading active jobs..." : "Choose a job posting (optional)"}</option>
            {jobs.map((j) => (
              <option key={j._id} value={j._id}>
                {j.title} — {j.companyName}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="font-semibold text-foreground">Or paste a job description</span>
          <textarea
            rows={5}
            value={pastedJD}
            onChange={(e) => setPastedJD(e.target.value)}
            placeholder="Paste required skills, responsibilities, qualifications, and tools from a job description..."
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </label>
      </div>

      {!match ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-2">
          <Target className="h-7 w-7 text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-foreground">Select a job or paste a description</p>
          <p className="text-xs text-muted-foreground">
            We&apos;ll compare required skills, missing keywords, relevant projects, and education eligibility honestly.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 max-w-xl">
              <p className="text-sm font-bold text-foreground">Resume Relevance Summary</p>
              <p className="text-xs text-muted-foreground">{match.summary}</p>
            </div>
            <div className="text-right">
              <p className="text-3xl font-extrabold tabular-nums text-foreground">
                {match.relevancePct !== null ? `${match.relevancePct}%` : "—"}
              </p>
              <p className="text-xs text-muted-foreground">Keyword overlap</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Matching Skills ({match.matchedSkills.length})
              </p>
              {match.matchedSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {match.matchedSkills.map((s) => (
                    <span key={s} className="rounded-full border border-emerald-500/30 bg-card px-2.5 py-0.5 text-xs text-foreground">
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No overlapping skills detected yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2">
              <p className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                <XCircle className="h-3.5 w-3.5" /> Missing Keywords ({match.missingKeywords.length})
              </p>
              {match.missingKeywords.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {match.missingKeywords.map((s) => (
                    <span key={s} className="rounded-full border border-rose-500/30 bg-card px-2.5 py-0.5 text-xs text-foreground">
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No missing keywords detected from the text provided.</p>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <p className="text-xs font-bold text-foreground">Relevant Projects</p>
              {match.relevantProjects.length > 0 ? (
                <ul className="space-y-1.5">
                  {match.relevantProjects.map((p) => (
                    <li key={p.id} className="text-xs text-foreground">
                      <strong>{p.name || "Untitled project"}</strong>
                      {p.technologies ? <span className="text-muted-foreground"> · {p.technologies}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {builderData.projects.length === 0
                    ? "Add projects in the Resume Builder to see which ones match this role."
                    : "None of your listed projects mention the matched keywords yet."}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <p className="text-xs font-bold text-foreground">Education & Eligibility Check</p>
              {match.educationNotes.length > 0 ? (
                <ul className="space-y-1">
                  {match.educationNotes.map((note, i) => (
                    <li key={i} className="text-xs text-muted-foreground">• {note}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">No specific CGPA, branch, or graduation-year filters listed.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
