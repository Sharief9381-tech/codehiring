"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Label } from "@/frontend/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/frontend/components/ui/select"
import { toast } from "sonner"
import { Building2, Plus, X, Save, Loader2, Calendar, Copy, CheckCircle2, Info } from "lucide-react"

function buildYearChoices(current: string, saved: string[]): string[] {
  const startYear = Number(current.slice(0, 4)) || new Date().getFullYear()
  const base = [-1, 0, 1, 2].map((delta) => {
    const y = startYear + delta
    return `${y}-${String((y + 1) % 100).padStart(2, "0")}`
  })
  return Array.from(new Set([...base, ...saved])).sort().reverse()
}

const STARTER_SUGGESTIONS = ["CSE", "IT", "ECE", "EEE", "MECH", "CIVIL", "AI&DS", "CSM", "CSD", "Chemical", "BioTech"]

export function BranchCatalogManager() {
  const [academicYear, setAcademicYear] = useState("")
  const [currentAcademicYear, setCurrentAcademicYear] = useState("")
  const [collegeName, setCollegeName] = useState("")
  const [collegeCode, setCollegeCode] = useState("")
  const [savedYears, setSavedYears] = useState<string[]>([])
  const [branches, setBranches] = useState<string[]>([])
  const [studentDerived, setStudentDerived] = useState<string[]>([])
  const [configured, setConfigured] = useState(false)
  const [isSuggestedFromPrevious, setIsSuggestedFromPrevious] = useState(false)
  const [previousYear, setPreviousYear] = useState<string | null>(null)
  const [newBranch, setNewBranch] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadYear = useCallback(async (yr?: string) => {
    setLoading(true)
    try {
      const qs = yr ? `?year=${encodeURIComponent(yr)}` : ""
      const res = await fetch(`/api/college/branches${qs}`, { cache: "no-store" })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setCollegeName(data.collegeName || "")
      setCollegeCode(data.collegeCode || "")
      setCurrentAcademicYear(data.currentAcademicYear || "")
      setAcademicYear(data.academicYear || data.currentAcademicYear || "")
      setSavedYears(Array.isArray(data.years) ? data.years : [])
      setBranches(Array.isArray(data.branches) ? data.branches : [])
      setStudentDerived(Array.isArray(data.studentDerivedBranches) ? data.studentDerivedBranches : [])
      setConfigured(Boolean(data.configured))
      setIsSuggestedFromPrevious(Boolean(data.isSuggestedFromPrevious))
      setPreviousYear(data.previousYear || null)
    } catch {
      toast.error("Unable to load college branches right now.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadYear()
  }, [loadYear])

  const addBranch = (raw?: string) => {
    const val = (raw ?? newBranch).trim().replace(/\s+/g, " ")
    if (!val) return
    if (branches.some((b) => b.toLowerCase() === val.toLowerCase())) {
      toast.info(`${val} is already in the list.`)
      return
    }
    setBranches((prev) => [...prev, val])
    if (!raw) setNewBranch("")
  }

  const removeBranch = (target: string) => {
    setBranches((prev) => prev.filter((b) => b !== target))
  }

  const handleSave = async () => {
    if (branches.length === 0) {
      toast.error("Add at least one branch before saving.")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/college/branches", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academicYear, branches }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to save branches")
      setConfigured(true)
      setIsSuggestedFromPrevious(false)
      if (!savedYears.includes(academicYear)) {
        setSavedYears((prev) => [...prev, academicYear].sort().reverse())
      }
      toast.success(`Saved ${data.branches.length} branches for ${academicYear}.`)
    } catch (e: any) {
      toast.error(e?.message || "Could not save branches.")
    } finally {
      setSaving(false)
    }
  }

  const yearChoices = currentAcademicYear ? buildYearChoices(currentAcademicYear, savedYears) : []
  const missingFromStudents = studentDerived.filter(
    (sb) => !branches.some((b) => b.toLowerCase() === sb.toLowerCase()),
  )
  const unusedSuggestions = STARTER_SUGGESTIONS.filter(
    (s) => !branches.some((b) => b.toLowerCase() === s.toLowerCase()),
  )

  return (
    <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Building2 className="h-5 w-5 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
            Academic Year Branches
          </h2>
          <p className="text-xs text-muted-foreground max-w-2xl">
            Maintain the exact branches offered by {collegeName || "your college"}
            {collegeCode ? ` (${collegeCode})` : ""} for each academic year. Update before every new year starts —
            these branches automatically populate Announcements and department targeting.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Calendar className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Select value={academicYear} onValueChange={(v) => void loadYear(v)} disabled={loading || !academicYear}>
            <SelectTrigger className="w-36 h-9 text-xs font-medium">
              <SelectValue placeholder="Academic year" />
            </SelectTrigger>
            <SelectContent>
              {yearChoices.map((y) => (
                <SelectItem key={y} value={y}>
                  {y} {y === currentAcademicYear ? "(Current)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Status banner */}
      {!loading && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            configured
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : isSuggestedFromPrevious
                ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "border-border bg-muted/40 text-muted-foreground"
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            {configured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Branches saved for {academicYear} ({branches.length} total).
              </>
            ) : isSuggestedFromPrevious ? (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Pre-filled from {previousYear}. Review any additions/removals and click Save for {academicYear}.
              </>
            ) : (
              <>
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                No branches configured yet for {academicYear}. Add your college&apos;s branches below and save.
              </>
            )}
          </span>
        </div>
      )}

      {loading ? (
        <div className="h-24 rounded-xl bg-muted/50 animate-pulse" />
      ) : (
        <>
          {/* Current Branch Chips */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-foreground">
              Branches Offered in {academicYear} ({branches.length})
            </Label>
            {branches.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-xl border border-dashed border-border bg-muted/20 p-4">
                No branches added yet. Type a branch name below or click quick-add suggestions.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {branches.map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {b}
                    <button
                      type="button"
                      onClick={() => removeBranch(b)}
                      aria-label={`Remove ${b}`}
                      className="rounded-sm text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Add Branch Input */}
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Add branch (e.g., CSE, CSM, AI&DS, ECE, Mechanical)..."
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addBranch()
                }
              }}
              className="h-9 text-sm"
            />
            <Button type="button" variant="outline" onClick={() => addBranch()} className="gap-1.5 h-9 shrink-0">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Branch
            </Button>
          </div>

          {/* Branches found from registered students */}
          {missingFromStudents.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">
                Detected from registered students (click to include):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {missingFromStudents.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => addBranch(b)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    {b}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick-add starter suggestions */}
          {unusedSuggestions.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Quick-add common branches:</p>
              <div className="flex flex-wrap gap-1.5">
                {unusedSuggestions.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => addBranch(b)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    {b}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-3 border-t border-border">
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving || branches.length === 0 || !collegeCode}
              className="gap-1.5 bg-violet-600 hover:bg-violet-700 text-[#ffffff] border-0"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
              Save Branches for {academicYear}
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
