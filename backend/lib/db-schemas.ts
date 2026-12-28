/**
 * MongoDB `$jsonSchema` validation definitions for Phase 3 data integrity.
 * Applied with `validationLevel: "moderate"` so existing legitimate records are
 * NEVER deleted or rejected during rollout, while new/updated writes are checked.
 */
export const COLLECTION_JSON_SCHEMAS: Record<string, Record<string, unknown>> = {
  users: {
    bsonType: "object",
    required: ["email", "role"],
    properties: {
      email: { bsonType: "string", minLength: 3, maxLength: 254 },
      role: {
        enum: [
          "student",
          "college",
          "college_admin",
          "placement_officer",
          "recruiter",
          "company_admin",
          "admin",
          "super_admin",
        ],
      },
      accountStatus: { enum: ["active", "suspended", "deleted", null] },
      verificationStatus: {
        enum: [
          "pending",
          "pending_verification",
          "under_review",
          "additional_info_required",
          "verified",
          "rejected",
          "suspended",
          "revoked",
          null,
        ],
      },
      sessionSeq: { bsonType: ["int", "long", "double", "null"] },
    },
  },
  colleges: {
    bsonType: "object",
    required: ["collegeId", "officialName", "verificationStatus"],
    properties: {
      collegeId: { bsonType: "string", minLength: 2 },
      officialName: { bsonType: "string", minLength: 1 },
      verificationStatus: {
        enum: [
          "pending_verification",
          "under_review",
          "additional_info_required",
          "verified",
          "rejected",
          "suspended",
          "revoked",
        ],
      },
    },
  },
  companies: {
    bsonType: "object",
    required: ["companyId", "legalName", "verificationStatus"],
    properties: {
      companyId: { bsonType: "string", minLength: 2 },
      legalName: { bsonType: "string", minLength: 1 },
      verificationStatus: {
        enum: [
          "pending_verification",
          "under_review",
          "additional_info_required",
          "verified",
          "rejected",
          "suspended",
          "revoked",
        ],
      },
    },
  },
  student_college_memberships: {
    bsonType: "object",
    required: ["studentId", "collegeId", "enrollmentNumber", "status"],
    properties: {
      studentId: { bsonType: "string", minLength: 1 },
      collegeId: { bsonType: "string", minLength: 2 },
      enrollmentNumber: { bsonType: "string", minLength: 1 },
      status: { enum: ["pending", "verified", "rejected", "transferred", "revoked"] },
    },
  },
  recruiter_memberships: {
    bsonType: "object",
    required: ["userId", "companyId", "status"],
    properties: {
      userId: { bsonType: "string", minLength: 1 },
      companyId: { bsonType: "string", minLength: 2 },
      status: { enum: ["pending", "approved", "rejected", "suspended", "revoked"] },
    },
  },
  audit_logs: {
    bsonType: "object",
    required: ["actorId", "actorRole", "action", "entityType", "createdAt"],
    properties: {
      actorId: { bsonType: "string" },
      actorRole: { bsonType: "string" },
      action: { bsonType: "string" },
      entityType: { bsonType: "string" },
      createdAt: { bsonType: "date" },
    },
  },
  auth_audit_logs: {
    bsonType: "object",
    required: ["event", "outcome", "createdAt"],
    properties: {
      event: { bsonType: "string" },
      outcome: { enum: ["success", "failure", "blocked"] },
      createdAt: { bsonType: "date" },
    },
  },
  sessions: {
    bsonType: "object",
    required: ["token", "userId", "expiresAt"],
    properties: {
      token: { bsonType: "string", minLength: 16 },
      userId: { bsonType: "string", minLength: 1 },
      expiresAt: { bsonType: "date" },
    },
  },
}
