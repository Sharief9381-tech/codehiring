"use client"

import { useEffect, useState, useCallback, useMemo } from "react"
import Link from "next/link"
import { Button } from "@/frontend/components/ui/button"
import { Input } from "@/frontend/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/frontend/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/frontend/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"
import {
  Building2,
  Handshake,
  Search,
  FileText,
  Calendar,
  Award,
  RefreshCw,
  AlertCircle,
  Eye,
  Briefcase,
} from "lucide-react"
import { StatusBadge } from "@/frontend/components/dashboard/ui/status-badge"
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui/section-card"
import { formatReadableDate } from "@/shared/college-utils"

interface LiveCompanyRecord {
  name: string
  hired: number
  activeDrives: number
  totalDrives: number
  roles: string[]
  latestDeadline: string | null
  engagementTypes: string[]
}

export function CompanyNetwork() {
  const [hiring, setHiring] = useState<Array<{ company: string; hired: number }>>([])
  const [drives, setDrives] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<LiveCompanyRecord | null>(null)

  const loadNetwork = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, drivesRes] = await Promise.all([
        fetch("/api/college/dashboard", { cache: "no-store" }),
        fetch("/api/drives", { cache: "no-store" }),
      ])
      if (!dashRes.ok && !drivesRes.ok) throw new Error("Failed to fetch network data")
      const [dashJson, drivesJson] = await Promise.all([
        dashRes.ok ? dashRes.json() : null,
        drivesRes.ok ? drivesRes.json() : null,
      ])
      setHiring(Array.isArray(dashJson?.companyHiring) ? dashJson.companyHiring : [])
      setDrives(Array.isArray(drivesJson?.drives) ? drivesJson.drives : [])
    } catch {
      setError("Unable to load company records right now. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadNetwork()
  }, [loadNetwork])

  // Build real company directory strictly from verified student placements + campus drives
  const companies = useMemo<LiveCompanyRecord[]>(() => {
    const map = new Map<string, LiveCompanyRecord>()
    const ensure = (rawName: string) => {
      const name = rawName.trim()
      if (!map.has(name)) {
        map.set(name, {
          name,
          hired: 0,
          activeDrives: 0,
          totalDrives: 0,
          roles: [],
          latestDeadline: null,
          engagementTypes: [],
        })
      }
      return map.get(name)!
    }

    for (const row of hiring) {
      if (!row?.company) continue
      const rec = ensure(row.company)
      rec.hired += Number(row.hired) || 0
    }

    for (const d of drives) {
      const compName = String(d?.companyName || "").trim()
      if (!compName) continue
      const rec = ensure(compName)
      rec.totalDrives++
      if (d.status === "active" || d.status === "upcoming") rec.activeDrives++
      if (d.title && !rec.roles.includes(d.title)) rec.roles.push(d.title)
      if (d.type && !rec.engagementTypes.includes(d.type)) rec.engagementTypes.push(d.type)
      if (d.applicationDeadline && (!rec.latestDeadline || d.applicationDeadline > rec.latestDeadline)) {
        rec.latestDeadline = d.applicationDeadline
      }
    }

    return Array.from(map.values()).sort((a, b) => b.hired - a.hired || b.activeDrives - a.activeDrives || a.name.localeCompare(b.name))
  }, [hiring, drives])

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return companies
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.roles.some((r) => r.toLowerCase().includes(q)) ||
        c.engagementTypes.some((t) => t.toLowerCase().includes(q)),
    )
  }, [companies, search])

  const scheduledDrives = useMemo(
    () => drives.filter((d) => d.status !== "completed" && d.status !== "cancelled"),
    [drives],
  )

  return (
    <div className="space-y-6 pb-10">
      <header className="flex flex-col gap-4 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Institutional Relations &amp; Recruiting History
          </p>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Handshake className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            Company Network
          </h1>
          <p className="text-sm text-muted-foreground">
            Live directory built from your institution&apos;s campus drives and recorded student placements.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => void loadNetwork()} disabled={loading} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
          <Button asChild size="sm" className="gap-1.5 bg-violet-700 hover:bg-violet-800 text-[#ffffff] border-0">
            <Link href="/college/drives">
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              Manage Campus Drives
            </Link>
          </Button>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 text-foreground">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Button size="sm" variant="outline" onClick={() => void loadNetwork()}>
            Retry
          </Button>
        </div>
      )}

      <Tabs defaultValue="partners" className="space-y-4">
        <TabsList className="h-10">
          <TabsTrigger value="partners" className="gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Organizations ({companies.length})
          </TabsTrigger>
          <TabsTrigger value="hiring" className="gap-1.5 text-xs">
            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
            Hiring Outcomes ({hiring.length})
          </TabsTrigger>
          <TabsTrigger value="visits" className="gap-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Scheduled Drives ({scheduledDrives.length})
          </TabsTrigger>
          <TabsTrigger value="mou" className="gap-1.5 text-xs">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            MoU Register
          </TabsTrigger>
          <TabsTrigger value="training" className="gap-1.5 text-xs">
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            Training Programs
          </TabsTrigger>
        </TabsList>

        {/* Live Organizations Directory */}
        <TabsContent value="partners" className="space-y-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              placeholder="Search organization, role, or engagement type..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 bg-card text-sm"
            />
          </div>

          <SectionCard
            title="Recruiting Organizations"
            description="Compiled strictly from recorded student placements and campus drives linked to your institution."
            loading={loading}
          >
            {filteredCompanies.length === 0 ? (
              <EmptyState
                icon={Building2}
                title={search.trim() ? "No matching organizations" : "No recruiting organizations recorded yet"}
                description={
                  search.trim()
                    ? "Try a different search term."
                    : "Organizations appear here automatically when campus drives are created or placed students record their employer name."
                }
                action={
                  !search.trim() ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href="/college/drives">Create Campus Drive</Link>
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Organization</TableHead>
                      <TableHead className="text-xs font-semibold">Engagement Types</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Active Drives</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Total Drives</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Students Placed</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCompanies.map((c) => (
                      <TableRow key={c.name} className="hover:bg-muted/30 transition-colors">
                        <TableCell>
                          <p className="font-medium text-sm text-foreground">{c.name}</p>
                          {c.roles.length > 0 && (
                            <p className="text-xs text-muted-foreground truncate max-w-[240px]">
                              {c.roles.slice(0, 2).join(", ")}
                              {c.roles.length > 2 ? ` +${c.roles.length - 2}` : ""}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {c.engagementTypes.length > 0 ? c.engagementTypes.join(", ") : "Recorded hire"}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums text-foreground">
                          {c.activeDrives}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                          {c.totalDrives}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {c.hired}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => setSelected(c)} className="h-8 gap-1 text-xs">
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Inspect
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* Live Hiring Outcomes */}
        <TabsContent value="hiring">
          <SectionCard
            title="Verified Campus Hiring Outcomes"
            description="Employer hire counts derived directly from students marked as Placed."
            loading={loading}
          >
            {hiring.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No verified hires recorded yet"
                description="When placed students record their employer name on their profile, verified hiring totals appear here automatically."
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Company Name</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Students Placed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {hiring.map((c) => (
                      <TableRow key={c.company}>
                        <TableCell className="font-medium text-sm text-foreground">{c.company}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {c.hired}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* Live Scheduled Drives */}
        <TabsContent value="visits">
          <SectionCard
            title="Scheduled Campus Drives"
            description="Live active and upcoming recruitment drives linked to your institution."
            loading={loading}
          >
            {scheduledDrives.length === 0 ? (
              <EmptyState
                icon={Calendar}
                title="No active or upcoming drives scheduled"
                description="Publish a campus drive to track schedules, deadlines, and applicant totals here."
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link href="/college/drives">Open Campus Drives</Link>
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="text-xs font-semibold">Organization</TableHead>
                      <TableHead className="text-xs font-semibold">Role</TableHead>
                      <TableHead className="text-xs font-semibold">Deadline</TableHead>
                      <TableHead className="text-right text-xs font-semibold">Applicants</TableHead>
                      <TableHead className="text-xs font-semibold">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scheduledDrives.map((d) => (
                      <TableRow key={d._id}>
                        <TableCell className="font-medium text-sm text-foreground">{d.companyName || "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{d.title}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {d.applicationDeadline ? formatReadableDate(d.applicationDeadline) : "Not set"}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums text-foreground">
                          {d.applicationCount ?? 0}
                        </TableCell>
                        <TableCell><StatusBadge status={d.status || "active"} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </TabsContent>

        {/* Honest Empty States for unconfigured CRM tables */}
        <TabsContent value="mou">
          <SectionCard
            title="MoU Register"
            description="Official memoranda of understanding signed with recruiting partners."
          >
            <EmptyState
              icon={FileText}
              title="No MoU records stored yet"
              description="MoU document tracking is not yet populated for your institution. Zero placeholder agreements are shown."
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="training">
          <SectionCard
            title="Industry Training Programs"
            description="Workshops, certification bootcamps, and partner-led student training."
          >
            <EmptyState
              icon={Award}
              title="No training programs recorded yet"
              description="To notify students about upcoming workshops or training sessions, publish a Training & Workshop announcement."
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/college/announcements">Post Training Announcement</Link>
                </Button>
              }
            />
          </SectionCard>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{selected?.name}</DialogTitle>
            <DialogDescription>
              Live summary compiled from recorded campus drives and student placements.
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 py-2 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">Placed</p>
                  <p className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {selected.hired}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">Active Drives</p>
                  <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">{selected.activeDrives}</p>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">Total Drives</p>
                  <p className="text-lg font-bold tabular-nums text-foreground mt-0.5">{selected.totalDrives}</p>
                </div>
              </div>
              {selected.roles.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Recorded Roles</p>
                  <p className="text-foreground">{selected.roles.join(", ")}</p>
                </div>
              )}
              {selected.latestDeadline && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Latest Application Deadline</p>
                  <p className="text-foreground">{formatReadableDate(selected.latestDeadline)}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
