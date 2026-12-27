"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/frontend/components/ui/sheet"
import { Avatar, AvatarFallback } from "@/frontend/components/ui/avatar"
import { Badge } from "@/frontend/components/ui/badge"
import { Button } from "@/frontend/components/ui/button"
import { Textarea } from "@/frontend/components/ui/textarea"
import {
  Loader2,
  ExternalLink,
  BookmarkCheck,
  GraduationCap,
  Briefcase,
  Globe,
  FileText,
  Award,
  Code2,
  GitCompareArrows,
  CalendarDays,
  Mail,
  X,
  FolderGit2,
} from "lucide-react"
import { toast } from "sonner"
import {
  AvailabilityBadge,
  AvailabilityValue,
} from "@/frontend/components/recruiter/availability-badge"
import {
  formatSyncTimestamp,
  type PlatformRatingSnapshot,
} from "@/shared/recruiter-utils"

interface CandidateOverviewSheetProps {
  candidateId: string | null
  onClose: () => void
  shortlists: { _id: string; name: string }[]
  onToggleCompare?: (candidateId: string) => void
  isCompared?: boolean
}

interface StudentDetail {
  _id: string
  name: string
  email?: string
  college?: string
  collegeCode?: string
  branch?: string
  degree?: string
  graduationYear?: number
  rollNumber?: string
  skills?: string[]
  isOpenToWork?: boolean
  linkedinUrl?: string
  githubUrl?: string
  portfolioUrl?: string
  resumeUrl?: string | null
  resumeFilename?: string | null
  projects?: Array<{ title?: string; name?: string; description?: string; githubUrl?: string; link?: string; techStack?: string[] }>
  experience?: Array<{ title?: string; role?: string; company?: string; duration?: string; description?: string }>
  certifications?: Array<{ name?: string; title?: string; issuer?: string; date?: string }>
  latestSync?: string | null
  stats?: {
    totalProblems?: number | null
    easyProblems?: number | null
    mediumProblems?: number | null
    hardProblems?: number | null
    githubContributions?: number | null
    contestsParticipated?: number | null
  }
  platformSnapshots?: Record<string, PlatformRatingSnapshot>
}

const ORDERED_PLATFORMS = [
  "leetcode",
  "codechef",
  "codeforces",
  "geeksforgeeks",
  "hackerrank",
  "hackerearth",
  "atcoder",
  "github",
]

export function CandidateOverviewSheet({
  candidateId,
  onClose,
  shortlists,
  onToggleCompare,
  isCompared = false,
}: CandidateOverviewSheetProps) {
  const [student, setStudent] = useState<StudentDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [note, setNote] = useState("")

  useEffect(() => {
    if (!candidateId) {
      setStudent(null)
      setNote("")
      return
    }
    setLoading(true)
    fetch(`/api/recruiter/students/${candidateId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStudent(d?.student ?? null))
      .catch(() => toast.error("Failed to load candidate profile"))
      .finally(() => setLoading(false))
  }, [candidateId])

  const addToShortlist = async (shortlistId: string) => {
    if (!student) return
    setAddingTo(shortlistId)
    try {
      const res = await fetch(`/api/recruiter/shortlists/${shortlistId}/candidates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student._id,
          name: student.name,
          college: student.college || student.collegeCode || "",
          branch: student.branch || "",
          year: student.graduationYear,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) toast.error(data.error ?? "Failed to add candidate")
      else toast.success(`${student.name} added to talent pool`)
    } catch {
      toast.error("Failed to add to talent pool")
    } finally {
      setAddingTo(null)
    }
  }

  const snapshots = student?.platformSnapshots ?? {}
  const connectedCount = Object.values(snapshots).filter(
    (s) => s.availability !== "not_connected",
  ).length

  const displayPlatforms = ORDERED_PLATFORMS.map((id) => snapshots[id]).filter(Boolean)

  return (
    <Sheet open={Boolean(candidateId)} onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent
        showCloseButton={false}
        className="w-full sm:max-w-[760px] p-0 flex flex-col gap-0 overflow-hidden"
      >
        {/* Sticky Candidate Header */}
        <SheetHeader className="sticky top-0 z-10 border-b border-border bg-card px-6 py-4 text-left shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <Avatar className="h-12 w-12 shrink-0">
                <AvatarFallback className="bg-muted text-foreground font-semibold text-sm">
                  {(student?.name || "?")
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-semibold text-foreground truncate">
                  {loading ? "Loading candidate..." : student?.name || "Candidate unavailable"}
                </SheetTitle>
                <SheetDescription className="text-xs mt-0.5 truncate">
                  {student
                    ? [
                        student.college || student.collegeCode,
                        student.branch,
                        student.graduationYear ? `Class of ${student.graduationYear}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Institution not recorded"
                    : "Review verified coding profiles, skills, and portfolio details."}
                </SheetDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="Close candidate profile"
              className="h-8 w-8 p-0 shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </SheetHeader>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" aria-hidden="true" />
            </div>
          ) : !student ? (
            <div className="rounded-xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
              Candidate profile could not be loaded or is not available.
            </div>
          ) : (
            <>
              {/* Section A: Candidate Overview */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">A. Candidate Overview</h3>
                <div className="rounded-xl border border-border bg-muted/15 p-4 space-y-3 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    {student.isOpenToWork ? (
                      <Badge variant="outline" className="text-xs border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                        Open to Work
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs text-muted-foreground">
                        Availability Not Listed
                      </Badge>
                    )}
                    {student.degree && <Badge variant="outline" className="text-xs">{student.degree}</Badge>}
                    {student.branch && <Badge variant="outline" className="text-xs">{student.branch}</Badge>}
                    {student.graduationYear && (
                      <Badge variant="outline" className="text-xs">Class of {student.graduationYear}</Badge>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {student.college || student.collegeCode || "Institution not recorded"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {student.email || "Contact not shared"}
                    </span>
                    {student.rollNumber && (
                      <span className="inline-flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Roll No: {student.rollNumber}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Last sync: {student.latestSync ? formatSyncTimestamp(student.latestSync) : "Never synced"}
                    </span>
                  </div>
                </div>
              </section>

              {/* Section B: Technical Skills */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">B. Technical Skills</h3>
                  <span className="text-xs text-muted-foreground">Self-reported by candidate</span>
                </div>
                {student.skills && student.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {student.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border border-border bg-card px-2.5 py-1 text-xs text-foreground"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                    No technical skills reported on this profile.
                  </p>
                )}
              </section>

              {/* Section C: Coding Performance (Platform-Specific — NO Combined Rating Scale) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">C. Coding Performance</h3>
                  <span className="text-xs text-muted-foreground">
                    {connectedCount} platform{connectedCount === 1 ? "" : "s"} connected
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-xs text-muted-foreground">Reported Problems Solved</p>
                    <div className="mt-1 text-xl">
                      <AvailabilityValue
                        value={connectedCount > 0 ? (student.stats?.totalProblems ?? null) : null}
                        state={connectedCount > 0 ? (student.stats?.totalProblems != null ? "value" : "not_available") : "not_connected"}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Cross-platform overlap possible</p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-xs text-muted-foreground">Contests Attended</p>
                    <div className="mt-1 text-xl">
                      <AvailabilityValue
                        value={connectedCount > 0 ? (student.stats?.contestsParticipated ?? null) : null}
                        state={connectedCount > 0 ? (student.stats?.contestsParticipated != null ? "value" : "not_available") : "not_connected"}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Across connected judges</p>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-xs text-muted-foreground">GitHub Contributions</p>
                    <div className="mt-1 text-xl">
                      <AvailabilityValue
                        value={
                          snapshots.github?.extraMetrics.find((m) => m.label === "Contributions")?.value ?? null
                        }
                        state={
                          snapshots.github?.extraMetrics.find((m) => m.label === "Contributions")?.state ??
                          "not_connected"
                        }
                      />
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Last 12 months if synced</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Platform ratings are intentionally kept separate below because CodeChef, Codeforces, and LeetCode use incompatible scales.
                </p>
              </section>

              {/* Section D: Platform Breakdown */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">D. Platform Breakdown</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {displayPlatforms.map((snap) => (
                    <div key={snap.id} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Code2 className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">{snap.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {snap.username ? `@${snap.username}` : "No account linked"}
                            </p>
                          </div>
                        </div>
                        <AvailabilityBadge state={snap.availability} />
                      </div>

                      {snap.availability !== "not_connected" && (
                        <>
                          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-1 border-t border-border/60">
                            {snap.extraMetrics.map((m) => (
                              <div key={m.label} className="flex flex-col">
                                <dt className="text-muted-foreground">{m.label}</dt>
                                <dd className="mt-0.5">
                                  <AvailabilityValue value={m.value} state={m.state} />
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <p className="text-xs text-muted-foreground pt-1 border-t border-border/60">
                            Last synced: {snap.lastSync ? formatSyncTimestamp(snap.lastSync) : "Awaiting sync"}
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Section E: Professional Portfolio */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">E. Professional Portfolio</h3>
                <div className="space-y-3">
                  {/* Resume & Links */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                        <FileText className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        Resume: {student.resumeFilename || (student.resumeUrl ? "Uploaded Resume" : "Not Available")}
                      </span>
                      {student.resumeUrl ? (
                        <Button asChild variant="outline" size="sm" className="h-7 text-xs gap-1">
                          <a href={student.resumeUrl} target="_blank" rel="noopener noreferrer">
                            Open <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </Button>
                      ) : (
                        <AvailabilityBadge state="not_available" />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-3 pt-1">
                      {student.linkedinUrl && (
                        <a href={student.linkedinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400 hover:underline">
                          <Globe className="h-3.5 w-3.5" aria-hidden="true" /> LinkedIn
                        </a>
                      )}
                      {student.githubUrl && (
                        <a href={student.githubUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400 hover:underline">
                          <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" /> GitHub
                        </a>
                      )}
                      {student.portfolioUrl && (
                        <a href={student.portfolioUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-400 hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Portfolio
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Projects */}
                  <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                    <p className="text-xs font-semibold text-foreground">Projects ({student.projects?.length ?? 0})</p>
                    {student.projects && student.projects.length > 0 ? (
                      <ul className="space-y-2.5 text-xs">
                        {student.projects.map((p, i) => (
                          <li key={i} className="rounded-lg bg-muted/25 p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground">{p.title || p.name || `Project ${i + 1}`}</span>
                              {(p.githubUrl || p.link) && (
                                <a href={p.githubUrl || p.link} target="_blank" rel="noopener noreferrer" className="text-violet-700 dark:text-violet-400 hover:underline inline-flex items-center gap-1">
                                  Link <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              )}
                            </div>
                            {p.description && <p className="text-muted-foreground leading-relaxed">{p.description}</p>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground">No projects listed on this profile.</p>
                    )}
                  </div>

                  {/* Experience & Certifications */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                      <p className="text-xs font-semibold text-foreground">Experience ({student.experience?.length ?? 0})</p>
                      {student.experience && student.experience.length > 0 ? (
                        <ul className="space-y-2 text-xs">
                          {student.experience.map((ex, i) => (
                            <li key={i} className="space-y-0.5">
                              <p className="font-medium text-foreground">{ex.role || ex.title || "Role"}</p>
                              <p className="text-muted-foreground">{[ex.company, ex.duration].filter(Boolean).join(" · ")}</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-muted-foreground">No experience recorded.</p>
                      )}
                    </div>
                    <div className="rounded-xl border border-border bg-card p-4 space-y-2">
                      <p className="text-xs font-semibold text-foreground inline-flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        Certifications ({student.certifications?.length ?? 0})
                      </p>
                      {student.certifications && student.certifications.length > 0 ? (
                        <ul className="space-y-2 text-xs">
                          {student.certifications.map((cert, i) => (
                            <li key={i} className="space-y-0.5">
                              <p className="font-medium text-foreground">{cert.name || cert.title || "Certification"}</p>
                              <p className="text-muted-foreground">{[cert.issuer, cert.date].filter(Boolean).join(" · ")}</p>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-muted-foreground">No certifications recorded.</p>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Section F: Recruiter Actions */}
              <section className="space-y-3 pb-2">
                <h3 className="text-sm font-semibold text-foreground">F. Recruiter Actions</h3>
                <div className="rounded-xl border border-border bg-card p-4 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {onToggleCompare && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-xs"
                        onClick={() => onToggleCompare(student._id)}
                      >
                        <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                        {isCompared ? "Remove from Compare" : "Compare Candidate"}
                      </Button>
                    )}
                    <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
                      <Link href="/recruiter/interviews">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        Schedule Interview
                      </Link>
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">Add to Talent Pool</p>
                    {shortlists.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No talent pools available yet. Create one in Talent Pools.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {shortlists.map((list) => (
                          <Button
                            key={list._id}
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            disabled={addingTo === list._id}
                            onClick={() => void addToShortlist(list._id)}
                          >
                            {addingTo === list._id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {list.name}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="recruiter-drawer-note" className="text-xs font-medium text-foreground">
                      Internal Note (draft)
                    </label>
                    <Textarea
                      id="recruiter-drawer-note"
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Jot observations during candidate review. Persistent notes save inside Talent Pools or Applicant Pipeline."
                      className="text-xs"
                    />
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
