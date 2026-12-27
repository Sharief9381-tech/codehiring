/**
 * Shared canonical ATS helpers for the CodeHiring Recruiter Portal.
 */

export const ATS_STAGES = [
  "Applied",
  "Under Review",
  "Shortlisted",
  "Assessment",
  "Technical Interview",
  "HR Interview",
  "Offer Issued",
  "Offer Accepted",
  "Hired",
  "Rejected",
  "Withdrawn",
] as const

export type AtsStage = (typeof ATS_STAGES)[number]

export const ATS_STAGE_BAR_COLORS: Record<string, string> = {
  Applied: "#64748B",
  "Under Review": "#6D28D9",
  Screening: "#6D28D9",
  Shortlisted: "#7C3AED",
  Assessment: "#2563EB",
  "Technical Interview": "#0284C7",
  "HR Interview": "#D97706",
  "Offer Issued": "#CA8A04",
  "Offer Sent": "#CA8A04",
  "Offer Accepted": "#059669",
  Accepted: "#059669",
  Hired: "#047857",
  Rejected: "#DC2626",
  Withdrawn: "#94A3B8",
}

export const ATS_TOOLTIP_STYLE = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: "10px",
  fontSize: "12px",
  color: "var(--foreground)",
  boxShadow: "0 8px 20px -4px rgba(15, 23, 42, 0.16)",
}

export function normalizeAtsStage(raw: unknown): AtsStage {
  const s = String(raw ?? "").trim().toLowerCase()
  if (s === "applied" || s === "new") return "Applied"
  if (s === "screening" || s === "under review" || s === "reviewing") return "Under Review"
  if (s === "shortlisted") return "Shortlisted"
  if (s === "assessment" || s === "assessments") return "Assessment"
  if (s === "technical interview" || s === "tech interview") return "Technical Interview"
  if (s === "hr interview") return "HR Interview"
  if (s === "offer sent" || s === "offer issued" || s === "offered") return "Offer Issued"
  if (s === "offer accepted" || s === "accepted") return "Offer Accepted"
  if (s === "hired") return "Hired"
  if (s === "rejected") return "Rejected"
  if (s === "withdrawn") return "Withdrawn"
  return "Applied"
}

export function formatRecruiterDate(value: string | Date | null | undefined): string {
  if (!value) return "Not set"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "Not set"
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function formatRateOrNA(numerator: number, denominator: number): string {
  if (!Number.isFinite(denominator) || denominator <= 0) return "N/A"
  return `${Math.round((numerator / denominator) * 100)}%`
}

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? "")
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`
  return `"${str.replace(/"/g, '""')}"`
}

export function downloadRecruiterCsv(
  filename: string,
  headers: string[],
  rows: unknown[][],
): void {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ]
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
