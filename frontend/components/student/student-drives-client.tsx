"use client"

import { useEffect, useState, useMemo } from "react"
import { Button } from "@/frontend/components/ui/button"
import { DriveApplyDialog } from "@/frontend/components/student/drive-apply-dialog"
import { toast } from "sonner"
import Link from "next/link"
import {
  Briefcase,
  MapPin,
  Calendar,
  Users,
  CheckCircle2,
  Clock,
  Loader2,
  Building2,
  Star,
  Globe,
  FileText,
  ArrowRight,
  Trophy,
  XCircle,
  Sparkles,
} from "lucide-react"
import { isOpportunityExpired } from "@/shared/student-metrics"

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: "Applications Open", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  applications_open: { label: "Applications Open", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  assessment: { label: "Assessment Phase", color: "bg-violet-500/10 text-violet-700 dark:text-violet-400" },
  shortlisted: { label: "Shortlisting Done", color: "bg-blue-500/10 text-blue-700 dark:text-blue-400" },
  screening: { label: "Screening", color: "bg-pink-500/10 text-pink-700 dark:text-pink-400" },
  interviews: { label: "Interviews", color: "bg-purple-500/10 text-purple-700 dark:text-purple-400" },
  offer_processing: { label: "Offer Processing", color: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  completed: { label: "Completed", color: "bg-muted text-muted-foreground" },
  cancelled: { label: "Cancelled", color: "bg-rose-500/10 text-rose-700 dark:text-rose-400" },
}

const MY_STATUS: Record<string, { label: string; color: string; icon: any }> = {
  applied: { label: "Applied", color: "text-blue-600 dark:text-blue-400", icon: Clock },
  shortlisted: { label: "Shortlisted", color: "text-emerald-600 dark:text-emerald-400", icon: CheckCircle2 },
  rejected: { label: "Not Selected", color: "text-rose-600 dark:text-rose-400", icon: XCircle },
  hired: { label: "Selected", color: "text-violet-600 dark:text-violet-400", icon: Trophy },
  offer_sent: { label: "Offer Sent", color: "text-amber-600 dark:text-amber-400", icon: Sparkles },
}

function isOnCampus(drive: any, student: any): boolean {
  if (!student?.collegeCode) return false
  return (
    drive.postedByRole === "college" ||
    drive.collegeCode === student.collegeCode ||
    drive.eligibility?.collegeCodes?.includes(student.collegeCode)
  )
}

export function StudentDrivesClient({ student }: { student: any }) {
  const [drives, setDrives] = useState<any[]>([])
  const [myDrives, setMyDrives] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState<string | null>(null)
  const [driveModal, setDriveModal] = useState<any | null>(null)
  const [applied, setApplied] = useState<Set<string>>(new Set())
  const [activeTab, setActiveTab] = useState<"available" | "campus" | "offcampus" | "closed" | "mine">("available")

  useEffect(() => {
    Promise.all([
      fetch("/api/drives", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { drives: [] })),
      fetch("/api/student/my-drives", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { drives: [] })),
    ])
      .then(([avail, mine]) => {
        setDrives(avail.drives || [])
        const myList = mine.drives || []
        setMyDrives(myList)
        setApplied(new Set(myList.map((d: any) => d._id)))
      })
      .finally(() => setLoading(false))
  }, [])

  const openDrives = useMemo(
    () => drives.filter((d) => !isOpportunityExpired(d.applicationDeadline, d.status)),
    [drives],
  )
  const closedDrives = useMemo(
    () => drives.filter((d) => isOpportunityExpired(d.applicationDeadline, d.status)),
    [drives],
  )

  function applyToDrive(drive: any) {
    if (isOpportunityExpired(drive.applicationDeadline, drive.status)) {
      toast.error("Application closed — the deadline for this drive has passed.")
      return
    }
    setDriveModal(drive)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Tab switcher */}
      <div className="flex flex-wrap gap-1 border-b border-border pb-px">
        {[
          { id: "available", label: `Open Drives (${openDrives.length})` },
          { id: "campus", label: `On-Campus (${openDrives.filter((d) => isOnCampus(d, student)).length})` },
          { id: "offcampus", label: `Off-Campus (${openDrives.filter((d) => !isOnCampus(d, student)).length})` },
          { id: "closed", label: `Closed (${closedDrives.length})` },
          { id: "mine", label: `My Applications (${myDrives.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as any)}
            className={`px-4 py-2 text-xs sm:text-sm font-medium border-b-2 -mb-px transition-colors ${
              activeTab === t.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* MY APPLICATIONS (preserved even after drive expires) */}
      {activeTab === "mine" &&
        (myDrives.length === 0 ? (
          <div className="text-center py-20 rounded-2xl border border-dashed border-border bg-card">
            <Briefcase className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">No applications yet</p>
            <p className="text-xs text-muted-foreground mt-1">Apply to an open drive to track your status here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {myDrives.map((d: any) => {
              const st = MY_STATUS[d.myStatus] ?? MY_STATUS.applied
              const StIcon = st.icon
              return (
                <div key={d._id} className="rounded-2xl border border-border bg-card p-4 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-sm font-bold text-primary shrink-0">
                    {d.companyName?.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground">{d.title}</p>
                    <p className="text-xs text-primary">{d.companyName}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span>{d.type}</span>
                      {d.appliedAt && <span>Applied {new Date(d.appliedAt).toLocaleDateString()}</span>}
                    </div>
                    {d.assessmentScore != null && (
                      <p className="text-xs mt-1">
                        <span className="text-violet-600 dark:text-violet-400 font-semibold">Assessment: {d.assessmentScore}%</span>
                        {d.assessmentRank && <span className="text-amber-600 dark:text-amber-400 font-semibold ml-2">Rank #{d.assessmentRank}</span>}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <span className={`flex items-center gap-1 text-xs font-semibold ${st.color}`}>
                      <StIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {st.label}
                    </span>
                    {d.status === "assessment" && d.assessmentId && d.myStatus === "applied" && (
                      <Button asChild size="sm" variant="outline" className="gap-1 text-xs h-8">
                        <Link href={`/student/assessment/${d._id}`}>
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Take Test
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ))}

      {/* OPEN / ON-CAMPUS / OFF-CAMPUS / CLOSED DRIVES */}
      {activeTab !== "mine" && (() => {
        const filtered =
          activeTab === "closed"
            ? closedDrives
            : activeTab === "campus"
              ? openDrives.filter((d) => isOnCampus(d, student))
              : activeTab === "offcampus"
                ? openDrives.filter((d) => !isOnCampus(d, student))
                : openDrives

        if (filtered.length === 0) {
          return (
            <div className="text-center py-20 rounded-2xl border border-dashed border-border bg-card">
              <Briefcase className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">
                {activeTab === "closed"
                  ? "No closed drives"
                  : activeTab === "campus"
                    ? "No open on-campus drives from your college yet"
                    : activeTab === "offcampus"
                      ? "No open off-campus drives right now"
                      : "No open drives right now"}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Expired drives are automatically moved to the Closed tab.
              </p>
            </div>
          )
        }

        return (
          <div className="space-y-4">
            {filtered.map((drive) => {
              const expired = isOpportunityExpired(drive.applicationDeadline, drive.status)
              const cfg = expired
                ? { label: "Application Closed", color: "bg-muted text-muted-foreground" }
                : STATUS_LABELS[drive.status] ?? STATUS_LABELS.active
              const isApplied = applied.has(drive._id)
              const campus = isOnCampus(drive, student)
              const hasAssessment = drive.status === "assessment" && drive.assessmentId
              const deadline = drive.applicationDeadline ? new Date(drive.applicationDeadline) : null

              return (
                <div
                  key={drive._id}
                  className={`rounded-2xl border bg-card p-5 transition-colors ${campus ? "border-emerald-500/25" : "border-border"}`}
                >
                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 text-sm font-bold text-primary">
                      {drive.companyName?.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0 w-full">
                      <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold text-foreground">{drive.title}</h3>
                            <span
                              className={`text-xs font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                                campus
                                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20"
                                  : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20"
                              }`}
                            >
                              {campus ? <Building2 className="h-3 w-3" aria-hidden="true" /> : <Globe className="h-3 w-3" aria-hidden="true" />}
                              {campus ? "On-Campus" : "Off-Campus"}
                            </span>
                          </div>
                          <p className="text-xs text-primary font-medium mt-0.5">{drive.companyName}</p>
                        </div>
                        <span className={`shrink-0 text-xs font-medium px-2.5 py-1 rounded-full ${cfg.color}`}>
                          {cfg.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mt-2">
                        <span className="flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" aria-hidden="true" />{drive.type}</span>
                        <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{drive.location}</span>
                        {drive.salary && <span className="flex items-center gap-1"><Star className="h-3.5 w-3.5" aria-hidden="true" />{drive.salary}</span>}
                        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" />{drive.openPositions ?? 1} position{(drive.openPositions ?? 1) > 1 ? "s" : ""}</span>
                        {deadline && !Number.isNaN(deadline.getTime()) && (
                          <span className={`flex items-center gap-1 ${expired ? "text-rose-600 dark:text-rose-400 font-medium" : ""}`}>
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {expired ? `Closed ${deadline.toLocaleDateString()}` : `Deadline: ${deadline.toLocaleDateString()}`}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-border">
                        {isApplied ? (
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Applied
                          </span>
                        ) : expired ? (
                          <Button type="button" size="sm" disabled className="gap-1.5 text-xs bg-muted text-muted-foreground border border-border cursor-not-allowed">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Application Closed
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => void applyToDrive(drive)} disabled={applying === drive._id} className="gap-1.5 text-xs">
                            {applying === drive._id ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                            Apply Now
                          </Button>
                        )}
                        {hasAssessment && isApplied && (
                          <Button asChild size="sm" variant="outline" className="gap-1.5 text-xs">
                            <Link href={`/student/assessment/${drive._id}`}>
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" /> Take Assessment
                            </Link>
                          </Button>
                        )}
                        <span className="text-xs text-muted-foreground ml-auto tabular-nums">{drive.applicationCount || 0} applied</span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )
      })()}

      <DriveApplyDialog
        open={Boolean(driveModal)}
        onOpenChange={(open) => !open && setDriveModal(null)}
        drive={
          driveModal
            ? {
                id: driveModal._id,
                title: driveModal.title,
                companyName: driveModal.companyName,
                requiresResume: driveModal.requiresResume !== false,
              }
            : null
        }
        onSubmitted={() => {
          if (driveModal?._id) setApplied((prev) => new Set([...prev, driveModal._id]))
        }}
      />
    </div>
  )
}
