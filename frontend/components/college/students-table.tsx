"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import Link from "next/link"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Avatar, AvatarFallback } from "@/frontend/components/ui/avatar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/frontend/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/frontend/components/ui/dropdown-menu"
import {
  Search,
  Download,
  RefreshCw,
  Users,
  ArrowUpDown,
  Columns3,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Eye,
  AlertCircle,
  Copy,
  Check,
} from "lucide-react"
import { toast } from "sonner"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { StudentProfileModal } from "@/frontend/components/college/student-profile-modal"
import { downloadCsvFile } from "@/shared/college-utils"

interface StudentRow {
  id: string
  name: string
  email: string
  rollNumber?: string
  department: string
  year: number | null
  collegeCode: string
  cgpa: number | null
  skills: string[]
  totalProblems: number
  githubContributions: number
  contestsAttended: number
  currentRating: number
  activityLevel: string
  overallRank: string
  primaryLanguages: string[]
  linkedPlatforms: string[]
  platformCount: number
  profileCompletionPct: number
  missingItems: string[]
  hasResume: boolean
  hasLinkedin: boolean
  isOpenToWork: boolean
  placementStatus: string
  placedCompany: string | null
  packageLpa: number | null
  lastStatsUpdate?: string | null
  createdAt: string
}

type SortKey = "name" | "department" | "year" | "totalProblems" | "profileCompletionPct" | "platformCount"

interface ColumnVisibility {
  department: boolean
  batch: boolean
  profile: boolean
  platforms: boolean
  coding: boolean
  skills: boolean
  status: boolean
}

const DEFAULT_COLUMNS: ColumnVisibility = {
  department: true,
  batch: true,
  profile: true,
  platforms: true,
  coding: true,
  skills: true,
  status: true,
}

const PLATFORM_LABELS: Record<string, string> = {
  leetcode: "LC",
  github: "GH",
  codechef: "CC",
  codeforces: "CF",
  hackerrank: "HR",
  geeksforgeeks: "GfG",
  hackerearth: "HE",
  atcoder: "AC",
}

export function StudentsTable() {
  const [students, setStudents] = useState<StudentRow[]>([])
  const [availableDepartments, setAvailableDepartments] = useState<string[]>([])
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const [unfilteredTotal, setUnfilteredTotal] = useState(0)
  const [college, setCollege] = useState<{ name: string; code: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)

  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [department, setDepartment] = useState("all")
  const [year, setYear] = useState("all")
  const [status, setStatus] = useState("all")
  const [connectivity, setConnectivity] = useState("all")
  const [sortKey, setSortKey] = useState<SortKey>("profileCompletionPct")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const [columns, setColumns] = useState<ColumnVisibility>(DEFAULT_COLUMNS)
  const [selectedStudent, setSelectedStudent] = useState<StudentRow | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const handleCopyCode = () => {
    if (!college?.code) return
    navigator.clipboard?.writeText(college.code).then(() => {
      setCopiedCode(true)
      toast.success(`Copied institution code "${college.code}"`)
      setTimeout(() => setCopiedCode(false), 2000)
    }).catch(() => toast.error("Could not copy code"))
  }

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const fetchStudents = useCallback(async () => {
    setLoading(true)
    setError(null)
    setErrorStatus(null)
    try {
      const params = new URLSearchParams()
      if (department !== "all") params.set("department", department)
      if (year !== "all") params.set("year", year)
      if (status !== "all") params.set("status", status)
      if (connectivity !== "all") params.set("connectivity", connectivity)
      if (debouncedSearch) params.set("search", debouncedSearch)

      const res = await fetch(`/api/college/students?${params.toString()}`, { cache: "no-store" })
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}))
        const serverMsg = typeof errBody?.error === "string" && errBody.error.trim() ? errBody.error.trim() : null
        setErrorStatus(res.status)
        if (res.status === 401) {
          setError(serverMsg || "Your session has expired. Please sign in again.")
        } else if (res.status === 403) {
          setError(serverMsg || "Your college must be verified before accessing the student directory.")
        } else if (res.status === 503) {
          setError(serverMsg || "The student directory service is temporarily unavailable. Please try again shortly.")
        } else {
          setError(serverMsg || "Unable to load student directory. Please try again.")
        }
        setStudents([])
        return
      }
      const data = await res.json()
      setStudents(Array.isArray(data.students) ? data.students : [])
      setAvailableDepartments(Array.isArray(data.availableDepartments) ? data.availableDepartments : [])
      setAvailableYears(Array.isArray(data.availableYears) ? data.availableYears : [])
      setUnfilteredTotal(Number(data.unfilteredTotal ?? data.total ?? 0))
      setCollege(data.college ?? null)
      setPage(1)
    } catch {
      setErrorStatus(null)
      setError("Unable to load student directory. Please check your connection and try again.")
      setStudents([])
    } finally {
      setLoading(false)
    }
  }, [department, year, status, connectivity, debouncedSearch])

  useEffect(() => {
    void fetchStudents()
  }, [fetchStudents])

  const sorted = useMemo(() => {
    const copy = [...students]
    copy.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1
      switch (sortKey) {
        case "name":
          return a.name.localeCompare(b.name) * dir
        case "department":
          return a.department.localeCompare(b.department) * dir
        case "year":
          return ((a.year ?? 0) - (b.year ?? 0)) * dir
        case "totalProblems":
          return (a.totalProblems - b.totalProblems) * dir
        case "platformCount":
          return (a.platformCount - b.platformCount) * dir
        case "profileCompletionPct":
        default:
          return (a.profileCompletionPct - b.profileCompletionPct) * dir
      }
    })
    return copy
  }, [students, sortKey, sortDir])

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
    else {
      setSortKey(key)
      setSortDir(key === "name" || key === "department" ? "asc" : "desc")
    }
  }

  const hasFilters =
    department !== "all" || year !== "all" || status !== "all" || connectivity !== "all" || search.trim() !== ""

  const resetFilters = () => {
    setDepartment("all")
    setYear("all")
    setStatus("all")
    setConnectivity("all")
    setSearch("")
  }

  const handleExport = () => {
    const safeName = (college?.name || "college").replace(/[^a-z0-9]+/gi, "_").toLowerCase()
    const headers = [
      "Name",
      "Email",
      "Roll Number",
      "Department",
      "Graduation Batch",
      "Profile Completion (%)",
      "Missing Profile Items",
      "Skills",
      "Coding Platforms Connected",
      "Problems Solved",
      "Highest Rating",
      "Resume Uploaded",
      "Placement Status",
      "Placed Company",
      "Package (LPA)",
    ]
    const rows = sorted.map((s) => [
      s.name,
      s.email,
      s.rollNumber || "Not recorded",
      s.department,
      s.year ?? "Unspecified",
      s.profileCompletionPct,
      s.missingItems.join("; "),
      s.skills.join("; "),
      s.linkedPlatforms.join("; "),
      s.totalProblems,
      s.currentRating > 0 ? s.currentRating : "Not recorded",
      s.hasResume ? "Yes" : "No",
      s.placementStatus,
      s.placedCompany || "",
      s.packageLpa ?? "",
    ])
    downloadCsvFile(`${safeName}_student_directory_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows)
  }

  const connectedCount = students.filter((s) => s.platformCount > 0).length
  const readyCount = students.filter((s) => s.profileCompletionPct >= 80).length
  const supportCount = students.filter((s) => s.placementStatus !== "placed" && s.profileCompletionPct < 70).length

  return (
    <>
      <div className="min-w-0 rounded-xl border border-border bg-card overflow-hidden">
        {/* Directory header */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-border/70 px-4 sm:px-5 py-4 min-w-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
              Student Directory
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                {loading
                  ? "Loading student directory..."
                  : error
                    ? errorStatus === 403
                      ? "Verification required to access student records"
                      : "Student directory currently unavailable"
                    : unfilteredTotal === 0
                      ? "No student records registered yet"
                      : students.length === unfilteredTotal
                        ? `${students.length} registered student${students.length === 1 ? "" : "s"}`
                        : `Showing ${students.length} of ${unfilteredTotal} registered students`}
              </span>
              {!loading && !error && unfilteredTotal > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{connectedCount} with linked coding profiles</span>
                  <span aria-hidden="true">·</span>
                  <span>{readyCount} profile-ready</span>
                  <span aria-hidden="true">·</span>
                  <span>{supportCount} may benefit from guidance</span>
                </>
              )}
              {college?.code && (
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                  title="Copy institution registration code"
                >
                  Code: {college.code}
                  {copiedCode ? (
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                  )}
                </button>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void fetchStudents()} disabled={loading} className="gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="text-xs">Visible columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(
                  [
                    ["department", "Department"],
                    ["batch", "Graduation Batch"],
                    ["profile", "Profile Readiness"],
                    ["platforms", "Coding Platforms"],
                    ["coding", "Coding Summary"],
                    ["skills", "Skills"],
                    ["status", "Placement Status"],
                  ] as Array<[keyof ColumnVisibility, string]>
                ).map(([key, label]) => (
                  <DropdownMenuCheckboxItem
                    key={key}
                    checked={columns[key]}
                    onCheckedChange={(v) => setColumns((prev) => ({ ...prev, [key]: Boolean(v) }))}
                    className="text-xs"
                  >
                    {label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={sorted.length === 0}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-col gap-3 border-b border-border/60 bg-muted/20 px-4 sm:px-5 py-3.5 xl:flex-row xl:items-center min-w-0">
          <div className="relative flex-1 min-w-0 w-full">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search by name, roll number, email, department, or skill..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 bg-background text-sm w-full"
              aria-label="Search students"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center min-w-0">
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger className="h-9 w-full sm:w-[150px] bg-background text-xs" aria-label="Filter by department">
                <SelectValue placeholder="Department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {availableDepartments.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={year} onValueChange={setYear}>
              <SelectTrigger className="h-9 w-full sm:w-[125px] bg-background text-xs" aria-label="Filter by graduation batch">
                <SelectValue placeholder="Batch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Batches</SelectItem>
                {availableYears.map((yr) => (
                  <SelectItem key={yr} value={String(yr)}>
                    Batch {yr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-full sm:w-[138px] bg-background text-xs" aria-label="Filter by placement status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="placed">Placed</SelectItem>
                <SelectItem value="interviewing">Interviewing</SelectItem>
                <SelectItem value="searching">Awaiting Placement</SelectItem>
              </SelectContent>
            </Select>

            <Select value={connectivity} onValueChange={setConnectivity}>
              <SelectTrigger className="h-9 w-full sm:w-[148px] bg-background text-xs" aria-label="Filter by platform connectivity">
                <SelectValue placeholder="Platforms" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Profiles</SelectItem>
                <SelectItem value="connected">Platforms Linked</SelectItem>
                <SelectItem value="unconnected">No Platform Linked</SelectItem>
              </SelectContent>
            </Select>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9 gap-1 text-xs text-muted-foreground hover:text-foreground">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Body */}
        {error ? (
          <div role="alert" className="p-8 text-center space-y-3">
            <AlertCircle className={`h-8 w-8 mx-auto ${errorStatus === 403 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400"}`} aria-hidden="true" />
            <p className="text-sm font-medium text-foreground max-w-md mx-auto">{error}</p>
            {errorStatus === 403 && (
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Complete your institution profile and wait for administrator verification to view student records.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {errorStatus === 403 && (
                <Button asChild size="sm">
                  <Link href="/college/profile">View College Profile</Link>
                </Button>
              )}
              {errorStatus === 401 && (
                <Button asChild size="sm">
                  <Link href="/login">Sign In</Link>
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => void fetchStudents()}>
                Retry
              </Button>
            </div>
          </div>
        ) : loading ? (
          <div className="p-6 space-y-3" aria-busy="true" aria-label="Loading student records">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 w-full rounded-lg bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <Users className="h-10 w-10 mx-auto text-muted-foreground/50" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">
              {hasFilters ? "No students match the selected filters" : "No student records registered yet"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {hasFilters
                ? "Try clearing one or more filters to view the full institutional directory."
                : "Students will appear automatically once they register using your institution code."}
            </p>
            {hasFilters && (
              <Button variant="outline" size="sm" onClick={resetFilters} className="mt-2">
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableHead>
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                    >
                      Student <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </TableHead>
                  {columns.department && (
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort("department")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Department <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </TableHead>
                  )}
                  {columns.batch && (
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort("year")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Batch <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </TableHead>
                  )}
                  {columns.profile && (
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort("profileCompletionPct")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Profile <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </TableHead>
                  )}
                  {columns.platforms && (
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => toggleSort("platformCount")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Platforms <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </TableHead>
                  )}
                  {columns.coding && (
                    <TableHead className="text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("totalProblems")}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground ml-auto"
                      >
                        Problems <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </TableHead>
                  )}
                  {columns.skills && <TableHead className="text-xs font-semibold text-muted-foreground">Skills</TableHead>}
                  {columns.status && <TableHead className="text-xs font-semibold text-muted-foreground">Status</TableHead>}
                  <TableHead className="w-[70px] text-right text-xs font-semibold text-muted-foreground">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((student) => {
                  const initials = student.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()
                  const readinessBarColor =
                    student.profileCompletionPct >= 80
                      ? "bg-emerald-600"
                      : student.profileCompletionPct >= 50
                        ? "bg-amber-500"
                        : "bg-slate-400"

                  return (
                    <TableRow key={student.id} className="hover:bg-muted/30 transition-colors">
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="font-medium text-foreground text-sm truncate">{student.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {student.rollNumber || student.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      {columns.department && (
                        <TableCell className="text-sm text-foreground whitespace-nowrap">{student.department}</TableCell>
                      )}

                      {columns.batch && (
                        <TableCell className="text-sm tabular-nums text-muted-foreground whitespace-nowrap">
                          {student.year ?? "—"}
                        </TableCell>
                      )}

                      {columns.profile && (
                        <TableCell>
                          <div className="min-w-[100px] space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold tabular-nums text-foreground">
                                {student.profileCompletionPct}%
                              </span>
                              <span className="text-muted-foreground">
                                {student.profileCompletionPct >= 80
                                  ? "Ready"
                                  : student.profileCompletionPct >= 50
                                    ? "In progress"
                                    : "Needs guidance"}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className={`h-full rounded-full ${readinessBarColor}`}
                                style={{ width: `${student.profileCompletionPct}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>
                      )}

                      {columns.platforms && (
                        <TableCell>
                          {student.platformCount > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[140px]">
                              {student.linkedPlatforms.slice(0, 4).map((p) => (
                                <span
                                  key={p}
                                  title={p}
                                  className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-xs font-medium text-foreground"
                                >
                                  {PLATFORM_LABELS[p.toLowerCase()] ?? p.slice(0, 2).toUpperCase()}
                                </span>
                              ))}
                              {student.linkedPlatforms.length > 4 && (
                                <span className="text-xs text-muted-foreground">+{student.linkedPlatforms.length - 4}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not linked</span>
                          )}
                        </TableCell>
                      )}

                      {columns.coding && (
                        <TableCell className="text-right tabular-nums">
                          <span className="font-semibold text-sm text-foreground">
                            {student.platformCount > 0 ? student.totalProblems.toLocaleString("en-US") : "—"}
                          </span>
                          {student.currentRating > 0 && (
                            <p className="text-xs text-muted-foreground">Rating {student.currentRating}</p>
                          )}
                        </TableCell>
                      )}

                      {columns.skills && (
                        <TableCell>
                          {student.skills.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[160px]">
                              {student.skills.slice(0, 2).map((sk) => (
                                <span
                                  key={sk}
                                  className="rounded border border-border/80 bg-background px-2 py-0.5 text-xs text-muted-foreground truncate max-w-[90px]"
                                >
                                  {sk}
                                </span>
                              ))}
                              {student.skills.length > 2 && (
                                <span className="text-xs text-muted-foreground">+{student.skills.length - 2}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Not added</span>
                          )}
                        </TableCell>
                      )}

                      {columns.status && (
                        <TableCell>
                          <StatusBadge
                            status={student.placementStatus === "searching" ? "Awaiting Placement" : student.placementStatus}
                          />
                        </TableCell>
                      )}

                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedStudent(student)}
                          className="h-8 gap-1 text-xs"
                          aria-label={`Inspect ${student.name}`}
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Pagination footer */}
        {!loading && sorted.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border/70 px-5 py-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sorted.length)} of {sorted.length}
              </span>
              <span aria-hidden="true">·</span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v))
                  setPage(1)
                }}
              >
                <SelectTrigger className="h-7 w-[92px] text-xs" aria-label="Rows per page">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="15">15 / page</SelectItem>
                  <SelectItem value="25">25 / page</SelectItem>
                  <SelectItem value="50">50 / page</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </Button>
              <span className="px-2 tabular-nums font-medium text-foreground">
                Page {safePage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <StudentProfileModal
        student={selectedStudent as any}
        open={Boolean(selectedStudent)}
        onClose={() => setSelectedStudent(null)}
      />
    </>
  )
}
