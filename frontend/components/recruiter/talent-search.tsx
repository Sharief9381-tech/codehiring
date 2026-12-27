"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useSearchParams } from "next/navigation"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import { Badge } from "@/frontend/components/ui/badge"
import { Avatar, AvatarFallback } from "@/frontend/components/ui/avatar"
import { Slider } from "@/frontend/components/ui/slider"
import { Checkbox } from "@/frontend/components/ui/checkbox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import {
  Search,
  Bookmark,
  Filter,
  X,
  Loader2,
  BookmarkCheck,
  LayoutGrid,
  List,
  GitCompareArrows,
  User,
  RotateCcw,
} from "lucide-react"
import { toast } from "sonner"
import { RecruiterPageHeader } from "@/frontend/components/recruiter/recruiter-page-header"
import { CandidateOverviewSheet } from "@/frontend/components/recruiter/candidate-overview-sheet"
import {
  AvailabilityBadge,
  AvailabilityValue,
} from "@/frontend/components/recruiter/availability-badge"
import {
  formatSyncTimestamp,
  type DataAvailabilityState,
  type PlatformRatingSnapshot,
} from "@/shared/recruiter-utils"

interface Candidate {
  _id: string
  name: string
  college: string
  branch: string
  degree?: string
  year: number | null
  problems: number | null
  githubContributions: number | null
  skills: string[]
  platforms: string[]
  platformSnapshots?: Record<string, PlatformRatingSnapshot>
  isOpenToWork: boolean
  resumeAvailable: boolean
  projectsCount: number
  experienceCount: number
  certificationsCount: number
  lastSync: string | null
  dataFreshness: DataAvailabilityState
}

interface Shortlist {
  _id: string
  name: string
}

const COMMON_SKILLS = [
  "JavaScript", "Python", "Java", "C++", "React", "Node.js",
  "TypeScript", "Go", "AWS", "Docker", "System Design", "Machine Learning",
]

export function TalentSearch() {
  const searchParams = useSearchParams()
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [shortlists, setShortlists] = useState<Shortlist[]>([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [collegeFilter, setCollegeFilter] = useState("all")
  const [branchFilter, setBranchFilter] = useState("all")
  const [yearFilter, setYearFilter] = useState("all")
  const [minProblems, setMinProblems] = useState([0])
  const [lcMinRating, setLcMinRating] = useState("")
  const [ccMinRating, setCcMinRating] = useState("")
  const [cfMinRating, setCfMinRating] = useState("")
  const [selectedSkills, setSelectedSkills] = useState<string[]>([])
  const [openToWork, setOpenToWork] = useState(false)
  const [hasPlatform, setHasPlatform] = useState(false)
  const [hasResume, setHasResume] = useState(false)
  const [sort, setSort] = useState("problems")
  const [view, setView] = useState<"list" | "grid">("list")
  const [showFilters, setShowFilters] = useState(true)

  const [shortlistDialogOpen, setShortlistDialogOpen] = useState(false)
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null)
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [overviewCandidateId, setOverviewCandidateId] = useState<string | null>(null)

  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  useEffect(() => {
    const deepId = searchParams?.get("candidate")
    if (deepId) setOverviewCandidateId(deepId)
  }, [searchParams])

  const fetchCandidates = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (searchQuery.trim()) params.set("q", searchQuery.trim())
      if (minProblems[0] > 0) params.set("minProblems", String(minProblems[0]))
      if (Number(lcMinRating) > 0) params.set("leetcodeMinRating", lcMinRating)
      if (Number(ccMinRating) > 0) params.set("codechefMinRating", ccMinRating)
      if (Number(cfMinRating) > 0) params.set("codeforcesMinRating", cfMinRating)
      if (selectedSkills.length > 0) params.set("skills", selectedSkills.join(","))
      if (openToWork) params.set("openToWork", "true")
      if (hasResume) params.set("hasResume", "true")
      params.set("sort", sort)

      const res = await fetch(`/api/recruiter/search?${params.toString()}`, { cache: "no-store" })
      const data = await res.json()
      setCandidates(Array.isArray(data.candidates) ? data.candidates : [])
    } catch {
      toast.error("Failed to search candidates")
    } finally {
      setLoading(false)
    }
  }, [searchQuery, minProblems, lcMinRating, ccMinRating, cfMinRating, selectedSkills, openToWork, hasResume, sort])

  useEffect(() => {
    void fetchCandidates()
  }, [fetchCandidates])

  useEffect(() => {
    fetch("/api/recruiter/shortlists", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setShortlists(Array.isArray(d?.shortlists) ? d.shortlists : []))
      .catch(() => {})
  }, [])

  const colleges = useMemo(
    () => Array.from(new Set(candidates.map((c) => c.college).filter(Boolean))).sort(),
    [candidates],
  )
  const branches = useMemo(
    () => Array.from(new Set(candidates.map((c) => c.branch).filter(Boolean))).sort(),
    [candidates],
  )
  const years = useMemo(
    () =>
      Array.from(
        new Set(candidates.map((c) => c.year).filter((y): y is number => typeof y === "number")),
      ).sort((a, b) => b - a),
    [candidates],
  )

  const visible = useMemo(() => {
    return candidates.filter((c) => {
      if (collegeFilter !== "all" && c.college !== collegeFilter) return false
      if (branchFilter !== "all" && c.branch !== branchFilter) return false
      if (yearFilter !== "all" && String(c.year ?? "") !== yearFilter) return false
      if (hasPlatform && (!c.platforms || c.platforms.length === 0)) return false
      return true
    })
  }, [candidates, collegeFilter, branchFilter, yearFilter, hasPlatform])

  const comparedCandidates = useMemo(
    () => candidates.filter((c) => compareIds.includes(c._id)),
    [candidates, compareIds],
  )

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= 4) {
        toast.info("You can compare between 2 and 4 candidates side by side.")
        return prev
      }
      return [...prev, id]
    })
  }

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) => (prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]))
  }

  const resetFilters = () => {
    setSearchQuery("")
    setCollegeFilter("all")
    setBranchFilter("all")
    setYearFilter("all")
    setSelectedSkills([])
    setMinProblems([0])
    setLcMinRating("")
    setCcMinRating("")
    setCfMinRating("")
    setOpenToWork(false)
    setHasPlatform(false)
    setHasResume(false)
  }

  const addToShortlist = async (shortlistId: string) => {
    if (!selectedCandidate) return
    setAddingTo(shortlistId)
    try {
      const res = await fetch(`/api/recruiter/shortlists/${shortlistId}/candidates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedCandidate._id,
          name: selectedCandidate.name,
          college: selectedCandidate.college,
          branch: selectedCandidate.branch,
          year: selectedCandidate.year,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) toast.error(data.error ?? "Failed to add candidate")
      else {
        toast.success(`${selectedCandidate.name} added to talent pool`)
        setShortlistDialogOpen(false)
      }
    } catch {
      toast.error("Failed to add candidate")
    } finally {
      setAddingTo(null)
    }
  }

  const activeFilterCount =
    selectedSkills.length +
    (collegeFilter !== "all" ? 1 : 0) +
    (branchFilter !== "all" ? 1 : 0) +
    (yearFilter !== "all" ? 1 : 0) +
    (minProblems[0] > 0 ? 1 : 0) +
    (Number(lcMinRating) > 0 ? 1 : 0) +
    (Number(ccMinRating) > 0 ? 1 : 0) +
    (Number(cfMinRating) > 0 ? 1 : 0) +
    (openToWork ? 1 : 0) +
    (hasPlatform ? 1 : 0) +
    (hasResume ? 1 : 0)

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Search Talent"
        description="Discover candidates using platform-specific coding statistics, institution details, and reported skills. Missing data is never treated as zero."
        meta={<span>{loading ? "Searching..." : `${visible.length} candidate${visible.length === 1 ? "" : "s"} found`}</span>}
        actions={
          <>
            {compareIds.length > 0 && (
              <div className="inline-flex items-center gap-1.5">
                <Button
                  size="sm"
                  onClick={() => setCompareOpen(true)}
                  disabled={compareIds.length < 2}
                  className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                  Compare ({compareIds.length}/4)
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setCompareIds([])} className="text-xs">
                  Clear
                </Button>
              </div>
            )}
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
              <button
                type="button"
                onClick={() => setView("list")}
                aria-label="List view"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${view === "list" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" /> List
              </button>
              <button
                type="button"
                onClick={() => setView("grid")}
                aria-label="Grid view"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium ${view === "grid" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> Grid
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={() => setShowFilters((s) => !s)} className="gap-1.5">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ""}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {showFilters && (
          <aside className="lg:col-span-3">
            <div className="sticky top-6 rounded-xl border border-border bg-card p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Filters</h2>
                {activeFilterCount > 0 && (
                  <Button variant="ghost" size="sm" onClick={resetFilters} className="h-7 gap-1 text-xs">
                    <RotateCcw className="h-3 w-3" aria-hidden="true" /> Clear
                  </Button>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Institution</Label>
                <Select value={collegeFilter} onValueChange={setCollegeFilter}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="All institutions" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Institutions</SelectItem>
                    {colleges.map((col) => <SelectItem key={col} value={col} className="text-xs">{col}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Department</Label>
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="All departments" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments</SelectItem>
                    {branches.map((b) => <SelectItem key={b} value={b} className="text-xs">{b}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Graduation Year</Label>
                <Select value={yearFilter} onValueChange={setYearFilter}>
                  <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="All years" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Years</SelectItem>
                    {years.map((y) => <SelectItem key={y} value={String(y)} className="text-xs">Class of {y}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Min Problems Solved: {minProblems[0]}</Label>
                <Slider value={minProblems} onValueChange={setMinProblems} max={500} min={0} step={10} />
              </div>

              {/* Platform-specific rating filters (never combined!) */}
              <div className="space-y-2.5 pt-2 border-t border-border/60">
                <p className="text-xs font-semibold text-foreground">Platform-Specific Rating Filters</p>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">LeetCode min contest rating</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="e.g., 1500"
                    value={lcMinRating}
                    onChange={(e) => setLcMinRating(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">CodeChef min current rating</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="e.g., 1400"
                    value={ccMinRating}
                    onChange={(e) => setCcMinRating(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Codeforces min current rating</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="e.g., 1200"
                    value={cfMinRating}
                    onChange={(e) => setCfMinRating(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-border/60">
                <div className="flex items-center gap-2">
                  <Checkbox id="openToWork" checked={openToWork} onCheckedChange={(v) => setOpenToWork(Boolean(v))} />
                  <label htmlFor="openToWork" className="text-xs cursor-pointer">Open to work only</label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox id="hasPlatform" checked={hasPlatform} onCheckedChange={(v) => setHasPlatform(Boolean(v))} />
                  <label htmlFor="hasPlatform" className="text-xs cursor-pointer">Connected platform only</label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox id="hasResume" checked={hasResume} onCheckedChange={(v) => setHasResume(Boolean(v))} />
                  <label htmlFor="hasResume" className="text-xs cursor-pointer">Resume uploaded only</label>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border/60">
                <Label className="text-xs font-medium">Reported Skills</Label>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_SKILLS.map((skill) => {
                    const active = selectedSkills.includes(skill)
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleSkill(skill)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors ${
                          active
                            ? "border-[#6D28D9] bg-[#6D28D9] text-[#ffffff]"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {skill}
                        {active && <X className="h-3 w-3" aria-hidden="true" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </aside>
        )}

        <div className={`${showFilters ? "lg:col-span-9" : "lg:col-span-12"} space-y-4`}>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                placeholder="Search by candidate name, skill, department, or institution..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 bg-card text-sm"
              />
            </div>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="h-9 w-[230px] bg-card text-xs">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="problems" className="text-xs">Most Problems Solved</SelectItem>
                <SelectItem value="leetcode_rating" className="text-xs">LeetCode Contest Rating</SelectItem>
                <SelectItem value="codechef_rating" className="text-xs">CodeChef Current Rating</SelectItem>
                <SelectItem value="codeforces_rating" className="text-xs">Codeforces Current Rating</SelectItem>
                <SelectItem value="recent" className="text-xs">Most Recently Synced</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-xl bg-muted/60 animate-pulse" />)}
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center space-y-2">
              <Search className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No candidates match your criteria</p>
              <p className="text-xs text-muted-foreground">Try clearing rating filters or broadening institution and skill tags.</p>
            </div>
          ) : (
            <div className={view === "grid" ? "grid gap-4 sm:grid-cols-2" : "space-y-3"}>
              {visible.map((candidate) => {
                const isCompared = compareIds.includes(candidate._id)
                const lc = candidate.platformSnapshots?.leetcode
                const cc = candidate.platformSnapshots?.codechef
                const cf = candidate.platformSnapshots?.codeforces
                return (
                  <article
                    key={candidate._id}
                    className={`rounded-xl border bg-card p-5 space-y-3.5 transition-colors ${isCompared ? "border-[#6D28D9]" : "border-border hover:border-border/80"}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <Avatar className="h-10 w-10 shrink-0">
                          <AvatarFallback className="bg-muted text-foreground font-semibold text-xs">
                            {candidate.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground truncate">{candidate.name}</h3>
                            {candidate.isOpenToWork && (
                              <Badge variant="outline" className="text-xs border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                                Open to work
                              </Badge>
                            )}
                            {candidate.resumeAvailable && (
                              <Badge variant="outline" className="text-xs">Resume</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {[candidate.college || "Institution not recorded", candidate.branch, candidate.year ? `Class of ${candidate.year}` : null].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                      </div>
                      <AvailabilityBadge state={candidate.dataFreshness === "value" ? "value" : candidate.dataFreshness} />
                    </div>

                    {/* Platform-specific metrics (distinct scales, no combined rating) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs rounded-lg border border-border/60 bg-muted/15 p-3">
                      <div>
                        <p className="text-muted-foreground">Problems solved</p>
                        <div className="mt-0.5">
                          <AvailabilityValue
                            value={candidate.problems}
                            state={candidate.platforms.length === 0 ? "not_connected" : candidate.problems !== null ? "value" : "not_available"}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground">LeetCode rating</p>
                        <div className="mt-0.5">
                          <AvailabilityValue
                            value={lc?.currentRating ?? null}
                            state={lc ? (lc.currentRating !== null ? (lc.isStale ? "stale" : "value") : lc.availability === "value" ? "not_available" : lc.availability) : "not_connected"}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground">CodeChef rating</p>
                        <div className="mt-0.5">
                          <AvailabilityValue
                            value={cc?.currentRating ?? null}
                            suffix={cc?.rankOrStars ? ` (${cc.rankOrStars})` : ""}
                            state={cc ? (cc.currentRating !== null ? (cc.isStale ? "stale" : "value") : cc.availability === "value" ? "not_available" : cc.availability) : "not_connected"}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Codeforces rating</p>
                        <div className="mt-0.5">
                          <AvailabilityValue
                            value={cf?.currentRating ?? null}
                            suffix={cf?.rankOrStars ? ` (${cf.rankOrStars})` : ""}
                            state={cf ? (cf.currentRating !== null ? (cf.isStale ? "stale" : "value") : cf.availability === "value" ? "not_available" : cf.availability) : "not_connected"}
                          />
                        </div>
                      </div>
                    </div>

                    {candidate.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {candidate.skills.slice(0, 6).map((skill) => (
                          <span key={skill} className="rounded-md border border-border bg-background px-2 py-0.5 text-xs text-foreground">
                            {skill}
                          </span>
                        ))}
                        {candidate.skills.length > 6 && (
                          <span className="text-xs text-muted-foreground">+{candidate.skills.length - 6} more</span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/70">
                      <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                        <Checkbox checked={isCompared} onCheckedChange={() => toggleCompare(candidate._id)} />
                        Compare (2–4)
                      </label>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1 text-xs"
                          onClick={() => {
                            setSelectedCandidate(candidate)
                            setShortlistDialogOpen(true)
                          }}
                        >
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                          Add to Pool
                        </Button>
                        <Button
                          size="sm"
                          className="h-8 gap-1 text-xs bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0"
                          onClick={() => setOverviewCandidateId(candidate._id)}
                        >
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                          View Profile
                        </Button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Spacious Side-by-Side Candidate Comparison Dialog (2–4 candidates) */}
      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent
          showCloseButton={false}
          className="w-[95vw] sm:max-w-[95vw] lg:max-w-[1200px] max-h-[90vh] flex flex-col gap-0 overflow-hidden p-0"
        >
          <DialogHeader className="sticky top-0 z-20 flex-row flex-wrap items-start justify-between gap-4 border-b border-border bg-card px-6 py-4 text-left shrink-0">
            <div>
              <DialogTitle className="text-lg font-bold text-foreground">
                Candidate Comparison ({comparedCandidates.length} selected)
              </DialogTitle>
              <DialogDescription className="text-xs mt-1 max-w-2xl">
                Methodology: Coding activity is one source of evidence alongside projects, experience, and interviews. CodeHiring never highlights an overall winner or combines incompatible platform rating scales.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" onClick={() => { setCompareIds([]); setCompareOpen(false) }} className="text-xs">
                Clear Selection
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setCompareOpen(false)} aria-label="Close comparison" className="h-8 w-8 p-0">
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-6">
            {comparedCandidates.length < 2 ? (
              <div className="rounded-xl border border-dashed border-border py-14 text-center space-y-2">
                <p className="text-sm font-medium text-foreground">Select at least 2 candidates to compare</p>
                <p className="text-xs text-muted-foreground">You can compare between 2 and 4 candidates side by side.</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="sticky left-0 z-10 min-w-[210px] bg-muted/95 px-4 py-3 text-left font-semibold text-foreground border-r border-border">
                        Comparison Criteria
                      </th>
                      {comparedCandidates.map((c) => (
                        <th key={c._id} className="min-w-[220px] w-[220px] px-4 py-3 text-left font-semibold text-foreground align-top">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{c.name}</p>
                              <p className="text-xs font-normal text-muted-foreground truncate mt-0.5">{c.college || "Institution not listed"}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleCompare(c._id)}
                              aria-label={`Remove ${c.name} from comparison`}
                              className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground shrink-0"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {/* Group: Background */}
                    <tr className="bg-muted/25"><td colSpan={comparedCandidates.length + 1} className="px-4 py-2 text-xs font-semibold text-foreground">Background &amp; Availability</td></tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Education</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 text-foreground">{[c.college, c.degree, c.branch].filter(Boolean).join(" · ") || "Not Available"}</td>)}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Graduation Year</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 text-foreground tabular-nums">{c.year ?? "Not Available"}</td>)}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Employment Availability</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 text-foreground">{c.isOpenToWork ? "Open to work" : "Not listed"}</td>)}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Reported Technical Skills</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 text-foreground whitespace-normal">{c.skills.length > 0 ? c.skills.join(", ") : "None listed"}</td>)}
                    </tr>

                    {/* Group: Platform-Specific Problems */}
                    <tr className="bg-muted/25"><td colSpan={comparedCandidates.length + 1} className="px-4 py-2 text-xs font-semibold text-foreground">Coding Problems Solved by Platform</td></tr>
                    {[
                      { id: "leetcode", label: "LeetCode problems solved" },
                      { id: "codechef", label: "CodeChef problems solved" },
                      { id: "codeforces", label: "Codeforces problems solved" },
                      { id: "geeksforgeeks", label: "GeeksforGeeks problems solved" },
                    ].map((row) => (
                      <tr key={row.id}>
                        <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">{row.label}</td>
                        {comparedCandidates.map((c) => {
                          const snap = c.platformSnapshots?.[row.id]
                          const metric = snap?.extraMetrics.find((m) => m.label === "Problems solved")
                          return (
                            <td key={c._id} className="px-4 py-3">
                              <AvailabilityValue value={metric?.value ?? null} state={metric?.state ?? "not_connected"} />
                            </td>
                          )
                        })}
                      </tr>
                    ))}

                    {/* Group: Platform-Specific Ratings (NO combined score!) */}
                    <tr className="bg-muted/25"><td colSpan={comparedCandidates.length + 1} className="px-4 py-2 text-xs font-semibold text-foreground">Platform-Specific Contest Ratings (Native Scales)</td></tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">LeetCode (Contest / Contests)</td>
                      {comparedCandidates.map((c) => {
                        const s = c.platformSnapshots?.leetcode
                        return (
                          <td key={c._id} className="px-4 py-3 space-y-1">
                            <AvailabilityValue
                              value={s?.currentRating ?? null}
                              state={s ? (s.currentRating !== null ? (s.isStale ? "stale" : "value") : s.availability === "value" ? "not_available" : s.availability) : "not_connected"}
                            />
                            {s?.contestsAttended != null && (
                              <p className="text-xs text-muted-foreground">{s.contestsAttended} contests attended</p>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">CodeChef (Current / Peak / Stars)</td>
                      {comparedCandidates.map((c) => {
                        const s = c.platformSnapshots?.codechef
                        return (
                          <td key={c._id} className="px-4 py-3 space-y-1">
                            <AvailabilityValue
                              value={s?.currentRating ?? null}
                              state={s ? (s.currentRating !== null ? (s.isStale ? "stale" : "value") : s.availability === "value" ? "not_available" : s.availability) : "not_connected"}
                            />
                            {(s?.peakRating != null || s?.rankOrStars) && (
                              <p className="text-xs text-muted-foreground">
                                {[s.peakRating != null ? `Peak ${s.peakRating}` : null, s.rankOrStars].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Codeforces (Current / Peak / Rank)</td>
                      {comparedCandidates.map((c) => {
                        const s = c.platformSnapshots?.codeforces
                        return (
                          <td key={c._id} className="px-4 py-3 space-y-1">
                            <AvailabilityValue
                              value={s?.currentRating ?? null}
                              state={s ? (s.currentRating !== null ? (s.isStale ? "stale" : "value") : s.availability === "value" ? "not_available" : s.availability) : "not_connected"}
                            />
                            {(s?.peakRating != null || s?.rankOrStars) && (
                              <p className="text-xs text-muted-foreground">
                                {[s.peakRating != null ? `Peak ${s.peakRating}` : null, s.rankOrStars].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </td>
                        )
                      })}
                    </tr>

                    {/* Group: Portfolio & Freshness */}
                    <tr className="bg-muted/25"><td colSpan={comparedCandidates.length + 1} className="px-4 py-2 text-xs font-semibold text-foreground">Portfolio &amp; Data Freshness</td></tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">GitHub Contributions</td>
                      {comparedCandidates.map((c) => {
                        const gh = c.platformSnapshots?.github
                        const m = gh?.extraMetrics.find((x) => x.label === "Contributions")
                        return <td key={c._id} className="px-4 py-3"><AvailabilityValue value={m?.value ?? null} state={m?.state ?? "not_connected"} /></td>
                      })}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Projects Listed</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 tabular-nums text-foreground">{c.projectsCount}</td>)}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Experience Entries</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 tabular-nums text-foreground">{c.experienceCount}</td>)}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Certifications</td>
                      {comparedCandidates.map((c) => <td key={c._id} className="px-4 py-3 tabular-nums text-foreground">{c.certificationsCount}</td>)}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Resume Availability</td>
                      {comparedCandidates.map((c) => (
                        <td key={c._id} className="px-4 py-3 text-foreground">
                          {c.resumeAvailable ? "Available" : <AvailabilityBadge state="not_available" />}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="sticky left-0 bg-card px-4 py-3 font-medium text-muted-foreground border-r border-border">Profile Data Freshness</td>
                      {comparedCandidates.map((c) => (
                        <td key={c._id} className="px-4 py-3 text-muted-foreground">
                          {c.lastSync ? formatSyncTimestamp(c.lastSync) : <AvailabilityBadge state={c.dataFreshness === "value" ? "sync_pending" : c.dataFreshness} />}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Add to Talent Pool Dialog */}
      <Dialog open={shortlistDialogOpen} onOpenChange={setShortlistDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add to Talent Pool</DialogTitle>
            <DialogDescription>Select a pool for {selectedCandidate?.name}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {shortlists.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No talent pools yet. Create one on the Talent Pools page.
              </p>
            ) : (
              shortlists.map((list) => (
                <Button
                  key={list._id}
                  variant="outline"
                  className="w-full justify-start"
                  disabled={addingTo === list._id}
                  onClick={() => void addToShortlist(list._id)}
                >
                  {addingTo === list._id ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <BookmarkCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                  )}
                  {list.name}
                </Button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <CandidateOverviewSheet
        candidateId={overviewCandidateId}
        onClose={() => setOverviewCandidateId(null)}
        shortlists={shortlists}
        onToggleCompare={toggleCompare}
        isCompared={overviewCandidateId ? compareIds.includes(overviewCandidateId) : false}
      />
    </div>
  )
}
