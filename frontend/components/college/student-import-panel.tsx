"use client"

import { useCallback, useEffect, useState } from "react"
import { Upload, Download, CheckCircle2, AlertTriangle, FileSpreadsheet, History } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/frontend/components/ui/dialog"

interface ImportSummary {
  totalRows: number
  validCount: number
  invalidCount: number
  duplicateEmails: string[]
  duplicateEnrollments: string[]
  unmappedDepartments: string[]
}

interface PreviewRow {
  rowNumber: number
  name: string
  email: string
  enrollmentNumber: string
  department: string
  degree: string
  graduationYear: number
  cgpa: number | null
  activeBacklogs: number | null
}

interface InvalidRow {
  rowNumber: number
  errors: string[]
}

interface ImportBatch {
  batchId: string
  totalRows: number
  importedCount: number
  invalidCount: number
  createdAt: string
}

export function StudentImportPanel() {
  const [csvText, setCsvText] = useState("")
  const [fileName, setFileName] = useState("")
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([])
  const [invalidRows, setInvalidRows] = useState<InvalidRow[]>([])
  const [history, setHistory] = useState<ImportBatch[]>([])
  const [busy, setBusy] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const loadHistory = useCallback(async () => {
    const res = await fetch("/api/college/students/import")
    if (res.ok) {
      const data = await res.json()
      setHistory(Array.isArray(data.history) ? data.history : [])
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch("/api/college/students/import")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setHistory(Array.isArray(data.history) ? data.history : [])
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const handleFile = async (file: File | null) => {
    if (!file) return
    setError("")
    setMessage("")
    setSummary(null)
    setPreviewRows([])
    setInvalidRows([])

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Please upload a .csv file generated from the blank template.")
      return
    }
    if (file.size > 1_000_000) {
      setError("File exceeds the 1 MB upload limit.")
      return
    }
    const text = await file.text()
    setFileName(file.name)
    setCsvText(text)
  }

  const runPreview = async () => {
    if (!csvText.trim()) {
      setError("Upload a CSV file first.")
      return
    }
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const res = await fetch("/api/college/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, commit: false }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Validation failed.")
        return
      }
      setSummary(data.summary ?? null)
      setPreviewRows(Array.isArray(data.previewRows) ? data.previewRows : [])
      setInvalidRows(Array.isArray(data.invalidRows) ? data.invalidRows : [])
    } finally {
      setBusy(false)
    }
  }

  const commitImport = async () => {
    if (!summary || summary.invalidCount > 0 || summary.validCount === 0) return
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const res = await fetch("/api/college/students/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, commit: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || "Import commit failed.")
        return
      }
      setConfirmOpen(false)
      setMessage(`Batch ${data.batchId}: ${data.importedCount} pending-claim invitations created.`)
      setCsvText("")
      setFileName("")
      setSummary(null)
      setPreviewRows([])
      setInvalidRows([])
      void loadHistory()
    } finally {
      setBusy(false)
    }
  }

  const downloadErrorReport = () => {
    if (invalidRows.length === 0) return
    const lines = ["rowNumber,errors", ...invalidRows.map((r) => `${r.rowNumber},"${r.errors.join("; ").replace(/"/g, '""')}"`)]
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "student-import-errors.csv"
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-foreground inline-flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              Bulk Student Onboarding (CSV)
            </h2>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Upload a CSV roster to preview validation and create passwordless <strong>pending-claim</strong> student invitations. Students must verify their own email before gaining access.
            </p>
          </div>
          <a
            href="/api/college/students/import?template=1"
            download="codehiring-student-import-template.csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download Blank Template
          </a>
        </div>

        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-secondary/20 px-6 py-8 text-center cursor-pointer hover:border-violet-500/40 transition-colors">
          <Upload className="h-6 w-6 text-muted-foreground mb-2" aria-hidden="true" />
          <span className="text-sm font-medium text-foreground">
            {fileName || "Select a CSV file to validate (max 1 MB, up to 2,000 rows)"}
          </span>
          <span className="text-xs text-muted-foreground mt-1">
            Required columns: name, email, enrollmentNumber, department, graduationYear
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
          />
        </label>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </div>
        )}
        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {message}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={busy || !csvText} onClick={() => void runPreview()}>
            {busy ? "Validating..." : "Validate & Preview"}
          </Button>
          {summary && summary.invalidCount === 0 && summary.validCount > 0 && (
            <Button type="button" disabled={busy} onClick={() => setConfirmOpen(true)}>
              Confirm Import ({summary.validCount})
            </Button>
          )}
          {invalidRows.length > 0 && (
            <Button type="button" variant="outline" onClick={downloadErrorReport} className="gap-1.5 text-rose-600 dark:text-rose-400">
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download Error Report
            </Button>
          )}
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">Total Rows</p>
              <p className="text-xl font-bold text-foreground">{summary.totalRows}</p>
            </div>
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <p className="text-xs text-muted-foreground">Valid</p>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{summary.validCount}</p>
            </div>
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-3">
              <p className="text-xs text-muted-foreground">Invalid</p>
              <p className="text-xl font-bold text-rose-600 dark:text-rose-400">{summary.invalidCount}</p>
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
              <p className="text-xs text-muted-foreground">Duplicates</p>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">
                {summary.duplicateEmails.length + summary.duplicateEnrollments.length}
              </p>
            </div>
          </div>
        )}

        {invalidRows.length > 0 && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Row Validation Errors</p>
            <ul className="space-y-1 text-xs text-muted-foreground max-h-48 overflow-y-auto">
              {invalidRows.map((r) => (
                <li key={r.rowNumber}>
                  <strong className="text-foreground">Row {r.rowNumber}:</strong> {r.errors.join(" · ")}
                </li>
              ))}
            </ul>
          </div>
        )}

        {previewRows.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                <tr>
                  <th className="p-2.5">Name</th>
                  <th className="p-2.5">Email</th>
                  <th className="p-2.5">Enrollment</th>
                  <th className="p-2.5">Dept</th>
                  <th className="p-2.5">Grad Year</th>
                  <th className="p-2.5">CGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {previewRows.slice(0, 15).map((r) => (
                  <tr key={`${r.rowNumber}-${r.email}`}>
                    <td className="p-2.5 font-medium text-foreground">{r.name}</td>
                    <td className="p-2.5">{r.email}</td>
                    <td className="p-2.5 font-mono">{r.enrollmentNumber}</td>
                    <td className="p-2.5">{r.department}</td>
                    <td className="p-2.5">{r.graduationYear}</td>
                    <td className="p-2.5">{r.cgpa ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-6 space-y-3">
        <h3 className="text-base font-semibold text-foreground inline-flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Import History
        </h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No import batches recorded yet.</p>
        ) : (
          <div className="divide-y divide-border text-xs">
            {history.map((b) => (
              <div key={b.batchId} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-semibold text-foreground">{b.batchId}</span>
                <span className="text-muted-foreground">
                  {b.importedCount} / {b.totalRows} invitations · {new Date(b.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Bulk Student Import</DialogTitle>
            <DialogDescription>
              Create {summary?.validCount ?? 0} passwordless pending-claim student invitation(s)? Students must verify their own email address before gaining access.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={busy} onClick={() => void commitImport()}>
              {busy ? "Importing..." : "Create Invitations"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
