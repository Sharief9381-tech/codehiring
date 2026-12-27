/**
 * Idempotent MongoDB index migration for the normalized CodeHiring ecosystem.
 * Preserves all legitimate existing user records; safe to run multiple times.
 */
import { getDatabase } from "@/backend/lib/database"
import { ECOSYSTEM_COLLECTIONS } from "@/backend/lib/models/ecosystem"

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

  // Immutable audit logs
  await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).createIndex({ entityType: 1, entityId: 1, createdAt: -1 })
  await db.collection(ECOSYSTEM_COLLECTIONS.auditLogs).createIndex({ createdAt: -1 })
  created.push("audit_logs:entityType+entityId+createdAt")

  return { ok: true, created }
}
