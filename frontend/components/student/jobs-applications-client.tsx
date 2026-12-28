"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  Briefcase,
  Bookmark,
  BookmarkCheck,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  Wallet,
  AlertCircle,
  Send,
  GraduationCap,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { DriveApplyDialog } from "@/frontend/components/student/drive-apply-dialog"
import {
  evaluateJobMatchVisibility,
  extractDashboardMetrics,
  formatShortDate,
} from "@/frontend/components/student/dashboard/helpers"
import { isOpportunityExpired } from "@/shared/student-metrics"

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const GUEST_PROFILE_KEY = "codehiring-guest-profile"
const SAVED_JOBS_KEY = "codehiring-saved-jobs"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i

interface UnifiedOpportunity {
  id: string
  source: "job" | "drive"
  title: string
  companyName: string
  location: string
  type: string
  salary: string
  description: string
  skills: string[]
  matchedSkills: string[]
  missingSkills: string[]
  minProblems: number
  minRating: number
  matchScore: number | null
  deadline: string | null
  applyUrl: string | null
  postedByRole: string
  hasApplied: boolean
  myStatus: string | null
  applicationsCount: number | null
  createdAt: string | null
  isExpired: boolean
  status?: string | null
}

interface ApplicationItem {
  id: string
  source: "job" | "drive"
  title: string
  companyName: string
  location: string
  type: string
  salary: string
  status: string
  appliedAt: string | null
  deadline: string | null
  assessmentId?: string | null
  assessmentScore?: number | null
  assessmentRank?: number | null
}

const PIPELINE_BUCKETS: Array<{
  key: string
  label: string
  matches: (status: string) => boolean
  badgeClass: string
}> = [
  {
    key: "applied",
    label: "Applied",
    matches: (s) => s === "applied",
    badgeClass: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/25",
  },
  {
    key: "review",
    label: "Under Review",
    matches: (s) => ["review", "screening", "assessment_invited", "assessment_completed", "under_review"].includes(s),
    badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  },
  {
    key: "shortlisted",
    label: "Shortlisted",
    matches: (s) => s === "shortlisted",
    badgeClass: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25",
  },
  {
    key: "interview",
    label: "Interview",
    matches: (s) => s.includes("interview"),
    badgeClass: "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25",
  },
  {
    key: "offered",
    label: "Offer / Hired",
    matches: (s) => ["offered", "offer", "accepted", "hired", "selected"].includes(s),
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  },
  {
    key: "rejected",
    label: "Rejected",
    matches: (s) => s === "rejected",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
  },
]

function formatStatusLabel(raw: string): string {
  const s = (raw || "applied").toLowerCase()
  const known: Record<string, string> = {
    applied: "Applied",
    assessment_invited: "Assessment Invited",
    assessment_completed: "Assessment Done",
    under_review: "Under Review",
    screening: "Screening",
    shortlisted: "Shortlisted",
    interview_scheduled: "Interview Scheduled",
    offered: "Offer Received",
    hired: "Hired",
    accepted: "Accepted",
    rejected: "Rejected",
  }
  return known[s] ?? s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function getStatusBadgeClass(raw: string): string {
  const s = (raw || "applied").toLowerCase()
  const bucket = PIPELINE_BUCKETS.find((b) => b.matches(s))
  return bucket?.badgeClass ?? "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/25"
}

function formatSalary(raw: string): string {
  const trimmed = (raw || "").trim()
  if (!trimmed) return "Not disclosed"
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed)
    return n > 0 ? `₹${n.toLocaleString("en-IN")}` : "Not disclosed"
  }
  if (/^\d+\s*-\s*\d+$/.test(trimmed)) {
    const [a, b] = trimmed.split("-").map((p) => Number(p.trim()))
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return `₹${a.toLocaleString("en-IN")} – ₹${b.toLocaleString("en-IN")}`
    }
  }
  return trimmed
}

function isPastDeadline(deadline: string | null, status?: string | null): boolean {
  return isOpportunityExpired(deadline, status)
}

export function JobsApplicationsClient({ student: initialStudent }: { student: any }) {
  const isGuestMode = !MONGO_ID_RE.test(String(initialStudent?._id ?? ""))
  const [student, setStudent] = useState(initialStudent)
  const [opportunities, setOpportunities] = useState<UnifiedOpportunity[]>([])
  const [closedOpportunities, setClosedOpportunities] = useState<UnifiedOpportunity[]>([])
  const [applications, setApplications] = useState<ApplicationItem[]>([])
  const [totalJobsCount, setTotalJobsCount] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [driveModal, setDriveModal] = useState<{ id: string; title: string; companyName?: string; requiresResume?: boolean } | null>(null)

  const [query, setQuery] = useState("")
  const [sourceFilter, setSourceFilter] = useState<"all" | "saved" | "job" | "drive" | "on_campus" | "off_campus" | "closed">("all")
  const [typeFilter, setTypeFilter] = useState<"all" | "full-time" | "internship">("all")
  const [appStatusFilter, setAppStatusFilter] = useState<string>("all")
  const [savedIds, setSavedIds] = useState<string[]>([])

  // Hydrate guest profile/platforms + saved bookmarks
  useEffect(() => {
    try {
      const savedRaw = window.localStorage.getItem(SAVED_JOBS_KEY)
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw)
        if (Array.isArray(parsed)) setSavedIds(parsed.filter((x) => typeof x === "string"))
      }
    } catch {
      // Ignore storage errors
    }

    if (!isGuestMode) return
    try {
      const rawProfile = window.localStorage.getItem(GUEST_PROFILE_KEY)
      const rawPlatforms = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
      const parsedProfile = rawProfile ? JSON.parse(rawProfile) : null
      const parsedPlatforms = rawPlatforms ? JSON.parse(rawPlatforms) : null
      setStudent((prev: any) => ({
        ...prev,
        ...(parsedProfile && typeof parsedProfile === "object" ? parsedProfile : {}),
        linkedPlatforms: {
          ...(prev?.linkedPlatforms || {}),
          ...(parsedPlatforms && typeof parsedPlatforms === "object" ? parsedPlatforms : {}),
        },
      }))
    } catch {
      // Ignore malformed storage
    }
  }, [isGuestMode])

  const toggleSave = useCallback((id: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      try {
        window.localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(next))
      } catch {
        // Ignore storage errors
      }
      toast.success(prev.includes(id) ? "Removed from saved roles." : "Saved for later.")
      return next
    })
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const jobsParams = new URLSearchParams()
      if (isGuestMode) {
        if (student?.collegeCode) jobsParams.set("collegeCode", String(student.collegeCode))
        if (student?.branch) jobsParams.set("branch", String(student.branch))
        if (student?.graduationYear) jobsParams.set("graduationYear", String(student.graduationYear))
        if (student?.degree) jobsParams.set("degree", String(student.degree))
      }
      const jobsUrl = jobsParams.toString() ? `/api/student/jobs?${jobsParams.toString()}` : "/api/student/jobs"

      const [jobsRes, drivesRes, appsRes] = await Promise.all([
        fetch(jobsUrl, { cache: "no-store" }),
        fetch("/api/drives", { cache: "no-store" }),
        fetch("/api/student/applications", { cache: "no-store" }),
      ])

      if (!jobsRes.ok && !drivesRes.ok) {
        throw new Error("Could not load jobs right now.")
      }

      const jobsJson = jobsRes.ok ? await jobsRes.json().catch(() => null) : null
      const drivesJson = drivesRes.ok ? await drivesRes.json().catch(() => null) : null
      const appsJson = appsRes.ok ? await appsRes.json().catch(() => null) : null

      const appList: ApplicationItem[] = Array.isArray(appsJson?.applications) ? appsJson.applications : []
      const appMap = new Map<string, ApplicationItem>()
      for (const a of appList) appMap.set(`${a.source}:${a.id}`, a)

      const mergedOpen: UnifiedOpportunity[] = []
      const mergedClosed: UnifiedOpportunity[] = []
      const pushOpportunity = (item: UnifiedOpportunity) => {
        if (item.isExpired) mergedClosed.push(item)
        else mergedOpen.push(item)
      }

      const mapJob = (j: any): UnifiedOpportunity | null => {
        const id = String(j._id ?? "")
        if (!id) return null
        const existingApp = appMap.get(`job:${id}`)
        const deadline = j.deadline ? String(j.deadline) : null
        const expired = Boolean(j.isExpired) || isOpportunityExpired(deadline, j.status)
        return {
          id,
          source: "job",
          title: String(j.title ?? "Untitled role"),
          companyName: String(j.companyName ?? "Company"),
          location: String(j.location ?? ""),
          type: String(j.type ?? "Full-time"),
          salary: String(j.salary ?? ""),
          description: String(j.description ?? ""),
          skills: Array.isArray(j.skills) ? j.skills.filter(Boolean) : [],
          matchedSkills: Array.isArray(j.matchedSkills) ? j.matchedSkills : [],
          missingSkills: Array.isArray(j.missingSkills) ? j.missingSkills : [],
          minProblems: Number(j.minProblems ?? 0),
          minRating: Number(j.minRating ?? 0),
          matchScore: typeof j.matchScore === "number" ? j.matchScore : null,
          deadline,
          applyUrl: typeof j.applyUrl === "string" && j.applyUrl.trim() ? j.applyUrl.trim() : null,
          postedByRole: String(j.postedByRole ?? "recruiter"),
          hasApplied: Boolean(j.hasApplied || existingApp),
          myStatus: j.myStatus ?? existingApp?.status ?? null,
          applicationsCount: typeof j.applications === "number" ? j.applications : null,
          createdAt: j.createdAt ? String(j.createdAt) : null,
          isExpired: expired,
          status: j.status ? String(j.status) : null,
        }
      }

      for (const j of Array.isArray(jobsJson?.jobs) ? jobsJson.jobs : []) {
        const mapped = mapJob(j)
        if (mapped) pushOpportunity(mapped)
      }
      for (const j of Array.isArray(jobsJson?.closedJobs) ? jobsJson.closedJobs : []) {
        const mapped = mapJob(j)
        if (mapped) mergedClosed.push({ ...mapped, isExpired: true })
      }

      for (const d of Array.isArray(drivesJson?.drives) ? drivesJson.drives : []) {
        const id = String(d._id ?? "")
        if (!id) continue
        const existingApp = appMap.get(`drive:${id}`)
        const deadline = d.applicationDeadline ? String(d.applicationDeadline) : null
        const expired = isOpportunityExpired(deadline, d.status)
        pushOpportunity({
          id,
          source: "drive",
          title: String(d.title ?? "Campus Drive"),
          companyName: String(d.companyName ?? "Company"),
          location: String(d.location ?? ""),
          type: String(d.type ?? "Full-time"),
          salary: String(d.salary ?? ""),
          description: String(d.description ?? ""),
          skills: Array.isArray(d.eligibility?.skills) ? d.eligibility.skills.filter(Boolean) : [],
          matchedSkills: [],
          missingSkills: [],
          minProblems: Number(d.eligibility?.minProblems ?? 0),
          minRating: Number(d.eligibility?.minRating ?? 0),
          matchScore: null,
          deadline,
          applyUrl: null,
          postedByRole: String(d.postedByRole ?? "college"),
          hasApplied: Boolean(existingApp),
          myStatus: existingApp?.status ?? null,
          applicationsCount: null,
          createdAt: d.createdAt ? String(d.createdAt) : null,
          isExpired: expired,
          status: d.status ? String(d.status) : null,
        })
      }

      setOpportunities(mergedOpen)
      setClosedOpportunities(mergedClosed)
      setApplications(appList)
      setTotalJobsCount(typeof jobsJson?.totalJobs === "number" ? jobsJson.totalJobs : mergedOpen.length)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load jobs and applications.")
    } finally {
      setLoading(false)
    }
  }, [isGuestMode, student?.collegeCode, student?.branch, student?.graduationYear, student?.degree])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const metrics = useMemo(() => extractDashboardMetrics(student), [student])

  const filteredOpportunities = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool =
      sourceFilter === "closed"
        ? closedOpportunities
        : sourceFilter === "saved"
          ? [...opportunities, ...closedOpportunities]
          : opportunities
    return pool.filter((item) => {
      if (sourceFilter === "saved" && !savedIds.includes(`${item.source}:${item.id}`)) return false
      if (sourceFilter === "job" && item.source !== "job") return false
      if (sourceFilter === "drive" && item.source !== "drive") return false
      if (sourceFilter === "on_campus" && item.postedByRole !== "college") return false
      if (sourceFilter === "off_campus" && item.postedByRole === "college") return false

      if (typeFilter === "full-time" && !item.type.toLowerCase().includes("full")) return false
      if (typeFilter === "internship" && !item.type.toLowerCase().includes("intern")) return false

      if (q) {
        const hay = `${item.title} ${item.companyName} ${item.location} ${item.skills.join(" ")}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [opportunities, closedOpportunities, savedIds, sourceFilter, typeFilter, query])

  const filteredApplications = useMemo(() => {
    if (appStatusFilter === "all") return applications
    const bucket = PIPELINE_BUCKETS.find((b) => b.key === appStatusFilter)
    if (!bucket) return applications
    return applications.filter((a) => bucket.matches((a.status || "applied").toLowerCase()))
  }, [applications, appStatusFilter])

  const activePipelineCount = useMemo(() => {
    return applications.filter((a) => {
      const s = (a.status || "").toLowerCase()
      return !["rejected", "hired", "accepted"].includes(s)
    }).length
  }, [applications])

  const handleApply = async (item: UnifiedOpportunity) => {
    if (isPastDeadline(item.deadline, item.status) || item.isExpired) {
      toast.error("Application closed — the deadline for this opportunity has passed.")
      return
    }
    if (isGuestMode) {
      if (item.applyUrl) {
        window.open(item.applyUrl, "_blank", "noopener,noreferrer")
        return
      }
      toast.info("Sign in with a student account to submit in-app applications.")
      return
    }

    if (item.source === "drive") {
      setDriveModal({
        id: item.id,
        title: item.title,
        companyName: item.companyName,
        requiresResume: true,
      })
      return
    }

    setApplyingId(`${item.source}:${item.id}`)
    try {
      const res = await fetch("/api/student/jobs/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: item.id }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok) {
        toast.success(`Applied to ${item.title} at ${item.companyName}!`)
        await loadData()
      } else {
        toast.error(json?.error || "Could not submit application.")
      }
    } catch {
      toast.error("Network error while applying.")
    } finally {
      setApplyingId(null)
    }
  }

  return (
    <div className="space-y-6 pb-10">
      {/* ══ HEADER ══════════════════════════════════════════════════ */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between px-1">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Jobs & Applications</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Discover eligible roles and campus drives, save opportunities, and track every application in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground"
          >
            <a href="#open-jobs">
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              Open Opportunities ({opportunities.length})
            </a>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-emerald-500/25 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      {/* ══ TOP SUMMARY STRIP (unique accent per card) ══════════════ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border border-l-[4px] border-l-violet-500 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-violet-500/[0.04] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Eligible Roles</span>
            <Briefcase className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground mt-2">
            {loading ? "—" : opportunities.length}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {loading ? "Loading..." : `Out of ${totalJobsCount} active postings`}
          </p>
        </div>

        <div className="rounded-2xl border border-border border-l-[4px] border-l-emerald-500 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-emerald-500/[0.04] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Applications Sent</span>
            <Send className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground mt-2">
            {loading ? "—" : applications.length}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {isGuestMode ? "Available after sign-in" : `${activePipelineCount} active in progress`}
          </p>
        </div>

        <div className="rounded-2xl border border-border border-l-[4px] border-l-orange-500 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-orange-500/[0.04] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Saved Roles</span>
            <Bookmark className="h-4 w-4 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground mt-2">{savedIds.length}</p>
          <p className="text-xs text-muted-foreground mt-1">Stored on this device</p>
        </div>

        <div className="rounded-2xl border border-border border-l-[4px] border-l-teal-600 bg-card p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:bg-teal-500/[0.04] hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Campus Drives</span>
            <GraduationCap className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-foreground mt-2">
            {loading ? "—" : opportunities.filter((o) => o.source === "drive" || o.postedByRole === "college").length}
          </p>
          <p className="text-xs text-muted-foreground mt-1">College-hosted openings</p>
        </div>
      </div>

      {/* ══ ERROR BANNER ════════════════════════════════════════════ */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => void loadData()} className="rounded-lg h-8">
            Retry
          </Button>
        </div>
      )}

      {/* ══ SECTION 1: MY APPLICATIONS TRACKER ══════════════════════ */}
      <section id="applications" className="space-y-4 scroll-mt-20">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">My Applications</h2>
            <p className="text-xs text-muted-foreground">
              Track your status across submitted jobs and campus placement drives.
            </p>
          </div>
          {appStatusFilter !== "all" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAppStatusFilter("all")}
              className="rounded-xl w-fit"
            >
              Show all ({applications.length})
            </Button>
          )}
        </div>

        {/* Status pipeline counters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {PIPELINE_BUCKETS.map((bucket) => {
            const count = applications.filter((a) => bucket.matches((a.status || "applied").toLowerCase())).length
            const active = appStatusFilter === bucket.key
            return (
              <button
                key={bucket.key}
                type="button"
                onClick={() => setAppStatusFilter((prev) => (prev === bucket.key ? "all" : bucket.key))}
                className={`rounded-xl border p-3 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-[#ffffff] dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-border bg-card text-foreground hover:bg-muted/40"
                }`}
              >
                <p className={`text-xs font-medium ${active ? "opacity-85" : "text-muted-foreground"}`}>
                  {bucket.label}
                </p>
                <p className="text-xl font-extrabold tabular-nums mt-1">{loading ? "—" : count}</p>
              </button>
            )
          })}
        </div>

        {/* Applications list */}
        {loading ? (
          <div className="rounded-2xl border border-border bg-card p-6 animate-pulse space-y-3">
            <div className="h-4 w-1/3 rounded bg-muted" />
            <div className="h-12 w-full rounded bg-muted" />
          </div>
        ) : filteredApplications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-2">
            <Flag className="h-7 w-7 text-muted-foreground mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">
              {isGuestMode
                ? "Sign in to view and track submitted applications"
                : applications.length === 0
                  ? "No applications submitted yet"
                  : "No applications in this stage"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {isGuestMode
                ? "You can browse open opportunities and bookmark roles below. Once you sign in with a student account, your real application history appears here."
                : applications.length === 0
                  ? "Apply to any open opportunity below to start tracking your progress here."
                  : "Click Show all above to view applications across all stages."}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <div className="divide-y divide-border/70">
              {filteredApplications.map((app) => (
                <div
                  key={`${app.source}:${app.id}`}
                  className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground truncate">{app.title}</span>
                      <span className="rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {app.source === "drive" ? "Drive" : "Job"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {app.companyName}
                      </span>
                      {app.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {app.location}
                        </span>
                      )}
                      {app.appliedAt && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Applied {formatShortDate(app.appliedAt)}
                        </span>
                      )}
                      {typeof app.assessmentScore === "number" && (
                        <span className="font-medium text-foreground">
                          Score: {app.assessmentScore}
                          {typeof app.assessmentRank === "number" ? ` · Rank #${app.assessmentRank}` : ""}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusBadgeClass(app.status)}`}
                    >
                      {formatStatusLabel(app.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ══ SECTION 2: OPEN JOBS & DRIVES ═══════════════════════════ */}
      <section id="open-jobs" className="space-y-4 pt-2 border-t border-border/70 scroll-mt-20">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              {sourceFilter === "closed" ? "Closed Opportunities" : "Open Opportunities"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {sourceFilter === "closed"
                ? `Showing ${filteredOpportunities.length} of ${closedOpportunities.length} closed or expired postings (applications disabled).`
                : `Showing ${filteredOpportunities.length} of ${opportunities.length} active eligible roles & drives${student?.collegeCode ? ` · College: ${String(student.collegeCode).toUpperCase()}` : " · Add your college code in Profile to see college-only roles"}.`}
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search
              className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search role, company, skill..."
              aria-label="Search open jobs and drives"
              className="h-9 w-full rounded-xl border border-border bg-card pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: `Open (${opportunities.length})` },
              { key: "closed", label: `Closed (${closedOpportunities.length})` },
              { key: "saved", label: `Saved (${savedIds.length})` },
              { key: "job", label: "Jobs" },
              { key: "drive", label: "Drives" },
              { key: "on_campus", label: "On-campus" },
              { key: "off_campus", label: "Off-campus" },
            ] as const
          ).map((pill) => {
            const active = sourceFilter === pill.key
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setSourceFilter(pill.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  active
                    ? "bg-zinc-900 text-[#ffffff] border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100"
                    : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60"
                }`}
              >
                {pill.label}
              </button>
            )
          })}

          <span className="h-4 w-px bg-border mx-1 hidden sm:inline-block" aria-hidden="true" />

          {(
            [
              { key: "all", label: "Any type" },
              { key: "full-time", label: "Full-time" },
              { key: "internship", label: "Internship" },
            ] as const
          ).map((pill) => {
            const active = typeFilter === pill.key
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setTypeFilter(pill.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  active
                    ? "bg-emerald-600 text-[#ffffff] border-emerald-600"
                    : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/60"
                }`}
              >
                {pill.label}
              </button>
            )
          })}
        </div>

        {/* Loading skeleton */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="rounded-2xl border border-border bg-card p-5 space-y-3 animate-pulse">
                <div className="h-4 w-1/3 rounded bg-muted" />
                <div className="h-5 w-2/3 rounded bg-muted" />
                <div className="h-3 w-full rounded bg-muted" />
                <div className="h-9 w-32 rounded-xl bg-muted mt-4" />
              </div>
            ))}
          </div>
        ) : filteredOpportunities.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
            <Briefcase className="h-7 w-7 text-muted-foreground mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">No matching opportunities</p>
            <p className="text-xs text-muted-foreground">
              {sourceFilter === "saved"
                ? "You haven't saved any roles yet. Bookmark any job below to keep it handy."
                : "Try clearing search or filters to see all eligible openings."}
            </p>
            {(query || sourceFilter !== "all" || typeFilter !== "all") && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setQuery("")
                  setSourceFilter("all")
                  setTypeFilter("all")
                }}
                className="rounded-xl mt-2"
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredOpportunities.map((item) => {
              const key = `${item.source}:${item.id}`
              const isSaved = savedIds.includes(key)
              const pastDue = item.isExpired || isPastDeadline(item.deadline, item.status)
              const isApplying = applyingId === key
              const matchInfo = evaluateJobMatchVisibility(student, metrics, {
                skills: item.skills,
                minProblems: item.minProblems,
                minRating: item.minRating,
                matchedSkills: item.matchedSkills,
              })

              return (
                <article
                  key={key}
                  className="rounded-2xl border border-border bg-card p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-violet-500/[0.02] hover:shadow-md flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    {/* Top row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {item.companyName}
                          </span>
                          <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                            {item.source === "drive" ? "Campus Drive" : item.postedByRole === "college" ? "College-only" : "Recruiter"}
                          </span>
                          <span className="rounded-full border border-border bg-card px-2 py-0.5 text-xs text-muted-foreground">
                            {item.type}
                          </span>
                          {item.hasApplied && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              {formatStatusLabel(item.myStatus || "applied")}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-foreground leading-snug">{item.title}</h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleSave(key)}
                        aria-label={isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                          isSaved
                            ? "border-orange-500/40 bg-orange-500/10 text-orange-600 dark:text-orange-400"
                            : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted"
                        }`}
                      >
                        {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                      </button>
                    </div>

                    {/* Meta row */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                      {item.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {item.location}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatSalary(item.salary)}
                      </span>
                      {item.deadline && (
                        <span
                          className={`inline-flex items-center gap-1 ${
                            pastDue ? "text-rose-600 dark:text-rose-400 font-medium" : ""
                          }`}
                        >
                          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {pastDue ? `Closed ${formatShortDate(item.deadline) ?? item.deadline}` : `Due ${formatShortDate(item.deadline) ?? item.deadline}`}
                        </span>
                      )}
                    </div>

                    {/* Description */}
                    {item.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{item.description}</p>
                    )}

                    {/* Required skills */}
                    {item.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.skills.slice(0, 6).map((skill) => {
                          const matched = item.matchedSkills.some((m) => m.toLowerCase() === skill.toLowerCase())
                          return (
                            <span
                              key={skill}
                              className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                                matched
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : "border-border bg-muted/40 text-muted-foreground"
                              }`}
                            >
                              {skill}
                            </span>
                          )
                        })}
                        {item.skills.length > 6 && (
                          <span className="text-xs text-muted-foreground self-center">+{item.skills.length - 6}</span>
                        )}
                      </div>
                    )}

                    {/* Honest match info */}
                    {matchInfo.showMatch && item.matchScore !== null ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Sparkles className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
                          {matchInfo.reason}
                        </span>
                        <span className="font-bold text-foreground shrink-0 tabular-nums">{item.matchScore}% match</span>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">{matchInfo.reason}</p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-border/70 flex flex-wrap items-center gap-2">
                    {item.hasApplied ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled
                        className="flex-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                        Applied
                      </Button>
                    ) : pastDue ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled
                        className="flex-1 rounded-xl bg-muted text-muted-foreground border border-border cursor-not-allowed"
                      >
                        <Clock className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                        Application Closed
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={isApplying}
                        onClick={() => void handleApply(item)}
                        className="flex-1 gap-1.5 rounded-xl bg-zinc-900 text-[#ffffff] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 border-0 disabled:opacity-50"
                      >
                        {item.applyUrl && isGuestMode ? (
                          <>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Apply Externally
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            {isApplying ? "Applying..." : "Apply Now"}
                          </>
                        )}
                      </Button>
                    )}

                    {item.applyUrl && !isGuestMode && !pastDue && (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="gap-1.5 rounded-xl border-border bg-card hover:bg-muted text-foreground"
                      >
                        <a href={item.applyUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          Career Page
                        </a>
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <DriveApplyDialog
        open={Boolean(driveModal)}
        onOpenChange={(open) => !open && setDriveModal(null)}
        drive={driveModal}
        onSubmitted={loadData}
      />
    </div>
  )
}
