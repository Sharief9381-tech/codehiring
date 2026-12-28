/**
 * Isolated Phase 3 MongoDB Security, Field Encryption & Student Privacy Tests.
 * Pure offline execution — zero production DB or network calls.
 */
import { describe, it } from "node:test"
import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import {
  hasMongoOperators,
  assertNoMongoOperators,
  stripMongoOperators,
  sanitizeSearchRegex,
  isEncryptedMongoUri,
  sanitizeDatabaseErrorMessage,
  neutralizeCsvCell,
  UnsafeQueryError,
} from "../backend/lib/db-security.ts"
import {
  encryptSensitiveField,
  decryptSensitiveField,
  rotateEncryptedField,
  isEncryptedEnvelope,
} from "../backend/lib/field-crypto.ts"
import {
  serializeStudentForRole,
  isStudentPubliclyVisible,
  STUDENT_DATA_CLASSIFICATION,
} from "../backend/lib/data-privacy.ts"
import { COLLECTION_JSON_SCHEMAS } from "../backend/lib/db-schemas.ts"

const root = path.resolve(import.meta.dirname, "..")
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8")

describe("Phase 3 NoSQL injection & database security", () => {
  it("detects and rejects MongoDB operators, null bytes, and prototype-pollution keys", () => {
    assert.equal(hasMongoOperators({ email: "a@b.com" }), false)
    assert.equal(hasMongoOperators({ email: { $ne: "" } }), true)
    assert.equal(hasMongoOperators({ nested: [{ $where: "1==1" }] }), true)
    assert.equal(hasMongoOperators({ $expr: { $gt: ["$a", 0] } }), true)
    assert.equal(hasMongoOperators({ ["__proto__"]: { role: "admin" } }), true)
    assert.equal(hasMongoOperators({ constructor: { prototype: {} } }), true)
    assert.equal(hasMongoOperators({ "bad\0key": "x" }), true)
    assert.throws(() => assertNoMongoOperators({ password: { $gt: "" } }), UnsafeQueryError)

    const clean = stripMongoOperators({ name: "Alice", $set: { role: "admin" }, safe: { $ne: 1, ok: "yes" } })
    assert.deepEqual(clean, { name: "Alice", safe: { ok: "yes" } })
  })

  it("escapes regex metacharacters to prevent ReDoS & regex injection", () => {
    assert.equal(sanitizeSearchRegex("a.*(b+c)?[d]^$"), "a\\.\\*\\(b\\+c\\)\\?\\[d\\]\\^\\$")
    assert.equal(sanitizeSearchRegex("x".repeat(200), 20).length, 20)
  })

  it("requires encrypted MongoDB URIs in production", () => {
    assert.equal(isEncryptedMongoUri("mongodb+srv://cluster.example.mongodb.net/db", "production"), true)
    assert.equal(isEncryptedMongoUri("mongodb://db.example.com:27017/app?tls=true", "production"), true)
    assert.equal(isEncryptedMongoUri("mongodb://db.example.com:27017/app?ssl=true", "production"), true)
    assert.equal(isEncryptedMongoUri("mongodb://db.example.com:27017/app", "production"), false)
    assert.equal(isEncryptedMongoUri("mongodb://localhost:27017/app", "production"), false)
    assert.equal(isEncryptedMongoUri("mongodb://localhost:27017/app", "development"), true)
    assert.equal(isEncryptedMongoUri("", "production"), false)
  })

  it("sanitizes database errors and neutralizes CSV formula injection", () => {
    const msg = sanitizeDatabaseErrorMessage("users")
    assert.equal(msg.includes("mongodb"), false)
    assert.equal(msg.includes("shard"), false)
    assert.equal(neutralizeCsvCell('=CMD("calc")'), '"\'=CMD(""calc"")"')
    assert.equal(neutralizeCsvCell("+12345"), `"'` + `+12345"`)
    assert.equal(neutralizeCsvCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`)
    assert.equal(neutralizeCsvCell("Normal Name"), '"Normal Name"')
  })
})

describe("Phase 3 AES-256-GCM field encryption & key rotation", () => {
  const key1 = crypto.randomBytes(32).toString("hex")
  const key2 = crypto.randomBytes(32).toString("hex")

  it("encrypts, decrypts, detects tampering, and fails closed without a key", () => {
    const env = { DATA_ENCRYPTION_KEY: key1 }
    const secret = "gho_super_secret_oauth_token_12345"
    const enc = encryptSensitiveField(secret, env)
    assert.equal(isEncryptedEnvelope(enc), true)
    assert.equal(enc.includes(secret), false)
    assert.equal(decryptSensitiveField(enc, env), secret)

    // Tampered ciphertext must fail GCM authentication
    const parts = enc.split(":")
    parts[5] = Buffer.from("tampered").toString("base64")
    assert.throws(() => decryptSensitiveField(parts.join(":"), env))

    // Missing key fails closed
    assert.throws(() => encryptSensitiveField(secret, {}))
  })

  it("rotates encrypted fields cleanly across keyring versions", () => {
    const envV1 = {
      DATA_ENCRYPTION_KEYS: JSON.stringify({ k1: key1 }),
      DATA_ENCRYPTION_ACTIVE_KEY_ID: "k1",
    }
    const envV2 = {
      DATA_ENCRYPTION_KEYS: JSON.stringify({ k1: key1, k2: key2 }),
      DATA_ENCRYPTION_ACTIVE_KEY_ID: "k2",
    }
    const encV1 = encryptSensitiveField("token-abc", envV1)
    const rotated = rotateEncryptedField(encV1, envV2)
    assert.equal(rotated.rotated, true)
    assert.equal(rotated.keyId, "k2")
    assert.equal(decryptSensitiveField(rotated.envelope, envV2), "token-abc")
    // Already on active key -> no-op
    assert.equal(rotateEncryptedField(rotated.envelope, envV2).rotated, false)
  })
})

describe("Phase 3 student data classification & role-based serialization", () => {
  const student = {
    _id: "stu-123",
    name: "Alice",
    email: "alice@college.edu",
    phone: "9876543210",
    location: "Guntur",
    rollNumber: "Y22CS001",
    cgpa: 9.1,
    branch: "CSE",
    degree: "B.Tech",
    graduationYear: 2026,
    skills: ["TypeScript", "SQL"],
    isOpenToWork: true,
    linkedinUrl: "https://linkedin.com/in/alice",
    resumeUrl: "https://example.com/alice.pdf",
    resumeFile: { fileName: "alice.pdf", dataUri: "data:application/pdf;base64,AAA" },
    password: "$2b$12$secret",
    otpHash: "deadbeef",
    sessionSeq: 4,
    stats: { totalProblems: 150, githubContributions: 300, contestsParticipated: 5 },
    privacySettings: { allowPublicProfile: true, allowPeerComparison: true, showContactToRecruiters: false },
  }

  it("classifies secrets and contact fields as confidential", () => {
    assert.equal(STUDENT_DATA_CLASSIFICATION.email, "confidential")
    assert.equal(STUDENT_DATA_CLASSIFICATION.phone, "confidential")
    assert.equal(STUDENT_DATA_CLASSIFICATION.password, "confidential")
    assert.equal(STUDENT_DATA_CLASSIFICATION.resumeFile, "confidential")
    assert.equal(STUDENT_DATA_CLASSIFICATION.cgpa, "restricted")
    assert.equal(STUDENT_DATA_CLASSIFICATION.name, "public")
  })

  it("strips confidential and restricted fields from public & peer views and respects opt-out", () => {
    const pub = serializeStudentForRole(student, "public")
    assert.equal(pub.name, "Alice")
    assert.equal("email" in pub, false)
    assert.equal("phone" in pub, false)
    assert.equal("rollNumber" in pub, false)
    assert.equal("cgpa" in pub, false)
    assert.equal("password" in pub, false)
    assert.equal("resumeFile" in pub, false)

    const peer = serializeStudentForRole(student, "peer")
    assert.equal("email" in peer, false)
    assert.equal("cgpa" in peer, false)

    const optedOut = { ...student, privacySettings: { allowPublicProfile: false, allowPeerComparison: false } }
    assert.equal(isStudentPubliclyVisible(optedOut), false)
    assert.equal(serializeStudentForRole(optedOut, "public"), null)
    assert.equal(serializeStudentForRole(optedOut, "peer"), null)

    const recNoContact = serializeStudentForRole(student, "recruiter", { canViewPrivateContact: false })
    assert.equal(recNoContact.email, null)
    assert.equal(recNoContact.phone, null)
    assert.equal(recNoContact.resumeUrl, null)
    assert.equal("password" in recNoContact, false)
  })
})

describe("Phase 3 schemas, caching, lifecycle & route protections", () => {
  it("defines JSON Schema validators for core security collections", () => {
    for (const col of ["users", "colleges", "companies", "student_college_memberships", "recruiter_memberships", "audit_logs", "auth_audit_logs", "sessions"]) {
      assert.ok(COLLECTION_JSON_SCHEMAS[col], `Missing JSON schema for ${col}`)
    }
  })

  it("wires TLS enforcement, no-store headers, public privacy fixes, and lifecycle endpoints", () => {
    assert.ok(read("backend/lib/database.ts").includes("isEncryptedMongoUri"))
    assert.ok(read("backend/lib/database.ts").includes("tls: true"))
    assert.ok(read("next.config.mjs").includes("private, no-store, max-age=0, must-revalidate"))
    assert.ok(read("app/api/public/students/route.ts").includes("isStudentPubliclyVisible"))
    assert.equal(read("app/api/public/profile/[username]/route.ts").includes('s.email?.split("@")'), false)
    assert.ok(read("app/api/public/profile/[username]/route.ts").includes("isStudentPubliclyVisible"))
    assert.ok(read("app/api/student/profile/route.ts").includes("assertNoMongoOperators"))
    assert.ok(read("app/api/student/data-export/route.ts").includes("student_data_exported"))
    assert.ok(read("app/api/student/privacy/route.ts").includes("student_consent_withdrawn"))
    assert.ok(read("app/api/student/account/route.ts").includes("verifyPassword"))
    assert.ok(read("app/api/student/account/route.ts").includes("account_deleted"))
    assert.ok(read("backend/lib/migrations/ensure-ecosystem-indexes.ts").includes('validationLevel: "moderate"'))
  })
})
