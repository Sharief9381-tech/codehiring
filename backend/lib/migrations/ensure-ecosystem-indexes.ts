/**
 * Idempotent MongoDB index migration for the normalized CodeHiring ecosystem.
 * Preserves all legitimate existing user records; safe to run multiple times.
 */
import { getDatabase } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"
import { COLLECTION_JSON_SCHEMAS } from "@/backend/lib/db-schemas"
import { DATA_RETENTION_POLICY } from "@/backend/lib/db-security"

export async function ensureEcosystemIndexes(): Promise<{ ok: boolean; created: string[] }> {
  const db = await getDatabase()
  const created: string[] = []

  // Colleges
  await db.collection(ECOSYSTEM_COLLECTIONS.colleges).createIndex({ collegeId: 1 }, { unique: true })
  await db.collection(ECOSYSTEM_COLLECTIONS.colleges).createIndex({ emailDomain: 1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.colleges).createIndex({ verificationStatus: 1 })
  created.push("colleges:collegeId(unique),emailDomain,verificationStatus")

  // College staff memberships
  await db.collection(ECOSYSTEM_COLLECTIONS.collegeStaffMemberships).createIndex(
    { userId: 1, collegeId: 1 },
    { unique: true },
  )
  created.push("college_staff_memberships:userId+collegeId(unique)")

  // Student college memberships — prevent duplicate active memberships & duplicate enrollment numbers
  await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).createIndex(
    { studentId: 1, status: 1 },
  )
  await db.collection(ECOSYSTEM_COLLECTIONS.studentCollegeMemberships).createIndex(
    { collegeId: 1, enrollmentNumber: 1 },
    {
      unique: true,
      partialFilterExpression: {
        status: { $in: ["pending", "verified"] },
        enrollmentNumber: { $type: "string" },
      },
    },
  )
  created.push("student_college_memberships:collegeId+enrollmentNumber(unique active)")

  // Companies
  await db.collection(ECOSYSTEM_COLLECTIONS.companies).createIndex({ companyId: 1 }, { unique: true })
  await db.collection(ECOSYSTEM_COLLECTIONS.companies).createIndex({ corporateEmailDomain: 1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.companies).createIndex({ verificationStatus: 1 })
  created.push("companies:companyId(unique),corporateEmailDomain,verificationStatus")

  // Recruiter memberships
  await db.collection(ECOSYSTEM_COLLECTIONS.recruiterMemberships).createIndex(
    { userId: 1, companyId: 1 },
    { unique: true },
  )
  created.push("recruiter_memberships:userId+companyId(unique)")

  // Verification requests & documents
  await db.collection(ECOSYSTEM_COLLECTIONS.verificationRequests).createIndex({ status: 1, entityType: 1, createdAt: -1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.verificationDocuments).createIndex({ requestId: 1 })
  created.push("verification_requests,verification_documents")

  // Institutional connections (unique pair per college+company)
  await db.collection(ECOSYSTEM_COLLECTIONS.institutionalConnections).createIndex(
    { collegeId: 1, companyId: 1 },
    { unique: true },
  )
  created.push("institutional_connections:collegeId+companyId(unique)")

  // Multi-college drive approvals (unique pair per drive+college)
  await db.collection(ECOSYSTEM_COLLECTIONS.driveCollegeApprovals).createIndex(
    { driveId: 1, collegeId: 1 },
    { unique: true },
  )
  created.push("drive_college_approvals:driveId+collegeId(unique)")

  // Placement outcomes
  await db.collection(ECOSYSTEM_COLLECTIONS.placementOutcomes).createIndex({ collegeId: 1, status: 1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.placementOutcomes).createIndex({ studentId: 1, companyId: 1 })
  created.push("placement_outcomes:collegeId+status,studentId+companyId")

  // Immutable audit logs with 365-day retention TTL
  const auditTtlSeconds = DATA_RETENTION_POLICY.auditLogRetentionDays * 24 * 60 * 60
  await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).createIndex({ entityType: 1, entityId: 1, createdAt: -1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).createIndex({ actorId: 1, createdAt: -1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).createIndex(
    { createdAt: 1 },
    { expireAfterSeconds: auditTtlSeconds, name: "audit_logs_retention_ttl" },
  )
  await db.collection("auth_audit_logs").createIndex({ emailDigest: 1, createdAt: -1 })
  await db.collection("auth_audit_logs").createIndex(
    { createdAt: 1 },
    { expireAfterSeconds: auditTtlSeconds, name: "auth_audit_logs_retention_ttl" },
  )
  created.push("audit_logs+auth_audit_logs(ttl_365d)")

  // Phase 1 & Phase 3 core auth/session/user/org indexes
  await db.collection("users").createIndex({ email: 1 }, { unique: true })
  await db.collection("users").createIndex({ collegeId: 1, role: 1 })
  await db.collection("users").createIndex({ companyId: 1, role: 1 })
  await db.collection("sessions").createIndex({ token: 1 }, { unique: true })
  await db.collection("sessions").createIndex({ userId: 1 })
  await db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection("email_otps").createIndex({ email: 1 }, { unique: true })
  await db.collection("jobs").createIndex({ companyId: 1, status: 1 })
  await db.collection("jobs").createIndex({ collegeId: 1, status: 1 })
  await db.collection("jobs").createIndex({ recruiterId: 1 })
  await db.collection("drives").createIndex({ companyId: 1, status: 1 })
  await db.collection("drives").createIndex({ collegeId: 1, status: 1 })
  await db.collection("drives").createIndex({ recruiterId: 1 })
  created.push("users,sessions,email_otps,jobs,drives(core_indexes)")

  // Apply non-destructive MongoDB JSON Schema validators (validationLevel: "moderate")
  const existingCollections = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name))
  for (const [colName, schema] of Object.entries(COLLECTION_JSON_SCHEMAS)) {
    if (!existingCollections.has(colName)) {
      await db.createCollection(colName, {
        validator: { $jsonSchema: schema },
        validationLevel: "moderate",
        validationAction: "error",
      })
    } else {
      await db.command({
        collMod: colName,
        validator: { $jsonSchema: schema },
        validationLevel: "moderate",
        validationAction: "error",
      })
    }
    created.push(`validator:${colName}`)
  }

  return { ok: true, created }
}
