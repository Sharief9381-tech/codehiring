/**
 * Phase 23 — Abuse, Scam, Spam & Harassment Reporting API.
 * GET  /api/safety/reports — returns ONLY the caller's own submitted reports (reporter identity protected)
 * POST /api/safety/reports — submits a new report with unique RPT-* reference number
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { assertNoMongoOperators, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed, getIP } from "@/backend/lib/rate-limit"
import { getSpamLimitRule, verifyTurnstileToken } from "@/backend/lib/anti-spam"
import {
  REPORT_CATEGORIES,
  TRUST_SAFETY_COLLECTIONS,
  generateReferenceId,
} from "@/backend/lib/trust-safety-collections"
import { recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import { safeLogError } from "@/backend/lib/token-security"

const ReportSchema = z.object({
  category: z.enum(REPORT_CATEGORIES),
  description: z.string().trim().min(10, "Please provide at least 10 characters describing the issue.").max(2000),
  targetEntityType: z.enum(["user", "recruiter", "student", "college", "company", "job", "drive", "message", "conversation"]).default("user"),
  targetEntityId: z.string().trim().min(1).max(160),
  targetLabel: z.string().trim().max(160).optional(),
  evidenceUrls: z.array(z.string().url().max(500)).max(5).optional(),
  turnstileToken: z.string().max(4096).optional(),
})

export async function GET() {
  const { userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ reports: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const reports = await db
      .collection(TRUST_SAFETY_COLLECTIONS.abuseReports)
      .find(
        { reporterId: userId },
        {
          projection: {
            _id: 0,
            reportRef: 1,
            category: 1,
            targetEntityType: 1,
            targetEntityId: 1,
            targetLabel: 1,
            status: 1,
            priority: 1,
            resolutionSummary: 1,
            createdAt: 1,
            updatedAt: 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray()
    return NextResponse.json({ reports }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-reports-get", err)
    return NextResponse.json({ error: "Failed to load your reports." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  const rule = getSpamLimitRule("report_submit")
  const rl = await rateLimitDistributed(`report:${userId}`, "safety-report", rule.limit, rule.windowMs, { failClosed: true })
  if (!rl.allowed) {
    return NextResponse.json(
      { error: rl.unavailable ? "Service temporarily unavailable." : "Report submission limit reached for today." },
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
    const parsed = ReportSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid report data." }, { status: 400 })
    }

    const botCheck = await verifyTurnstileToken({
      token: parsed.data.turnstileToken,
      remoteIp: getIP(request),
    })
    if (!botCheck.verified) {
      return NextResponse.json({ error: botCheck.reason ?? "Verification failed." }, { status: 400 })
    }

    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()
    const reportRef = generateReferenceId("RPT")
    const priority =
      parsed.data.category === "payment_demand" || parsed.data.category === "impersonation"
        ? "high"
        : parsed.data.category === "fake_job" || parsed.data.category === "fake_company" || parsed.data.category === "harassment"
          ? "medium"
          : "normal"

    await db.collection(TRUST_SAFETY_COLLECTIONS.abuseReports).insertOne({
      reportRef,
      reporterId: userId,
      reporterRole: String(user.role ?? "user"),
      category: parsed.data.category,
      description: parsed.data.description,
      targetEntityType: parsed.data.targetEntityType,
      targetEntityId: parsed.data.targetEntityId,
      targetLabel: parsed.data.targetLabel ?? null,
      evidenceUrls: parsed.data.evidenceUrls ?? [],
      status: "submitted",
      priority,
      assignedModeratorId: null,
      moderatorNotes: [],
      decisionHistory: [{ status: "submitted", at: now, actorId: userId, note: "Report submitted." }],
      createdAt: now,
      updatedAt: now,
    })

    // Raise monitoring event on high-priority scam/impersonation reports
    await recordSecurityEvent({
      userId,
      actorRole: String(user.role ?? "user"),
      eventType: `report_${parsed.data.category}`,
      severity: priority === "high" ? "high" : "low",
      summary: `Abuse report ${reportRef} submitted (${parsed.data.category}).`,
      createAlert: priority === "high",
    })

    return NextResponse.json(
      {
        success: true,
        reportRef,
        status: "submitted",
        message: "Your report has been submitted confidentially for moderator review.",
      },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS },
    )
  } catch (err) {
    safeLogError("safety-reports-post", err)
    return NextResponse.json({ error: "Failed to submit report." }, { status: 500 })
  }
}
