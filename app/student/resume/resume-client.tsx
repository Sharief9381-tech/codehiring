"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Link2,
  Loader2,
  PenLine,
  Plus,
  Sparkles,
  Star,
  Target,
  Trash2,
  Upload,
} from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { formatShortDate } from "@/frontend/components/student/dashboard/helpers"
import { ResumeBuilder } from "@/frontend/components/student/resume/resume-builder"
import { ResumeAnalysisPanel } from "@/frontend/components/student/resume/resume-analysis-panel"
import { ResumeJobMatcher } from "@/frontend/components/student/resume/resume-job-matcher"
import {
  ROLE_PRESETS,
  buildInitialResumeData,
  buildPrintableResumeHTML,
  fmtBytes,
  formatExtLabel,
  uid,
  type ResumeData,
  type ResumeVersion,
  type UploadedResumeRecord,
} from "@/frontend/components/student/resume/types"

const GUEST_PLATFORMS_KEY = "codehiring-guest-platforms"
const GUEST_PROFILE_KEY = "codehiring-guest-profile"
const VERSIONS_STORAGE_KEY = "codehiring-resume-versions"
const UPLOADED_STORAGE_KEY = "codehiring-guest-uploaded-resumes"
const MONGO_ID_RE = /^[a-f0-9]{24}$/i
const ALLOWED_EXT = [".pdf", ".docx", ".doc", ".txt"]
const MAX_FILE_BYTES = 5 * 1024 * 1024

type ActiveTool = "builder" | "analysis" | "matching" | "versions"

function dataUriToBlob(dataUri: string): Blob {
  const [meta, b64] = dataUri.split(",")
  const mime = meta.match(/data:([^;]+);/)?.[1] ?? "application/octet-stream"
  const bin = atob(b64 || "")
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

export function ResumeClient({ student: init, autoAnalyze = false }: { student: any; autoAnalyze?: boolean }) {
  const isGuestMode = !MONGO_ID_RE.test(String(init?._id ?? ""))
  const [student, setStudent] = useState<any>(init)
  const [activeTool, setActiveTool] = useState<ActiveTool>(autoAnalyze ? "analysis" : "builder")

  // Uploaded files state
  const [uploadedFiles, setUploadedFiles] = useState<UploadedResumeRecord[]>(() => {
    if (init?.resumeFile?.fileName) {
      return [
        {
          id: "server-primary",
          fileName: init.resumeFile.fileName,
          mimeType: init.resumeFile.mimeType ?? "application/octet-stream",
          sizeBytes: Number(init.resumeFile.sizeBytes ?? 0),
          uploadedAt: init.resumeFile.uploadedAt ?? new Date().toISOString(),
          isPrimary: true,
          source: "server",
        },
      ]
    }
    return []
  })
  const [inMemoryFiles, setInMemoryFiles] = useState<Record<string, File>>({})
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [showLinkBox, setShowLinkBox] = useState(false)
  const [link, setLink] = useState(init?.resumeUrl ?? "")
  const [savingLink, setSavingLink] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Resume Builder versions state
  const [versions, setVersions] = useState<ResumeVersion[]>([])
  const [activeVersionId, setActiveVersionId] = useState<string>("")
  const [newVersionName, setNewVersionName] = useState("")
  const [newVersionPreset, setNewVersionPreset] = useState<string>(ROLE_PRESETS[0])

  // AI Analysis state
  const [analysis, setAnalysis] = useState<any>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState("")

  // Hydrate guest profile/platforms + saved versions + local uploaded resumes
  useEffect(() => {
    let hydratedStudent = init
    if (isGuestMode) {
      try {
        const rawProfile = window.localStorage.getItem(GUEST_PROFILE_KEY)
        const rawPlatforms = window.localStorage.getItem(GUEST_PLATFORMS_KEY)
        const pProfile = rawProfile ? JSON.parse(rawProfile) : null
        const pPlatforms = rawPlatforms ? JSON.parse(rawPlatforms) : null
        hydratedStudent = {
          ...init,
          ...(pProfile && typeof pProfile === "object" ? pProfile : {}),
          linkedPlatforms: {
            ...(init?.linkedPlatforms || {}),
            ...(pPlatforms && typeof pPlatforms === "object" ? pPlatforms : {}),
          },
        }
        setStudent(hydratedStudent)
      } catch {
        // Ignore malformed storage
      }

      try {
        const rawUp = window.localStorage.getItem(UPLOADED_STORAGE_KEY)
        if (rawUp) {
          const parsed = JSON.parse(rawUp)
          if (Array.isArray(parsed) && parsed.length > 0) setUploadedFiles(parsed)
        }
      } catch {
        // Ignore malformed storage
      }
    }

    try {
      const rawVer = window.localStorage.getItem(VERSIONS_STORAGE_KEY)
      if (rawVer) {
        const parsed = JSON.parse(rawVer) as ResumeVersion[]
        if (Array.isArray(parsed) && parsed.length > 0) {
          setVersions(parsed)
          const primary = parsed.find((v) => v.isPrimary) ?? parsed[0]
          setActiveVersionId(primary.id)
          return
        }
      }
    } catch {
      // Fall through to seed initial version from real profile
    }

    const seeded: ResumeVersion = {
      id: uid("ver"),
      name: "Primary Resume",
      rolePreset: "General",
      isPrimary: true,
      updatedAt: new Date().toISOString(),
      data: buildInitialResumeData(hydratedStudent),
    }
    setVersions([seeded])
    setActiveVersionId(seeded.id)
  }, [init, isGuestMode])

  const persistVersions = (next: ResumeVersion[]) => {
    setVersions(next)
    try {
      window.localStorage.setItem(VERSIONS_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota errors
    }
  }

  const persistLocalUploads = (next: UploadedResumeRecord[]) => {
    setUploadedFiles(next)
    if (!isGuestMode) return
    try {
      // Avoid overflowing localStorage by stripping large data URIs over ~2MB
      const safe = next.map((item) =>
        item.dataUri && item.dataUri.length > 2_000_000 ? { ...item, dataUri: undefined } : item,
      )
      window.localStorage.setItem(UPLOADED_STORAGE_KEY, JSON.stringify(safe))
    } catch {
      // Keep in-memory state even if storage quota is full
    }
  }

  const activeVersion = useMemo(
    () => versions.find((v) => v.id === activeVersionId) ?? versions[0] ?? null,
    [versions, activeVersionId],
  )

  const primaryUpload = useMemo(
    () => uploadedFiles.find((f) => f.isPrimary) ?? uploadedFiles[0] ?? null,
    [uploadedFiles],
  )

  const handleBuilderChange = (nextData: ResumeData) => {
    if (!activeVersion) return
    const next = versions.map((v) =>
      v.id === activeVersion.id ? { ...v, data: nextData, updatedAt: new Date().toISOString() } : v,
    )
    persistVersions(next)
  }

  const handleUploadFile = async (file: File, replacePrimary = false) => {
    if (!ALLOWED_EXT.some((e) => file.name.toLowerCase().endsWith(e))) {
      toast.error("Please upload a PDF, DOCX, DOC, or TXT file.")
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("File is too large (max 5 MB).")
      return
    }

    setUploading(true)
    try {
      if (isGuestMode) {
        const reader = new FileReader()
        const dataUri: string = await new Promise((resolve, reject) => {
          reader.onload = () => resolve(String(reader.result ?? ""))
          reader.onerror = () => reject(new Error("Could not read file"))
          reader.readAsDataURL(file)
        })
        const newId = uid("file")
        setInMemoryFiles((prev) => ({ ...prev, [newId]: file }))
        const record: UploadedResumeRecord = {
          id: newId,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          isPrimary: true,
          source: "local",
          dataUri,
        }
        const base = replacePrimary && primaryUpload
          ? uploadedFiles.filter((f) => f.id !== primaryUpload.id)
          : uploadedFiles
        const next = [record, ...base.map((f) => ({ ...f, isPrimary: false }))]
        persistLocalUploads(next)
        toast.success(replacePrimary ? "Resume replaced!" : "Resume uploaded!")
      } else {
        const fd = new FormData()
        fd.append("file", file)
        const res = await fetch("/api/student/resume-upload", { method: "POST", body: fd })
        const data = await res.json().catch(() => null)
        if (res.ok && data?.success) {
          const rec: UploadedResumeRecord = {
            id: "server-primary",
            fileName: data.fileName,
            mimeType: data.mimeType ?? "application/octet-stream",
            sizeBytes: Number(data.sizeBytes ?? file.size),
            uploadedAt: new Date().toISOString(),
            isPrimary: true,
            source: "server",
          }
          setUploadedFiles([rec])
          setStudent((p: any) => ({ ...p, resumeFile: rec }))
          toast.success(replacePrimary ? "Resume replaced!" : "Resume uploaded!")
        } else {
          toast.error(data?.error || "Upload failed.")
        }
      }
    } catch {
      toast.error("Could not upload file.")
    } finally {
      setUploading(false)
    }
  }

  const handlePreviewUpload = (rec: UploadedResumeRecord) => {
    if (rec.source === "server") {
      window.open("/api/student/resume-download", "_blank", "noopener,noreferrer")
      return
    }
    const mem = inMemoryFiles[rec.id]
    const blob = mem ?? (rec.dataUri ? dataUriToBlob(rec.dataUri) : null)
    if (!blob) {
      toast.info("Re-upload this file to preview it after refreshing the page.")
      return
    }
    const url = URL.createObjectURL(blob)
    window.open(url, "_blank", "noopener,noreferrer")
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const handleDownloadUpload = (rec: UploadedResumeRecord) => {
    if (rec.source === "server") {
      const a = document.createElement("a")
      a.href = "/api/student/resume-download"
      a.download = rec.fileName
      a.click()
      return
    }
    const mem = inMemoryFiles[rec.id]
    const blob = mem ?? (rec.dataUri ? dataUriToBlob(rec.dataUri) : null)
    if (!blob) {
      toast.info("Re-upload this file to download it after refreshing the page.")
      return
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = rec.fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5_000)
  }

  const handleDeleteUpload = async (rec: UploadedResumeRecord) => {
    if (rec.source === "server") {
      try {
        const res = await fetch("/api/student/resume-upload", { method: "DELETE" })
        if (!res.ok) throw new Error("failed")
        setUploadedFiles([])
        setStudent((p: any) => ({ ...p, resumeFile: null }))
        toast.success("Resume deleted.")
      } catch {
        toast.error("Could not delete resume.")
      }
      return
    }
    const remaining = uploadedFiles.filter((f) => f.id !== rec.id)
    if (remaining.length > 0 && !remaining.some((f) => f.isPrimary)) {
      remaining[0] = { ...remaining[0], isPrimary: true }
    }
    persistLocalUploads(remaining)
    toast.success("Resume removed.")
  }

  const handleSetPrimaryUpload = (id: string) => {
    const next = uploadedFiles.map((f) => ({ ...f, isPrimary: f.id === id }))
    persistLocalUploads(next)
    toast.success("Primary resume updated.")
  }

  const handleSaveLink = async () => {
    setSavingLink(true)
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeUrl: link.trim() }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.success) {
        setStudent((p: any) => ({ ...p, resumeUrl: link.trim() }))
        toast.success("Resume link saved.")
      } else {
        toast.error(data?.error || "Failed to save link.")
      }
    } catch {
      toast.error("Network error while saving link.")
    } finally {
      setSavingLink(false)
    }
  }

  const handleRunAI = async () => {
    setAiLoading(true)
    setAiError("")
    setActiveTool("analysis")
    try {
      let res: Response
      if (primaryUpload && primaryUpload.source === "local") {
        const mem = inMemoryFiles[primaryUpload.id]
        const blob = mem ?? (primaryUpload.dataUri ? dataUriToBlob(primaryUpload.dataUri) : null)
        if (!blob) {
          setAiError("Re-upload your file to run AI analysis after reloading.")
          setAiLoading(false)
          return
        }
        const fd = new FormData()
        fd.append("file", new File([blob], primaryUpload.fileName, { type: primaryUpload.mimeType }))
        res = await fetch("/api/student/enhancv", { method: "POST", body: fd })
      } else {
        res = await fetch("/api/student/enhancv", { method: "POST", credentials: "include" })
      }
      const data = await res.json().catch(() => null)
      if (res.ok && data?.success && data?.analysis) {
        setAnalysis(data.analysis)
        toast.success("Resume analysis complete!")
      } else {
        setAiError(data?.error || "Analysis failed. Please try again.")
      }
    } catch {
      setAiError("Network error while analysing resume.")
    } finally {
      setAiLoading(false)
    }
  }

  useEffect(() => {
    if (autoAnalyze && primaryUpload && !analysis && !aiLoading) {
      void handleRunAI()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAnalyze])

  const createVersion = (preset: string, customName?: string) => {
    const baseData = activeVersion ? structuredClone(activeVersion.data) : buildInitialResumeData(student)
    const ver: ResumeVersion = {
      id: uid("ver"),
      name: (customName || `${preset} Resume`).trim(),
      rolePreset: preset,
      isPrimary: versions.length === 0,
      updatedAt: new Date().toISOString(),
      data: baseData,
    }
    const next = [...versions, ver]
    persistVersions(next)
    setActiveVersionId(ver.id)
    setNewVersionName("")
    toast.success(`Created "${ver.name}"`)
  }

  const deleteVersion = (id: string) => {
    if (versions.length <= 1) {
      toast.error("Keep at least one resume version.")
      return
    }
    const next = versions.filter((v) => v.id !== id)
    if (!next.some((v) => v.isPrimary)) next[0] = { ...next[0], isPrimary: true }
    persistVersions(next)
    if (activeVersionId === id) setActiveVersionId(next[0].id)
    toast.success("Version deleted.")
  }

  const setPrimaryVersion = (id: string) => {
    const next = versions.map((v) => ({ ...v, isPrimary: v.id === id }))
    persistVersions(next)
    toast.success("Primary version updated.")
  }

  const openVersionPrint = (ver: ResumeVersion, print: boolean) => {
    const html = buildPrintableResumeHTML(ver.data, ver.name)
    const w = window.open("", "_blank")
    if (w) {
      w.document.write(html)
      w.document.close()
      w.focus()
      if (print) setTimeout(() => w.print(), 450)
    }
  }

  const tools: Array<{
    id: ActiveTool
    title: string
    desc: string
    accent: string
    icon: React.ComponentType<{ className?: string }>
  }> = [
    {
      id: "builder",
      title: "Resume Builder",
      desc: "Create & edit sections",
      accent: "border-t-[4px] border-t-violet-500",
      icon: PenLine,
    },
    {
      id: "analysis",
      title: "Resume Analysis",
      desc: "Find improvements",
      accent: "border-t-[4px] border-t-emerald-500",
      icon: Sparkles,
    },
    {
      id: "matching",
      title: "Job Matching",
      desc: "Compare with job roles",
      accent: "border-t-[4px] border-t-orange-500",
      icon: Target,
    },
    {
      id: "versions",
      title: "Resume Versions",
      desc: `${versions.length} role version${versions.length === 1 ? "" : "s"}`,
      accent: "border-t-[4px] border-t-teal-600",
      icon: Layers,
    },
  ]

  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full space-y-6 pb-12">
      {/* ══ HEADER ══════════════════════════════════════════════════ */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Resume</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Manage, create and improve your professional resume.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowLinkBox((prev) => !prev)}
            className="gap-1.5 rounded-xl"
          >
            <Link2 className="h-3.5 w-3.5" /> Resume URL
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[#ffffff] border-0"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {primaryUpload ? "Replace Resume" : "Upload Resume"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.doc,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleUploadFile(f, Boolean(primaryUpload))
              e.target.value = ""
            }}
          />
        </div>
      </header>

      {/* Optional Resume URL input */}
      {showLinkBox && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl border border-border bg-card p-4">
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://drive.google.com/..."
            aria-label="External resume URL"
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <Button
            type="button"
            size="sm"
            disabled={savingLink || !link.trim()}
            onClick={() => void handleSaveLink()}
            className="rounded-xl bg-zinc-900 text-[#ffffff] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
          >
            {savingLink ? "Saving..." : "Save Link"}
          </Button>
          {student?.resumeUrl && (
            <a
              href={student.resumeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline px-2"
            >
              Open <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* ══ 1. RESUME OVERVIEW CARD ════════════════════════════════ */}
      <section
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const f = e.dataTransfer.files?.[0]
          if (f) void handleUploadFile(f, false)
        }}
        className={`rounded-2xl border bg-card p-5 shadow-xs transition-all ${
          dragging ? "border-emerald-500 bg-emerald-500/[0.04]" : "border-border"
        }`}
      >
        {primaryUpload ? (
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10">
                <FileText className="h-6 w-6 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold text-foreground truncate">{primaryUpload.fileName}</p>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Uploaded
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Updated {formatShortDate(primaryUpload.uploadedAt) ?? "recently"} ·{" "}
                  {formatExtLabel(primaryUpload.fileName, primaryUpload.mimeType)}
                  {primaryUpload.sizeBytes > 0 ? ` · ${fmtBytes(primaryUpload.sizeBytes)}` : ""}
                  {" · Primary resume"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button type="button" size="sm" variant="outline" onClick={() => handlePreviewUpload(primaryUpload)} className="gap-1.5 rounded-xl">
                <Eye className="h-3.5 w-3.5" /> Preview
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => handleDownloadUpload(primaryUpload)} className="gap-1.5 rounded-xl">
                <Download className="h-3.5 w-3.5" /> Download
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} className="gap-1.5 rounded-xl">
                <Upload className="h-3.5 w-3.5" /> Replace
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Delete resume"
                onClick={() => void handleDeleteUpload(primaryUpload)}
                className="rounded-xl text-muted-foreground hover:text-rose-600 hover:border-rose-500/40 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-center">
            <Upload className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-foreground">Drop your resume here or click Upload Resume</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Supports PDF, DOCX, DOC, or TXT (max 5 MB). Or start directly with the Resume Builder below.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ══ 2. RESUME TOOLS STRIP ══════════════════════════════════ */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">Resume Tools</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {tools.map((tool) => {
            const Icon = tool.icon
            const active = activeTool === tool.id
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className={`rounded-2xl border ${tool.accent} p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  active
                    ? "border-foreground/40 bg-muted/40 shadow-sm"
                    : "border-border bg-card hover:bg-muted/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon className="h-4 w-4 text-foreground shrink-0" aria-hidden="true" />
                  {active && (
                    <span className="rounded-full bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 px-2 py-0.5 text-xs font-medium">
                      Open
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-foreground mt-2.5">{tool.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{tool.desc}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* ══ 3. ACTIVE TOOL WORKSPACE ═══════════════════════════════ */}
      {activeTool === "builder" && activeVersion && (
        <ResumeBuilder data={activeVersion.data} versionName={activeVersion.name} onChange={handleBuilderChange} />
      )}

      {activeTool === "analysis" && activeVersion && (
        <ResumeAnalysisPanel
          builderData={activeVersion.data}
          hasUploadedResume={Boolean(primaryUpload)}
          analysis={analysis}
          aiLoading={aiLoading}
          aiError={aiError}
          onRunAI={() => void handleRunAI()}
        />
      )}

      {activeTool === "matching" && activeVersion && (
        <ResumeJobMatcher builderData={activeVersion.data} versionName={activeVersion.name} />
      )}

      {activeTool === "versions" && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-bold text-foreground">Resume Versions</h2>
            <p className="text-xs text-muted-foreground">
              Maintain tailored versions for different roles. Each version is independently editable and downloadable.
            </p>
          </div>

          {/* Create version */}
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <p className="text-sm font-bold text-foreground">Create a Role-Specific Version</p>
            <div className="flex flex-wrap gap-2">
              {ROLE_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => createVersion(preset)}
                  className="gap-1.5 rounded-full text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> {preset}
                </Button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-border/70">
              <input
                value={newVersionName}
                onChange={(e) => setNewVersionName(e.target.value)}
                placeholder="Custom version name (optional)"
                aria-label="Custom resume version name"
                className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <select
                value={newVersionPreset}
                onChange={(e) => setNewVersionPreset(e.target.value)}
                aria-label="Role preset"
                className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {ROLE_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                onClick={() => createVersion(newVersionPreset, newVersionName || undefined)}
                className="gap-1.5 rounded-xl bg-zinc-900 text-[#ffffff] hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950"
              >
                <Plus className="h-3.5 w-3.5" /> Create Version
              </Button>
            </div>
          </div>

          {/* Saved builder versions */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {versions.map((ver) => (
              <div
                key={ver.id}
                className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-foreground truncate">{ver.name}</p>
                    {ver.isPrimary && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <Star className="h-3 w-3" /> Primary
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {ver.rolePreset} · Updated {formatShortDate(ver.updatedAt) ?? "today"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/70">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveVersionId(ver.id)
                      setActiveTool("builder")
                    }}
                    className="gap-1 rounded-xl text-xs"
                  >
                    <PenLine className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => openVersionPrint(ver, true)} className="gap-1 rounded-xl text-xs">
                    <Download className="h-3.5 w-3.5" /> PDF
                  </Button>
                  {!ver.isPrimary && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setPrimaryVersion(ver.id)} className="rounded-xl text-xs">
                      Set Primary
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={`Delete ${ver.name}`}
                    onClick={() => deleteVersion(ver.id)}
                    className="rounded-xl ml-auto text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Multiple uploaded files list (when > 1 exists in guest mode) */}
          {uploadedFiles.length > 1 && (
            <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <p className="text-sm font-bold text-foreground">Uploaded Resume Files ({uploadedFiles.length})</p>
              <div className="divide-y divide-border/70">
                {uploadedFiles.map((f) => (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{f.fileName}</p>
                      <p className="text-muted-foreground">
                        {formatExtLabel(f.fileName, f.mimeType)} · {fmtBytes(f.sizeBytes)} · {formatShortDate(f.uploadedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!f.isPrimary && (
                        <Button type="button" size="sm" variant="outline" onClick={() => handleSetPrimaryUpload(f.id)} className="rounded-xl text-xs">
                          Set Primary
                        </Button>
                      )}
                      <Button type="button" size="sm" variant="outline" onClick={() => handlePreviewUpload(f)} className="rounded-xl text-xs">
                        Preview
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => void handleDeleteUpload(f)} className="rounded-xl text-xs text-rose-600">
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
