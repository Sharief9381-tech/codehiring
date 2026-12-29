/**
 * Phase 29.3 — College Bulk Student Onboarding API.
 * GET  /api/college/students/import — downloads blank CSV template or returns import history
 * POST /api/college/students/import — dry-run preview (default) or safe pending-claim import
 *
 * SECURITY:
 *   - Strictly requires verified college organization.
 *   - Never generates login passwords for imported students.
 *   - Creates pending institutional invitations (`student_import_invitations`) so students
 *     must verify their own email and claim membership.
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireRole, requireVerifiedOrganization } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS, assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import {
  generateBlankStudentImportTemplate,
  parseCsvText,
  validateStudentImportRows,
} from "@/backend/lib/csv-import"
import { writeAuditLog } from "@/backend/lib/models/ecosystem"
import { safeLogError } from "@/backend/lib/token-security"

const ImportRequestSchema = z.object({
  csvText: z.string().min(1, "CSV content is required.").max(1_000_000, "CSV exceeds 1 MB limit."),
  commit: z.boolean().default(false),
  columnMap: z.record(z.string().max(64)).optional(),
  departmentMap: z.record(z.string().max(80)).optional(),
})

export async function GET(request: Request) {
  const { user, response } = await requireRole(["college", "college_admin", "placement_officer"])
  if (response) return response
  const orgCheck = await requireVerifiedOrganization(user, "college")
  if (orgCheck) return orgCheck

  const { searchParams } = new URL(request.url)
  if (searchParams.get("template") === "1") {
    return new NextResponse(generateBlankStudentImportTemplate(), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="codehiring-student-import-template.csv"',
        "Cache-Control": "private, no-store",
      },
    })
  }

  if (!isDatabaseAvailable()) {
    return NextResponse.json({ history: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const collegeId = String((user as any).collegeId ?? "")
    const history = await db
      .collection("student_import_batches")
      .find({ collegeId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray()
    return NextResponse.json({ history }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("college-student-import-get", err)
    return NextResponse.json({ error: "Failed to load import history." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireRole(["college", "college_admin"])
  if (response) return response
  const orgCheck = await requireVerifiedOrganization(user, "college")
  if (orgCheck) return orgCheck

  const rl = await rateLimitDistributed(`csv-import:${userId}`, "college-import", 10, 60 * 60 * 1000, { failClosed: true })
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many import requests. Please wait before trying again." },
      {
        status: rl.unavailable ? 503 : 429,
        headers: rl.unavailable ? undefined : { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
      },
    )
  }

  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request payload." }, { status: 400 })
      throw e
    }
    const parsed = ImportRequestSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid CSV payload." }, { status: 400 })
    }

    const { headers, rows } = parseCsvText(parsed.data.csvText)
    if (headers.length === 0 || rows.length === 0) {
      return NextResponse.json({ error: "CSV contains no data rows." }, { status: 400 })
    }
    if (rows.length > 2000) {
      return NextResponse.json({ error: "Maximum 2,000 rows per import batch." }, { status: 400 })
    }

    const collegeId = String((user as any).collegeId ?? "")
    const existingEmails = new Set<string>()
    const existingEnrollments = new Set<string>()

    if (isDatabaseAvailable() && collegeId) {
      const db = await getDatabase()
      const existing = await db
        .collection("student_import_invitations")
        .find({ collegeId }, { projection: { email: 1, enrollmentNumber: 1 } })
        .limit(5000)
        .toArray()
      for (const r of existing) {
        if (r.email) existingEmails.add(String(r.email).toLowerCase())
        if (r.enrollmentNumber) existingEnrollments.add(String(r.enrollmentNumber).toUpperCase())
      }
    }

    const report = validateStudentImportRows(rows, {
      columnMap: parsed.data.columnMap,
      departmentMap: parsed.data.departmentMap,
      existingEmails,
      existingEnrollments,
    })

    // Default: read-only dry-run preview
    if (!parsed.data.commit) {
      return NextResponse.json({
        mode: "preview",
        headers,
        summary: {
          totalRows: report.totalRows,
          validCount: report.validRows.length,
          invalidCount: report.invalidRows.length,
          duplicateEmails: report.duplicateEmails,
          duplicateEnrollments: report.duplicateEnrollments,
          unmappedDepartments: report.unmappedDepartments,
        },
        previewRows: report.validRows.slice(0, 50),
        invalidRows: report.invalidRows.slice(0, 50),
      }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    if (report.invalidRows.length > 0) {
      return NextResponse.json({
        error: "Resolve all invalid or duplicate rows before committing this import batch.",
        invalidCount: report.invalidRows.length,
        invalidRows: report.invalidRows.slice(0, 50),
      }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    const batchId = `IMP-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`

    const docs = report.validRows.map((r) => ({
      batchId,
      collegeId,
      name: r.name,
      email: r.email,
      enrollmentNumber: r.enrollmentNumber,
      department: r.department,
      degree: r.degree,
      graduationYear: r.graduationYear,
      cgpa: r.cgpa,
      activeBacklogs: r.activeBacklogs,
      status: "pending_claim",
      invitedBy: userId,
      createdAt: now,
    }))

    if (docs.length > 0) {
      await db.collection("student_import_invitations").insertMany(docs, { ordered: false })
    }

    await db.collection("student_import_batches").insertOne({
      batchId,
      collegeId,
      uploadedBy: userId,
      totalRows: report.totalRows,
      importedCount: docs.length,
      invalidCount: 0,
      createdAt: now,
    })

    await writeAuditLog({
      actorId: userId,
      actorRole: String(user.role ?? "college"),
      action: "student_bulk_import_invitations_created",
      entityType: "college",
      entityId: collegeId,
      reason: `Batch ${batchId}: ${docs.length} pending-claim invitations created (no passwords generated).`,
    })

    return NextResponse.json({
      success: true,
      mode: "committed",
      batchId,
      importedCount: docs.length,
      status: "pending_claim",
    }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("college-student-import-post", err)
    return NextResponse.json({ error: "Failed to process student import." }, { status: 500 })
  }
}
