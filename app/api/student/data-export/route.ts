/**
 * GET /api/student/data-export
 * Allows an authenticated student to export their own personal data (DSAR / privacy portability).
 * Strictly strips password hashes, tokens, OTPs, session sequences, and unrelated users' records.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { serializeStudentForRole } from "@/backend/lib/data-privacy"
import { PRIVATE_NO_STORE_HEADERS, DATA_RETENTION_POLICY } from "@/backend/lib/db-security"
import { logAccessEvent } from "@/backend/lib/access-audit"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
import { UserModel } from "@/backend/lib/models/user"
import { safeLogError } from "@/backend/lib/token-security"

export async function GET() {
  const flagRes = requireFeatureEnabled("bulk_exports")
  if (flagRes) return flagRes
  try {
    const { user, userId, response } = await requireRole(["student"])
    if (response) return response

    if (!ObjectId.isValid(userId)) {
      return NextResponse.json({ error: "Invalid account session" }, { status: 400 })
    }

    const rl = await rateLimitDistributed(`data-export:${userId}`, "student-data-export", 3, 60 * 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Export limit reached. You can request up to 3 exports per hour." },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
        },
      )
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable" }, { status: 503 })
    }

    const db = await getDatabase()
    const [student, memberships, outcomes, notifications, jobApps, driveApps] = await Promise.all([
      UserModel.findById(userId),
      db
        .collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships)
        .find({ studentId: userId }, { projection: { _id: 0, auditHistory: 1, collegeId: 1, department: 1, degree: 1, graduationYear: 1, enrollmentNumber: 1, status: 1, createdAt: 1 } })
        .toArray(),
      db
        .collection(ECOSYSTEM_COLLECTIONS.placementOutcomes)
        .find({ studentId: userId }, { projection: { _id: 0, collegeId: 1, companyId: 1, roleTitle: 1, packageLpa: 1, status: 1, createdAt: 1 } })
        .toArray(),
      db
        .collection("notifications")
        .find({ userId }, { projection: { _id: 0, type: 1, title: 1, message: 1, read: 1, createdAt: 1 } })
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray(),
      db
        .collection("jobs")
        .find(
          { "applicants.studentId": userId },
          { projection: { _id: 1, title: 1, companyName: 1, type: 1, location: 1, applicants: { $elemMatch: { studentId: userId } } } },
        )
        .toArray(),
      db
        .collection("drives")
        .find(
          { "applicants.studentId": userId },
          { projection: { _id: 1, title: 1, companyName: 1, type: 1, location: 1, applicants: { $elemMatch: { studentId: userId } } } },
        )
        .toArray(),
    ])

    if (!student) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 })
    }

    const safeProfile = serializeStudentForRole(student as any, "self")

    void logAccessEvent({
      actorId: userId,
      actorRole: String(user.role ?? "student"),
      organizationId: (student as any).collegeId ?? null,
      action: "student_data_exported",
      entityType: "student",
      entityId: userId,
      outcome: "allowed",
    })

    const payload = {
      exportedAt: new Date().toISOString(),
      retentionPolicy: DATA_RETENTION_POLICY,
      profile: safeProfile,
      resumeMetadata: (student as any).resumeFile
        ? {
            fileName: (student as any).resumeFile.fileName ?? null,
            mimeType: (student as any).resumeFile.mimeType ?? null,
            uploadedAt: (student as any).resumeFile.uploadedAt ?? null,
          }
        : null,
      collegeMemberships: memberships,
      placementOutcomes: outcomes,
      jobApplications: jobApps.map((j: any) => ({
        jobId: j._id?.toString(),
        title: j.title,
        companyName: j.companyName,
        application: j.applicants?.[0] ?? null,
      })),
      driveApplications: driveApps.map((d: any) => ({
        driveId: d._id?.toString(),
        title: d.title,
        companyName: d.companyName,
        application: d.applicants?.[0] ?? null,
      })),
      notifications,
    }

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        ...PRIVATE_NO_STORE_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="codehiring-my-data.json"',
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (err) {
    safeLogError("student-data-export", err)
    return NextResponse.json({ error: "Failed to export personal data." }, { status: 500 })
  }
}
