/**
 * Phase 42 — Read-Only Dataset Inspection & Import Preview Tool.
 *
 * NEVER connects to production MongoDB automatically.
 * NEVER inserts records, invents missing fields, auto-verifies organizations,
 * or creates usable login passwords.
 *
 * Usage:
 *   node backend/scripts/validate-dataset-import.mjs --file <path.csv|path.json> --entity students|colleges|companies
 */
import fs from "node:fs"
import path from "node:path"

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file") out.file = argv[++i]
    if (argv[i] === "--entity") out.entity = argv[++i]
  }
  return out
}

const REQUIRED_FIELDS = {
  students: ["name", "email", "enrollmentNumber", "department", "graduationYear"],
  colleges: ["officialName", "emailDomain", "website"],
  companies: ["legalName", "corporateEmailDomain", "website"],
}

function parseSimpleCsv(text) {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter((l) => l.trim())
  if (lines.length === 0) return []
  const headers = lines[0].split(",").map((h) => h.replace(/^\uFEFF/, "").trim())
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.trim())
    const obj = {}
    headers.forEach((h, i) => { obj[h] = vals[i] ?? "" })
    return obj
  })
}

const { file, entity } = parseArgs(process.argv.slice(2))
if (!file || !entity || !REQUIRED_FIELDS[entity]) {
  console.error("Usage: node backend/scripts/validate-dataset-import.mjs --file <path.csv|path.json> --entity students|colleges|companies")
  process.exit(1)
}
const fullPath = path.resolve(file)
if (!fs.existsSync(fullPath)) {
  console.error(`File not found: ${fullPath}`)
  process.exit(1)
}

const rawText = fs.readFileSync(fullPath, "utf8")
const records = fullPath.toLowerCase().endsWith(".json")
  ? JSON.parse(rawText)
  : parseSimpleCsv(rawText)

if (!Array.isArray(records)) {
  console.error("Dataset root must be an array of records.")
  process.exit(1)
}

const reqFields = REQUIRED_FIELDS[entity]
const seenKeys = new Set()
const duplicates = []
const invalid = []
let validCount = 0

records.forEach((rec, idx) => {
  const rowNum = idx + 1
  const missing = reqFields.filter((f) => !rec || String(rec[f] ?? "").trim() === "")
  const dedupeKey =
    entity === "students"
      ? String(rec?.email ?? "").trim().toLowerCase()
      : entity === "colleges"
        ? String(rec?.emailDomain ?? "").trim().toLowerCase()
        : String(rec?.corporateEmailDomain ?? "").trim().toLowerCase()

  const errs = []
  if (missing.length > 0) errs.push(`Missing required fields: ${missing.join(", ")}`)
  if (dedupeKey && seenKeys.has(dedupeKey)) {
    errs.push(`Duplicate key: ${dedupeKey}`)
    duplicates.push({ row: rowNum, key: dedupeKey })
  } else if (dedupeKey) {
    seenKeys.add(dedupeKey)
  }

  if (errs.length > 0) invalid.push({ row: rowNum, errors: errs })
  else validCount++
})

console.log(JSON.stringify({
  mode: "dry-run-validation-only",
  entity,
  totalRecords: records.length,
  validRecords: validCount,
  invalidRecords: invalid.length,
  duplicateCount: duplicates.length,
  verificationDefault: entity === "students" ? "pending_membership_claim" : "pending_verification",
  sampleInvalid: invalid.slice(0, 20),
}, null, 2))
