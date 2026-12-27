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

interface Candidate {
  _id: string
  name: string
  college: string
  branch: string
  year: number | null
  problems: number
  rating: number
  skills: string[]
  platforms: string[]
  isOpenToWork: boolean
  lastSync: string | null
  stats?: {
    totalProblems?: number
    githubContributions?: number
    contestsParticipated?: number
    rating?: number
  }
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
  const [minRating, setMinRating] = useState([0])
  const [selectedSkills, setSelectedSkills] = useState<string[]>([])
  const [openToWork, setOpenToWork] = useState(false)
  const [hasPlatform, setHasPlatform] = useState(false)
  const [sort, setSort] = useState("problems")
  const [view, setView] = useState<"list" | "grid">("list")
  const [showFilters, setShowFilters] = useState(true)

  const [shortlistDialogOpen, setShortlistDialogOpen] = useState(false)
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null)
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [overviewCandidateId, setOverviewCandidateId] = useState<string | null>(null)

  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)

  // Deep-link from Dashboard "View Profile" buttons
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
      if (minRating[0] > 0) params.set("minRating", String(minRating[0]))
      if (selectedSkills.length > 0) params.set("skills", selectedSkills.join(","))
      if (openToWork) params.set("openToWork", "true")
      params.set("sort", sort)

      const res = await fetch(`/api/recruiter/search?${params.toString()}`, { cache: "no-store" })
      const data = await res.json()
      setCandidates(Array.isArray(data.candidates) ? data.candidates : [])
    } catch {
      toast.error("Failed to search candidates")
    } finally {
      setLoading(false)
    }
  }, [searchQuery, minProblems, minRating, selectedSkills, openToWork, sort])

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
    () => Array.from(new Set(candidates.map((c) => c.year).filter((y): y is number => typeof y === "number"))).sort((a, b) => b - a),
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
      if (prev.length >= 3) {
        toast.info("Select up to 3 candidates to compare side by side.")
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
    setMinRating([0])
    setOpenToWork(false)
    setHasPlatform(false)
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
      const data = await res.json()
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
    (minRating[0] > 0 ? 1 : 0) +
    (openToWork ? 1 : 0) +
    (hasPlatform ? 1 : 0)

  return (
    <div className="space-y-6 pb-10">
      <RecruiterPageHeader
        title="Search Talent"
        description="Discover candidates using transparent, verifiable coding profiles, institution details, and reported skills."
        meta={<span>{loading ? "Searching..." : `${visible.length} candidate${visible.length === 1 ? "" : "s"} found`}</span>}
        actions={
          <>
            {compareIds.length > 0 && (
              <Button size="sm" onClick={() => setCompareOpen(true)} className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
                <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                Compare ({compareIds.length})
              </Button>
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

              <div className="space-y-2">
                <Label className="text-xs font-medium">Min Highest Rating: {minRating[0]}</Label>
                <Slider value={minRating} onValueChange={setMinRating} max={2500} min={0} step={50} />
              </div>

              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <Checkbox id="openToWork" checked={openToWork} onCheckedChange={(v) => setOpenToWork(Boolean(v))} />
                  <label htmlFor="openToWork" className="text-xs cursor-pointer">Open to work only</label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox id="hasPlatform" checked={hasPlatform} onCheckedChange={(v) => setHasPlatform(Boolean(v))} />
                  <label htmlFor="hasPlatform" className="text-xs cursor-pointer">Linked coding platform only</label>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Skills</Label>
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
                placeholder="Search by candidate name, skill, or institution..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 bg-card text-sm"
              />
            </div>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="h-9 w-[180px] bg-card text-xs">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="problems">Most Problems Solved</SelectItem>
                <SelectItem value="rating">Highest Recorded Rating</SelectItem>
                <SelectItem value="match">Relevance</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-xl bg-muted/60 animate-pulse" />)}
            </div>
          ) : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card py-14 text-center space-y-2">
              <Search className="h-10 w-10 mx-auto text-muted-foreground/45" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No candidates match your criteria</p>
              <p className="text-xs text-muted-foreground">Try widening your filters or clearing skill tags.</p>
            </div>
          ) : (
            <div className={view === "grid" ? "grid gap-4 sm:grid-cols-2" : "space-y-3"}>
              {visible.map((candidate) => {
                const isCompared = compareIds.includes(candidate._id)
                return (
                  <article
                    key={candidate._id}
                    className={`rounded-xl border bg-card p-5 space-y-3 transition-colors ${isCompared ? "border-[#6D28D9]" : "border-border hover:border-border/80"}`}
                  >
                    <div className="flex items-start gap-3">
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarFallback className="bg-muted text-foreground font-semibold text-xs">
                          {candidate.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-foreground truncate">{candidate.name}</h3>
                          {candidate.isOpenToWork && (
                            <Badge variant="outline" className="text-xs border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                              Open to work
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">
                          {[candidate.college, candidate.branch, candidate.year ? `Class of ${candidate.year}` : null].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>

                    {/* Transparent verified evidence (no arbitrary % match) */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span><strong className="text-foreground tabular-nums">{candidate.problems}</strong> problems solved</span>
                      {candidate.rating > 0 && (
                        <span>Peak rating <strong className="text-foreground tabular-nums">{candidate.rating}</strong></span>
                      )}
                      {(candidate.stats?.githubContributions ?? 0) > 0 && (
                        <span><strong className="text-foreground tabular-nums">{candidate.stats?.githubContributions}</strong> GitHub contribs</span>
                      )}
                      {candidate.platforms?.length > 0 && (
                        <span>Platforms: {candidate.platforms.join(", ")}</span>
                      )}
                    </div>

                    {candidate.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {candidate.skills.slice(0, 6).map((skill) => (
                          <span key={skill} className="rounded-md border border-border bg-muted/30 px-2 py-0.5 text-xs text-foreground">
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
                        Compare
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

      {/* Side-by-side Candidate Comparison Dialog */}
      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="w-[92vw] max-w-4xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Compare Candidates ({comparedCandidates.length})</DialogTitle>
            <DialogDescription>
              Factual side-by-side comparison. Coding metrics represent platform practice activity, not complete employability.
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="p-3 font-semibold text-muted-foreground">Metric</th>
                  {comparedCandidates.map((c) => (
                    <th key={c._id} className="p-3 font-semibold text-foreground">{c.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                <tr>
                  <td className="p-3 text-muted-foreground">Institution</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 text-foreground">{c.college || "—"}</td>)}
                </tr>
                <tr>
                  <td className="p-3 text-muted-foreground">Department / Batch</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 text-foreground">{[c.branch, c.year].filter(Boolean).join(" · ") || "—"}</td>)}
                </tr>
                <tr>
                  <td className="p-3 text-muted-foreground">Problems Solved</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 font-semibold tabular-nums text-foreground">{c.problems}</td>)}
                </tr>
                <tr>
                  <td className="p-3 text-muted-foreground">Highest Rating</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 tabular-nums text-foreground">{c.rating > 0 ? c.rating : "Not recorded"}</td>)}
                </tr>
                <tr>
                  <td className="p-3 text-muted-foreground">GitHub Contributions</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 tabular-nums text-foreground">{c.stats?.githubContributions ?? "—"}</td>)}
                </tr>
                <tr>
                  <td className="p-3 text-muted-foreground">Connected Platforms</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 text-foreground">{c.platforms?.join(", ") || "None"}</td>)}
                </tr>
                <tr>
                  <td className="p-3 text-muted-foreground">Reported Skills</td>
                  {comparedCandidates.map((c) => <td key={c._id} className="p-3 text-foreground">{c.skills.join(", ") || "None"}</td>)}
                </tr>
              </tbody>
            </table>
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
      />
    </div>
  )
}
