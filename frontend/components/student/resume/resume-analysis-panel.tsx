"use client"

import { AlertCircle, CheckCircle2, Info, Loader2, RefreshCw, Sparkles, Star } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { evaluateBuilderCompleteness, type ResumeData } from "./types"

interface ResumeAnalysisPanelProps {
  builderData: ResumeData
  hasUploadedResume: boolean
  analysis: any
  aiLoading: boolean
  aiError: string
  onRunAI: () => void
}

export function ResumeAnalysisPanel({
  builderData,
  hasUploadedResume,
  analysis,
  aiLoading,
  aiError,
  onRunAI,
}: ResumeAnalysisPanelProps) {
  const local = evaluateBuilderCompleteness(builderData)
  const a = analysis

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Resume Analysis</h2>
          <p className="text-xs text-muted-foreground">
            Run AI review on your uploaded PDF/DOCX/TXT, alongside live completeness checks on your builder resume.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          disabled={aiLoading || !hasUploadedResume}
          onClick={onRunAI}
          className="gap-1.5 rounded-xl bg-zinc-900 text-[#ffffff] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 border-0 disabled:opacity-50"
        >
          {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : a ? <RefreshCw className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
          {aiLoading ? "Analysing..." : a ? "Re-analyse File" : "Analyse Uploaded File"}
        </Button>
      </div>

      {/* Honest ATS notice */}
      <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <span>
          Any readability score is an automated estimate only — it does not guarantee passing an employer&apos;s applicant tracking system.
        </span>
      </div>

      {/* Live Builder Completeness Strip */}
      <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground">Builder Completeness Check</h3>
            <p className="text-xs text-muted-foreground">Calculated directly from the fields filled in your Resume Builder.</p>
          </div>
          <span className="text-xl font-extrabold tabular-nums text-foreground">{local.overallPct}%</span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Contact Info</p>
            <p className="text-lg font-bold tabular-nums text-foreground mt-1">{local.contactScore}%</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {local.contactMissing.length === 0 ? "Complete" : `Missing: ${local.contactMissing.join(", ")}`}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Education</p>
            <p className="text-lg font-bold text-foreground mt-1">{local.educationComplete ? "Complete" : "Incomplete"}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{builderData.education.length} entry/entries</p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Skills Listed</p>
            <p className="text-lg font-bold tabular-nums text-foreground mt-1">{local.skillsCount}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Aim for 5+ core skills</p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">Projects & Links</p>
            <p className="text-lg font-bold tabular-nums text-foreground mt-1">{builderData.projects.length}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {local.projectsWithLinks} with GitHub/demo link
            </p>
          </div>
        </div>

        {(local.missingSections.length > 0 || local.formattingChecks.length > 0) && (
          <div className="grid md:grid-cols-2 gap-3">
            {local.missingSections.length > 0 && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 space-y-1.5">
                <p className="text-xs font-bold text-amber-700 dark:text-amber-400">Missing Sections</p>
                <div className="flex flex-wrap gap-1.5">
                  {local.missingSections.map((m) => (
                    <span key={m} className="rounded-full border border-amber-500/30 bg-card px-2 py-0.5 text-xs text-foreground">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {local.formattingChecks.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-1">
                <p className="text-xs font-bold text-foreground">Formatting & Readability Hints</p>
                <ul className="space-y-1">
                  {local.formattingChecks.map((f, i) => (
                    <li key={i} className="text-xs text-muted-foreground">• {f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* AI Analysis Error */}
      {aiError && (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* AI Analysis Results */}
      {aiLoading && (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-2">
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-foreground">Analysing uploaded resume…</p>
          <p className="text-xs text-muted-foreground">Checking sections, grammar, readability, skills evidence, and bullet clarity.</p>
        </div>
      )}

      {!aiLoading && !a && (
        <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-2">
          <Sparkles className="h-7 w-7 text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-foreground">
            {hasUploadedResume ? "Ready for AI review" : "Upload a PDF, DOCX, or TXT resume first"}
          </p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            {hasUploadedResume
              ? "Click Analyse Uploaded File above to get grammar & spelling feedback, bullet rewrites, section grades, and specific improvements."
              : "Once you upload a resume file in the overview above, click Analyse Uploaded File to get detailed AI feedback."}
          </p>
        </div>
      )}

      {!aiLoading && a && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: "Overall Resume Score", value: a.overallScore ?? 0 },
              { label: "Readability Estimate", value: a.atsScore ?? 0 },
              { label: "Evidence Readiness", value: a.interviewReadiness ?? 0 },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-border bg-card p-4 text-center">
                <p className="text-3xl font-extrabold tabular-nums text-foreground">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
              </div>
            ))}
          </div>

          {a.overallReason && (
            <div className="rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
              <strong className="text-foreground">Summary note: </strong>
              {a.overallReason}
            </div>
          )}

          <div className="grid md:grid-cols-2 gap-3">
            {(a.criticalIssues ?? []).length > 0 && (
              <div className="rounded-2xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2">
                <p className="text-xs font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" /> Issues to Fix
                </p>
                <ul className="space-y-1">
                  {a.criticalIssues.map((c: string, i: number) => (
                    <li key={i} className="text-xs text-foreground">• {c}</li>
                  ))}
                </ul>
              </div>
            )}
            {(a.strengthPoints ?? []).length > 0 && (
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-2">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <Star className="h-3.5 w-3.5" /> Strengths
                </p>
                <ul className="space-y-1">
                  {a.strengthPoints.map((s: string, i: number) => (
                    <li key={i} className="text-xs text-foreground">• {s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {(a.atsKeywords?.found?.length > 0 || a.atsKeywords?.missing?.length > 0) && (
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <p className="text-sm font-bold text-foreground">Skills & Keywords Identified</p>
              {a.atsKeywords?.found?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">Found in resume</p>
                  <div className="flex flex-wrap gap-1.5">
                    {a.atsKeywords.found.map((k: string) => (
                      <span key={k} className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {a.atsKeywords?.missing?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1.5">Optional terms to review (add only if truthful)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {a.atsKeywords.missing.map((k: string) => (
                      <span key={k} className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-700 dark:text-amber-400">
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {(a.sectionScores ?? []).length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <p className="text-sm font-bold text-foreground">Section Feedback</p>
              <div className="space-y-3">
                {a.sectionScores.map((s: any) => (
                  <div key={s.name} className="rounded-xl border border-border bg-muted/20 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-foreground">{s.name}</span>
                      <span className="font-semibold text-muted-foreground">
                        Grade {s.grade} · {s.score}/100
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{s.feedback}</p>
                    {s.howToFix && <p className="text-xs text-foreground"><strong>Suggested fix:</strong> {s.howToFix}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(a.bulletAnalysis ?? []).length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
              <p className="text-sm font-bold text-foreground">Bullet Rewrites & Grammar</p>
              <div className="space-y-3">
                {a.bulletAnalysis.map((b: any, i: number) => (
                  <div key={i} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2 text-xs">
                    <p className="italic text-muted-foreground">&ldquo;{b.original}&rdquo;</p>
                    {Array.isArray(b.issues) && b.issues.length > 0 && (
                      <p className="text-amber-700 dark:text-amber-400">Issues: {b.issues.join(" · ")}</p>
                    )}
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5 text-foreground">
                      <strong>Improved:</strong> {b.improved}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(a.quickWins ?? []).length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
              <p className="text-sm font-bold text-foreground">Specific Improvements</p>
              {a.quickWins.map((w: any, i: number) => (
                <div key={i} className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/20 p-3 text-xs">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-foreground">{w.action}</p>
                    {w.whyItMatters && <p className="text-muted-foreground mt-0.5">{w.whyItMatters}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
