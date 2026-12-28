"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/frontend/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/frontend/components/ui/tabs"
import { Badge } from "@/frontend/components/ui/badge"
import { Button } from "@/frontend/components/ui/button"
import { Progress } from "@/frontend/components/ui/progress"
import { Avatar, AvatarFallback } from "@/frontend/components/ui/avatar"
import { Card, CardContent, CardHeader, CardTitle } from "@/frontend/components/ui/card"
import {
  User, BookOpen, Code2, Briefcase, FileText, Brain,
  Github, ExternalLink, CheckCircle2, XCircle, AlertCircle,
  Trophy, TrendingUp, Star, Zap, Target, Mail, Calendar,
  BarChart3, Award,
} from "lucide-react"

interface StudentProfileModalProps {
  student: any
  open: boolean
  onClose: () => void
}

const SCORE_COLOR = (v: number) =>
  v >= 80 ? "text-emerald-500" : v >= 60 ? "text-amber-500" : "text-red-500"

const LEVEL_COLOR: Record<string, string> = {
  Advanced:     "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  Intermediate: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  Beginner:     "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
}

export function StudentProfileModal({ student, open, onClose }: StudentProfileModalProps) {
  const [tab, setTab] = useState("overview")

  if (!student) return null

  const initials = student.name?.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase() ?? "?"
  const problems = student.totalProblems ?? 0
  const rating   = student.currentRating ?? 0
  const contrib  = student.githubContributions ?? 0
  const repos    = typeof student.githubRepos === "number" ? student.githubRepos : null
  const readiness = Math.min(100, Math.round(
    (problems / 300) * 40 + (rating / 2000) * 30 + (contrib / 500) * 20 + (student.platformCount ?? 0) * 2
  ))

  // AI-generated insights (derived from data)
  const aiStrengths = []
  const aiWeaknesses = []
  if (problems > 200) aiStrengths.push("Strong problem-solving")
  if (contrib > 100)  aiStrengths.push("Active GitHub contributor")
  if (rating > 1500)  aiStrengths.push("High competitive rating")
  if ((student.linkedPlatforms?.length ?? 0) >= 3) aiStrengths.push("Multi-platform active")
  if (problems < 100) aiWeaknesses.push("Low problem count")
  if (rating < 1000)  aiWeaknesses.push("Improve competitive rating")
  if (contrib < 30)   aiWeaknesses.push("Limited GitHub activity")
  if (aiStrengths.length === 0) aiStrengths.push("Getting started")
  if (aiWeaknesses.length === 0) aiWeaknesses.push("Keep up the momentum!")

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-[95vw] max-w-4xl sm:max-w-4xl max-h-[90vh] overflow-y-auto p-0">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-background border-b border-border px-6 py-4 pr-12">
          <div className="flex items-center gap-4">
            <Avatar className="h-12 w-12 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary font-bold">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-bold text-foreground truncate">{student.name}</h2>
              <p className="text-sm text-muted-foreground truncate">
                {[student.rollNumber, student.department, student.year].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Badge
              className={`capitalize shrink-0 border ${
                student.placementStatus === "placed"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : student.placementStatus === "interviewing"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                    : "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30"
              }`}
            >
              {student.placementStatus ?? "Searching"}
            </Badge>
          </div>
        </div>

        <div className="px-6 pb-6">
          <Tabs value={tab} onValueChange={setTab} className="mt-4">
            <TabsList className="w-full h-auto flex flex-wrap sm:flex-nowrap items-center justify-start gap-1 bg-muted p-1.5 rounded-xl mb-5 overflow-x-auto">
              {[
                { value: "overview",  label: "Overview",  icon: User },
                { value: "skills",    label: "Skills",    icon: Zap },
                { value: "coding",    label: "Coding",    icon: Code2 },
                { value: "academics", label: "Academics", icon: BookOpen },
                { value: "projects",  label: "Projects",  icon: Briefcase },
                { value: "resume",    label: "Resume",    icon: FileText },
                { value: "ai",        label: "AI Report", icon: Brain },
              ].map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="text-xs font-medium px-3 py-2 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 sm:flex-1"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </TabsTrigger>
              ))}
            </TabsList>

            {/* OVERVIEW */}
            <TabsContent value="overview" className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Problems", value: problems, sub: null as string | null, icon: Code2, color: "text-violet-500" },
                  { label: "Readiness", value: `${readiness}%`, sub: null as string | null, icon: Target, color: "text-emerald-500" },
                  { label: "Rating", value: rating || "—", sub: null as string | null, icon: Trophy, color: "text-amber-500" },
                  { label: "Contributions", value: contrib, sub: repos !== null ? `${repos} repos` : null, icon: Github, color: "text-foreground" },
                ].map(s => (
                  <Card key={s.label}>
                    <CardContent className="p-4 text-center space-y-0.5">
                      <s.icon className={`h-5 w-5 mx-auto mb-1 ${s.color}`} />
                      <p className={`text-2xl font-bold tabular-nums ${s.color}`}>{s.value}</p>
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                      {s.sub && <p className="text-xs text-muted-foreground/80">{s.sub}</p>}
                    </CardContent>
                  </Card>
                ))}
              </div>
              <Card>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Email:</span>
                    <span className="font-medium">{student.email || "Not provided"}</span>
                  </div>
                  {student.phone && (
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">Phone:</span>
                      <span className="font-medium tabular-nums">{student.phone}</span>
                    </div>
                  )}
                  {student.location && (
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">Location:</span>
                      <span className="font-medium">{student.location}</span>
                    </div>
                  )}
                  {student.bio && (
                    <p className="text-xs text-muted-foreground border-t border-border/60 pt-2.5 leading-relaxed">
                      {student.bio}
                    </p>
                  )}
                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Graduation:</span>
                    <span className="font-medium">{student.year ?? "Not recorded"}{student.degree ? ` · ${student.degree}` : ""}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Activity:</span>
                    <Badge className="text-xs">{student.activityLevel ?? "Low"}</Badge>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Star className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Rank:</span>
                    <Badge className="text-xs">{student.overallRank ?? "Beginner"}</Badge>
                  </div>
                  {(student.linkedinUrl || student.githubUrl || student.portfolioUrl) && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-border/60">
                      {student.linkedinUrl && (
                        <Button asChild size="sm" variant="outline" className="h-7 text-xs gap-1">
                          <a href={student.linkedinUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3 w-3" /> LinkedIn
                          </a>
                        </Button>
                      )}
                      {student.githubUrl && (
                        <Button asChild size="sm" variant="outline" className="h-7 text-xs gap-1">
                          <a href={student.githubUrl} target="_blank" rel="noopener noreferrer">
                            <Github className="h-3 w-3" /> GitHub
                          </a>
                        </Button>
                      )}
                      {student.portfolioUrl && (
                        <Button asChild size="sm" variant="outline" className="h-7 text-xs gap-1">
                          <a href={student.portfolioUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3 w-3" /> Portfolio
                          </a>
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Placement Readiness</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-muted-foreground">Overall Score</span>
                    <span className={`font-bold ${SCORE_COLOR(readiness)}`}>{readiness}%</span>
                  </div>
                  <Progress value={readiness} className="h-2" />
                  <p className="text-xs text-muted-foreground">
                    Based on problems solved, ratings, GitHub activity, and platform diversity
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            {/* SKILLS */}
            <TabsContent value="skills" className="space-y-4">
              {(student.skills?.length ?? 0) === 0 ? (
                <Card><CardContent className="py-12 text-center text-muted-foreground">No skills added yet</CardContent></Card>
              ) : (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Reported Technical Skills ({student.skills.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    {(student.skills ?? []).map((skill: string) => (
                      <Badge key={skill} variant="secondary" className="text-xs px-2.5 py-1">
                        {skill}
                      </Badge>
                    ))}
                  </CardContent>
                </Card>
              )}
              {(student.certifications?.length ?? 0) > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Certifications ({student.certifications.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {student.certifications.map((cert: any, i: number) => (
                      <div key={i} className="rounded-lg border border-border p-3 text-xs">
                        <p className="font-semibold text-foreground">{typeof cert === "string" ? cert : cert?.name || cert?.title || "Certification"}</p>
                        {typeof cert === "object" && (cert?.issuer || cert?.date) && (
                          <p className="text-muted-foreground mt-0.5">{[cert.issuer, cert.date].filter(Boolean).join(" · ")}</p>
                        )}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* CODING */}
            <TabsContent value="coding" className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: "LeetCode", value: student.linkedPlatforms?.includes("leetcode") ? "Connected" : "Not linked", connected: student.linkedPlatforms?.includes("leetcode") },
                  { label: "Codeforces", value: student.linkedPlatforms?.includes("codeforces") ? "Connected" : "Not linked", connected: student.linkedPlatforms?.includes("codeforces") },
                  { label: "GitHub", value: student.linkedPlatforms?.includes("github") ? "Connected" : "Not linked", connected: student.linkedPlatforms?.includes("github") },
                  { label: "CodeChef", value: student.linkedPlatforms?.includes("codechef") ? "Connected" : "Not linked", connected: student.linkedPlatforms?.includes("codechef") },
                  { label: "HackerRank", value: student.linkedPlatforms?.includes("hackerrank") ? "Connected" : "Not linked", connected: student.linkedPlatforms?.includes("hackerrank") },
                ].map(p => (
                  <Card key={p.label}>
                    <CardContent className="p-4 flex items-center gap-3">
                      {p.connected
                        ? <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                        : <XCircle className="h-4 w-4 text-muted-foreground shrink-0" />}
                      <div>
                        <p className="text-sm font-medium">{p.label}</p>
                        <p className={`text-xs ${p.connected ? "text-emerald-500" : "text-muted-foreground"}`}>{p.value}</p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Total Problems", value: problems, color: "text-violet-500" },
                  { label: "Contests", value: student.contestsAttended ?? 0, color: "text-amber-500" },
                  { label: "Contributions", value: contrib, color: "text-emerald-500" },
                  { label: "Repositories", value: repos !== null ? repos : "—", color: "text-foreground" },
                ].map(s => (
                  <Card key={s.label}>
                    <CardContent className="p-4 text-center">
                      <p className={`text-2xl font-bold tabular-nums ${s.color}`}>{s.value}</p>
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {/* Per-platform real stats */}
              {Array.isArray(student.platformDetails) && student.platformDetails.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Connected Platform Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {student.platformDetails.map((p: any) => (
                      <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                        <div>
                          <p className="font-semibold text-foreground capitalize">{p.id}</p>
                          <p className="text-muted-foreground">@{p.username || "—"}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 tabular-nums text-muted-foreground">
                          {p.solved !== null && <span>Solved: <strong className="text-foreground">{p.solved}</strong></span>}
                          {p.rating !== null && <span>Rating: <strong className="text-foreground">{p.rating}</strong></span>}
                          {p.contests !== null && <span>Contests: <strong className="text-foreground">{p.contests}</strong></span>}
                          {p.contributions !== null && <span>Contributions: <strong className="text-foreground">{p.contributions}</strong></span>}
                          {p.repos !== null && <span>Repos: <strong className="text-foreground">{p.repos}</strong></span>}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* GitHub public repositories */}
              {Array.isArray(student.githubRepositories) && student.githubRepositories.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">GitHub Repositories ({student.githubRepositories.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2 sm:grid-cols-2">
                    {student.githubRepositories.map((r: any, idx: number) => (
                      <div key={r.url || r.name || idx} className="rounded-lg border border-border p-3 space-y-1 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-foreground truncate">{r.name}</span>
                          {r.url && (
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground shrink-0">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        {r.description && <p className="text-muted-foreground line-clamp-2">{r.description}</p>}
                        <p className="text-muted-foreground/80">
                          {[r.language && r.language !== "Unknown" ? r.language : null, `★ ${r.stars ?? 0}`, `Forks ${r.forks ?? 0}`].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* ACADEMICS */}
            <TabsContent value="academics" className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "CGPA", value: student.cgpa ?? "Not recorded", icon: Award, color: "text-violet-500" },
                  { label: "Branch", value: student.department ?? "Not recorded", icon: BookOpen, color: "text-amber-500" },
                  { label: "Graduation Year", value: student.year ?? "Not recorded", icon: Calendar, color: "text-emerald-500" },
                  { label: "Backlogs", value: student.backlogs ?? "Not recorded", icon: AlertCircle, color: "text-rose-500" },
                ].map(s => (
                  <Card key={s.label}>
                    <CardContent className="p-4 flex items-center gap-3">
                      <s.icon className={`h-5 w-5 ${s.color}`} />
                      <div>
                        <p className="text-xs text-muted-foreground">{s.label}</p>
                        <p className="font-bold text-foreground">{s.value}</p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {student.degree && (
                <Card>
                  <CardContent className="p-4 text-sm">
                    <span className="text-muted-foreground">Degree: </span>
                    <span className="font-semibold text-foreground">{student.degree}</span>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* PROJECTS */}
            <TabsContent value="projects" className="space-y-3">
              {(student.projects?.length ?? 0) === 0 ? (
                <Card><CardContent className="py-12 text-center text-muted-foreground">No projects listed yet</CardContent></Card>
              ) : (
                student.projects.map((project: any, i: number) => (
                  <Card key={i}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-sm">{project.name || project.title || "Project"}</h3>
                        {project.url || project.githubUrl ? (
                          <a
                            href={project.url || project.githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground shrink-0"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Link
                          </a>
                        ) : null}
                      </div>
                      {project.description && <p className="text-xs text-muted-foreground">{project.description}</p>}
                      {Array.isArray(project.techStack) && project.techStack.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {project.techStack.map((tech: string) => (
                            <Badge key={tech} variant="secondary" className="text-xs">{tech}</Badge>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
              {(student.experience?.length ?? 0) > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Experience & Internships ({student.experience.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {student.experience.map((exp: any, i: number) => (
                      <div key={i} className="rounded-lg border border-border p-3 text-xs space-y-0.5">
                        <p className="font-semibold text-foreground">{exp?.role || exp?.title || "Experience"}</p>
                        {exp?.company && <p className="text-muted-foreground">{exp.company}{exp.duration ? ` · ${exp.duration}` : ""}</p>}
                        {exp?.description && <p className="text-muted-foreground pt-1">{exp.description}</p>}
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* RESUME */}
            <TabsContent value="resume" className="space-y-4">
              <Card>
                <CardContent className="p-6 text-center space-y-3">
                  <FileText className="h-12 w-12 mx-auto text-muted-foreground/40" />
                  <p className="font-medium text-foreground">
                    {student.resumeFileName || (student.hasResume ? "Student Resume" : "No resume uploaded yet")}
                  </p>
                  {(student.hasResumeFile || student.resumeUrl) ? (
                    <Button variant="outline" asChild>
                      <a
                        href={student.hasResumeFile ? `/api/college/students/${student.id}/resume` : student.resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="gap-2"
                      >
                        <ExternalLink className="h-4 w-4" /> View / Download Resume
                      </a>
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground">Student has not uploaded a resume yet.</p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* AI REPORT */}
            <TabsContent value="ai" className="space-y-4">
              <Card className="border-violet-500/30 bg-violet-500/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Brain className="h-4 w-4 text-violet-500" /> AI Placement Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-center py-2">
                    <p className="text-4xl font-black text-violet-500">{readiness}%</p>
                    <p className="text-sm text-muted-foreground">Placement Probability</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-emerald-500 uppercase tracking-wide">Strength Areas</p>
                    {aiStrengths.map(s => (
                      <div key={s} className="flex items-center gap-2 text-sm">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span>{s}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 mt-2">
                    <p className="text-xs font-semibold text-red-500 uppercase tracking-wide">Weak Areas</p>
                    {aiWeaknesses.map(w => (
                      <div key={w} className="flex items-center gap-2 text-sm">
                        <AlertCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 mt-2">
                    <p className="text-xs font-semibold text-blue-500 uppercase tracking-wide">Recommended Actions</p>
                    {problems < 150 && <p className="text-xs text-muted-foreground">{"->"} Solve at least 150 problems on LeetCode</p>}
                    {contrib < 50 && <p className="text-xs text-muted-foreground">{"->"} Increase GitHub contributions</p>}
                    {rating < 1400 && <p className="text-xs text-muted-foreground">{"->"} Participate in more competitive programming contests</p>}
                    {(student.platformCount ?? 0) < 3 && <p className="text-xs text-muted-foreground">{"->"} Link more coding platforms</p>}
                    <p className="text-xs text-muted-foreground">{"->"} Build 2-3 portfolio projects</p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  )
}
