/**
 * Verified Organization Directories & Registration API.
 * - GET: returns ONLY verified colleges or companies by default (never exposes
 *   unverified entities as verified).
 * - POST: submits a college or company registration request starting strictly
 *   at "pending_verification" (never auto-approves .edu domains or personal emails).
 */
import { NextResponse } from "next/server"
import crypto from "crypto"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import {
  ECOSYSTEM_COLLECTIONS,
  extractEmailDomain,
  isPersonalEmail,
  normalizeOrgCode,
  writeAuditLog,
} from "@/backend/lib/models/ecosystem"

export async function GET(request: Request) {
  try {
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ organizations: [] })
    }
    const { searchParams } = new URL(request.url)
    const kind = searchParams.get("type") === "company" ? "company" : "college"
    const col = kind === "college" ? ECOSYSTEM_COLLECTIONS.colleges : ECOSYSTEM_COLLECTIONS.companies

    const db = await getDatabase()
    const docs = await db
      .collection(col)
      .find(
        { verificationStatus: "verified" },
        {
          projection:
            kind === "college"
              ? { collegeId: 1, officialName: 1, website: 1, address: 1, verificationStatus: 1, verifiedAt: 1 }
              : { companyId: 1, legalName: 1, website: 1, address: 1, verificationStatus: 1, verifiedAt: 1 },
        },
      )
      .sort(kind === "college" ? { officialName: 1 } : { legalName: 1 })
      .limit(500)
      .toArray()

    return NextResponse.json({
      organizations: docs.map((d: any) => ({ ...d, _id: d._id?.toString() })),
    })
  } catch (error) {
    console.error("GET /api/ecosystem/organizations error:", error)
    return NextResponse.json({ error: "Failed to load directory" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, userId, response } = await requireAuth()
    if (response) return response
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 })
    }

    const body = await request.json().catch(() => ({}))
    const kind = body?.type === "company" ? "company" : "college"
    const name = String(body?.name ?? "").trim()
    const website = String(body?.website ?? "").trim()
    const representativeEmail = String(body?.representativeEmail ?? (user as any).email ?? "").trim().toLowerCase()
    const emailDomain = String(body?.emailDomain ?? extractEmailDomain(representativeEmail)).trim().toLowerCase()

    if (!name || !website || !representativeEmail) {
      return NextResponse.json(
        { error: "Organization name, official website, and representative email are required." },
        { status: 400 },
      )
    }

    const db = await getDatabase()
    const now = new Date()
    const prefix = kind === "college" ? "COL" : "CMP"
    const orgId = `${prefix}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`

    if (kind === "college") {
      const inviteCode = normalizeOrgCode(String(body?.inviteCode ?? `${prefix}${crypto.randomBytes(3).toString("hex")}`))
      const doc = {
        collegeId: orgId,
        officialName: name,
        emailDomain,
        website,
        affiliationId: String(body?.affiliationId ?? "").trim(),
        address: String(body?.address ?? "").trim(),
        contactEmail: representativeEmail,
        contactPhone: String(body?.contactPhone ?? "").trim(),
        representativeName: String(body?.representativeName ?? (user as any).name ?? "").trim(),
        representativeDesignation: String(body?.representativeDesignation ?? "").trim(),
        inviteCode,
        // Never auto-approve even if .edu or .ac.in domain
        verificationStatus: "pending_verification" as const,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      }
      await db.collection(ECOSYSTEM_COLLECTIONS.colleges).insertOne(doc)
      await db.collection(ECOSYSTEM_COLLECTIONS.collegeStaffMemberships).insertOne({
        userId,
        collegeId: orgId,
        role: "college_admin",
        status: "pending",
        createdAt: now,
        updatedAt: now,
      })
      await writeAuditLog({
        actorId: userId,
        actorRole: String((user as any).role ?? "college"),
        action: "college_registered",
        entityType: "college",
        entityId: orgId,
        metadata: { emailDomain, officialName: name },
      })
      return NextResponse.json({ success: true, organization: doc }, { status: 201 })
    }

    // Company registration
    const personalFlag = isPersonalEmail(representativeEmail)
    const doc = {
      companyId: orgId,
      legalName: name,
      corporateEmailDomain: emailDomain,
      website,
      registrationIds: {
        cin: String(body?.cin ?? "").trim() || undefined,
        llpin: String(body?.llpin ?? "").trim() || undefined,
        gstin: String(body?.gstin ?? "").trim() || undefined,
        other: String(body?.otherRegistrationId ?? "").trim() || undefined,
      },
      address: String(body?.address ?? "").trim(),
      representativeName: String(body?.representativeName ?? (user as any).name ?? "").trim(),
      representativeEmail,
      requiresManualPersonalEmailReview: personalFlag,
      verificationStatus: "pending_verification" as const,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    }
    await db.collection(ECOSYSTEM_COLLECTIONS.companies).insertOne(doc)
    await db.collection(ECOSYSTEM_COLLECTIONS.recruiterMemberships).insertOne({
      userId,
      companyId: orgId,
      role: "company_admin",
      corporateEmailVerified: false,
      isPersonalEmail: personalFlag,
      status: "pending",
      verificationStatus: "pending_verification",
      createdAt: now,
      updatedAt: now,
    })
    await writeAuditLog({
      actorId: userId,
      actorRole: String((user as any).role ?? "recruiter"),
      action: "company_registered",
      entityType: "company",
      entityId: orgId,
      metadata: { legalName: name, isPersonalEmail: personalFlag },
    })
    return NextResponse.json({ success: true, organization: doc }, { status: 201 })
  } catch (error) {
    console.error("POST /api/ecosystem/organizations error:", error)
    return NextResponse.json({ error: "Failed to register organization" }, { status: 500 })
  }
}
