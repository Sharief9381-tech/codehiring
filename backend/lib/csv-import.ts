/**
 * Phase 29.3 & Phase 42 — Bulk Student CSV Import Parser, Validator & Template Generator.
 * Pure Node module (zero Next.js / MongoDB imports) — directly unit-testable.
 *
 * SECURITY PRINCIPLES:
 *   - Never generates login passwords for imported students.
 *   - Never marks imported organizations as verified.
 *   - Validates required fields, email syntax, graduation years, and duplicate emails/roll numbers.
 *   - Always produces an auditable preview + invalid-row report before any commit.
 */

export const STUDENT_IMPORT_HEADERS = [
  "name",
  "email",
  "enrollmentNumber",
  "department",
  "degree",
  "graduationYear",
  "cgpa",
  "activeBacklogs",
] as const

export type StudentImportHeader = (typeof STUDENT_IMPORT_HEADERS)[number]

export function generateBlankStudentImportTemplate(): string {
  return STUDENT_IMPORT_HEADERS.join(",") + "\n"
}

export interface ParsedCsvRow {
  rowNumber: number
  raw: Record<string, string>
}

export function parseCsvText(csvText: string): { headers: string[]; rows: ParsedCsvRow[] } {
  const normalized = String(csvText ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n")
  const lines = normalized.split("\n").filter((l) => l.trim().length > 0)
  if (lines.length === 0) return { headers: [], rows: [] }

  const splitLine = (line: string): string[] => {
    const out: string[] = []
    let cur = ""
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim())
        cur = ""
      } else {
        cur += ch
      }
    }
    out.push(cur.trim())
    return out
  }

  const headers = splitLine(lines[0]).map((h) => h.replace(/^\uFEFF/, "").trim())
  const rows: ParsedCsvRow[] = []
  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i])
    const raw: Record<string, string> = {}
    headers.forEach((h, idx) => {
      raw[h] = cells[idx] ?? ""
    })
    rows.push({ rowNumber: i + 1, raw })
  }
  return { headers, rows }
}

export interface ValidatedStudentImportRow {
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

export interface InvalidImportRow {
  rowNumber: number
  errors: string[]
  raw: Record<string, string>
}

export interface StudentImportValidationReport {
  totalRows: number
  validRows: ValidatedStudentImportRow[]
  invalidRows: InvalidImportRow[]
  duplicateEmails: string[]
  duplicateEnrollments: string[]
  unmappedDepartments: string[]
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateStudentImportRows(
  rows: ReadonlyArray<ParsedCsvRow>,
  options: {
    columnMap?: Partial<Record<StudentImportHeader, string>>
    departmentMap?: Record<string, string>
    existingEmails?: Set<string>
    existingEnrollments?: Set<string>
  } = {},
): StudentImportValidationReport {
  const map = options.columnMap ?? {}
  const deptMap = options.departmentMap ?? {}
  const seenEmails = new Set<string>(Array.from(options.existingEmails ?? [], (e) => e.toLowerCase()))
  const seenEnroll = new Set<string>(Array.from(options.existingEnrollments ?? [], (e) => e.toUpperCase()))

  const validRows: ValidatedStudentImportRow[] = []
  const invalidRows: InvalidImportRow[] = []
  const duplicateEmails: string[] = []
  const duplicateEnrollments: string[] = []
  const unmappedDepartmentsSet = new Set<string>()

  const getField = (raw: Record<string, string>, key: StudentImportHeader): string => {
    const col = map[key] ?? key
    return String(raw[col] ?? "").trim()
  }

  for (const row of rows) {
    const errs: string[] = []
    const name = getField(row.raw, "name")
    const email = getField(row.raw, "email").toLowerCase()
    const enrollmentNumber = getField(row.raw, "enrollmentNumber").toUpperCase()
    const rawDept = getField(row.raw, "department")
    const department = deptMap[rawDept] ?? deptMap[rawDept.toLowerCase()] ?? rawDept
    const degree = getField(row.raw, "degree") || "B.Tech"
    const gyStr = getField(row.raw, "graduationYear")
    const cgpaStr = getField(row.raw, "cgpa")
    const backlogsStr = getField(row.raw, "activeBacklogs")

    if (!name || name.length < 2) errs.push("Missing or invalid name.")
    if (!EMAIL_RE.test(email)) errs.push("Missing or invalid email address.")
    if (!enrollmentNumber) errs.push("Missing enrollment/roll number.")
    if (!rawDept) errs.push("Missing department.")
    else if (Object.keys(deptMap).length > 0 && !deptMap[rawDept] && !deptMap[rawDept.toLowerCase()]) {
      unmappedDepartmentsSet.add(rawDept)
    }

    const graduationYear = Number(gyStr)
    if (!Number.isInteger(graduationYear) || graduationYear < 2000 || graduationYear > 2040) {
      errs.push("Invalid graduationYear (expected 2000–2040).")
    }

    let cgpa: number | null = null
    if (cgpaStr) {
      const n = Number(cgpaStr)
      if (!Number.isFinite(n) || n < 0 || n > 10) {
        errs.push("Invalid cgpa (expected 0–10).")
      } else {
        cgpa = Number(n.toFixed(2))
      }
    }

    let activeBacklogs: number | null = null
    if (backlogsStr) {
      const n = Number(backlogsStr)
      if (!Number.isInteger(n) || n < 0 || n > 50) {
        errs.push("Invalid activeBacklogs (expected integer 0–50).")
      } else {
        activeBacklogs = n
      }
    }

    if (email && seenEmails.has(email)) {
      errs.push(`Duplicate email: ${email}`)
      duplicateEmails.push(email)
    }
    if (enrollmentNumber && seenEnroll.has(enrollmentNumber)) {
      errs.push(`Duplicate enrollment number: ${enrollmentNumber}`)
      duplicateEnrollments.push(enrollmentNumber)
    }

    if (errs.length > 0) {
      invalidRows.push({ rowNumber: row.rowNumber, errors: errs, raw: row.raw })
      continue
    }

    seenEmails.add(email)
    seenEnroll.add(enrollmentNumber)
    validRows.push({
      rowNumber: row.rowNumber,
      name,
      email,
      enrollmentNumber,
      department,
      degree,
      graduationYear,
      cgpa,
      activeBacklogs,
    })
  }

  return {
    totalRows: rows.length,
    validRows,
    invalidRows,
    duplicateEmails: [...new Set(duplicateEmails)],
    duplicateEnrollments: [...new Set(duplicateEnrollments)],
    unmappedDepartments: [...unmappedDepartmentsSet].sort(),
  }
}
