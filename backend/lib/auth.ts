// backend/lib/auth.ts - primary authentication & session management

import crypto from "crypto"
import bcrypt from "bcryptjs"
import { UserModel } from "./models/user"
import { SessionModel } from "./models/session"
import { hashSecretToken } from "./token-security"
import type {
  UserRole,
  StudentProfile,
  CollegeProfile,
  RecruiterProfile,
  AdminProfile,
} from "@/shared/types"

const BCRYPT_ROUNDS = 12
const LEGACY_SHA256_SALT = "codetrack_salt_2024"
const LEGACY_SHA256_RE = /^[a-f0-9]{64}$/i

// Fields that must NEVER be returned from any API endpoint
const SENSITIVE_USER_FIELDS = [
  "password",
  "resetToken",
  "resetTokenHash",
  "resetTokenExpires",
  "emailVerificationToken",
  "emailVerificationTokenHash",
  "emailVerificationExpires",
  "otp",
  "otpHash",
  "sessionSeq",
] as const

export function sanitizeUser<T extends Record<string, any>>(user: T): Omit<T, (typeof SENSITIVE_USER_FIELDS)[number]> {
  const safe: Record<string, any> = { ...user }
  for (const field of SENSITIVE_USER_FIELDS) {
    delete safe[field]
  }
  return safe as Omit<T, (typeof SENSITIVE_USER_FIELDS)[number]>
}

// -- Password hashing (bcrypt with transparent legacy SHA-256 upgrade) --------

export function isLegacyPasswordHash(hash: string): boolean {
  return LEGACY_SHA256_RE.test(hash)
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

async function legacySha256Hash(password: string): Promise<string> {
  return crypto
    .createHash("sha256")
    .update(password + LEGACY_SHA256_SALT, "utf8")
    .digest("hex")
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  const bufA = Buffer.from(a, "utf8")
  const bufB = Buffer.from(b, "utf8")
  return crypto.timingSafeEqual(bufA, bufB)
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || !storedHash) return false

  // Standard bcrypt hashes ($2a$, $2b$, $2y$)
  if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
    return bcrypt.compare(password, storedHash)
  }

  // Legacy SHA-256 hash — verified in constant time so existing users can log in and be upgraded
  if (isLegacyPasswordHash(storedHash)) {
    const computed = await legacySha256Hash(password)
    return constantTimeHexEqual(computed, storedHash.toLowerCase())
  }

  return false
}

/**
 * Verifies a password and transparently upgrades legacy SHA-256 hashes to bcrypt.
 * Returns { valid, upgraded }.
 */
export async function verifyPasswordAndUpgrade(
  userId: string,
  password: string,
  storedHash: string
): Promise<{ valid: boolean; upgraded: boolean }> {
  const valid = await verifyPassword(password, storedHash)
  if (!valid) return { valid: false, upgraded: false }

  if (isLegacyPasswordHash(storedHash)) {
    const upgradedHash = await hashPassword(password)
    await UserModel.update(userId, { password: upgradedHash })
    return { valid: true, upgraded: true }
  }

  return { valid: true, upgraded: false }
}

// -- Token generation ----------------------------------------------

export async function generateToken(): Promise<string> {
  return crypto.randomBytes(32).toString("hex")
}

// -- Session management --------------------------------------------

export async function createSession(userId: string, role: UserRole): Promise<string> {
  const token = await generateToken()

  // Increment the user's sessionSeq — this invalidates all previous sessions
  const { getDatabase } = await import("./database")
  const { ObjectId } = await import("mongodb")
  const db = await getDatabase()

  const result = await db.collection("users").findOneAndUpdate(
    { _id: new ObjectId(userId) },
    { $inc: { sessionSeq: 1 } },
    { returnDocument: "after", projection: { sessionSeq: 1 } }
  )
  const seq: number = (result as any)?.sessionSeq ?? 1

  // Optionally clean up old sessions for this user (fire-and-forget)
  db.collection("sessions").deleteMany({ userId, seq: { $lt: seq } }).catch(() => {})

  await SessionModel.create(token, userId, role, seq)
  return token
}

export async function getSession(token: string) {
  return await SessionModel.findByToken(token)
}

export async function deleteSession(token: string) {
  await SessionModel.delete(token)
}

// -- User creation -------------------------------------------------

export async function createStudent(
  data: Omit<StudentProfile, "_id" | "createdAt" | "updatedAt"> & { password: string }
) {
  const hashedPassword = await hashPassword(data.password)
  return await UserModel.create({ ...data, password: hashedPassword, role: "student" as UserRole })
}

export async function createCollege(
  data: Omit<CollegeProfile, "_id" | "createdAt" | "updatedAt"> & { password: string }
) {
  const hashedPassword = await hashPassword(data.password)
  return await UserModel.create({ ...data, password: hashedPassword, role: "college" as UserRole })
}

export async function createRecruiter(
  data: Omit<RecruiterProfile, "_id" | "createdAt" | "updatedAt"> & { password: string }
) {
  const hashedPassword = await hashPassword(data.password)
  return await UserModel.create({ ...data, password: hashedPassword, role: "recruiter" as UserRole })
}

// -- User helpers --------------------------------------------------

export async function findUserByEmail(email: string) {
  return await UserModel.findByEmail(email)
}

export async function findUserByResetToken(rawToken: string) {
  if (!rawToken || typeof rawToken !== "string") return null
  const tokenHash = hashSecretToken(rawToken)
  const users = await UserModel.findAll({ resetTokenHash: tokenHash })
  if (users.length === 0) return null
  const user = users[0]
  if (!user.resetTokenExpires || !(user.resetTokenExpires instanceof Date) || user.resetTokenExpires <= new Date()) {
    return null
  }
  return user
}

export async function clearPasswordResetToken(userId: string) {
  await UserModel.update(userId, {
    resetToken: null,
    resetTokenHash: null,
    resetTokenExpires: null,
  })
}

export async function updateUser(userId: string, updates: Record<string, any>) {
  await UserModel.update(userId, updates)
}

export async function getUsers() {
  return await UserModel.findAll()
}

// -- Current user - uses dynamic import to avoid bundling next/headers in route handlers --

export type SessionInvalidReason = "logged_out_elsewhere" | "session_expired" | "not_authenticated"

export interface CurrentUserResult {
  user: any | null
  reason?: SessionInvalidReason
}

export async function getCurrentUserWithReason(): Promise<CurrentUserResult> {
  try {
    const { cookies, headers } = await import("next/headers")
    const cookieStore = await cookies()
    const headerStore = await headers()
    const demoRole = headerStore.get("x-demo-role")

    const getDemoUserIfBypassed = async (): Promise<CurrentUserResult | null> => {
      // TEMPORARY: only active when middleware marks student/college/recruiter routes (never /admin)
      if (demoRole !== "student" && demoRole !== "college" && demoRole !== "recruiter") {
        return null
      }
      const { DEMO_STUDENT, DEMO_COLLEGE, DEMO_RECRUITER } = await import("./demo-user")
      if (demoRole === "college") return { user: DEMO_COLLEGE }
      if (demoRole === "recruiter") return { user: DEMO_RECRUITER }
      return { user: DEMO_STUDENT }
    }

    const token = cookieStore.get("session_token")?.value
    if (!token) {
      const demo = await getDemoUserIfBypassed()
      if (demo) return demo
      // Preserve existing fallback for direct server calls without a session cookie
      const { DEMO_STUDENT } = await import("./demo-user")
      return { user: DEMO_STUDENT }
    }

    const session = await getSession(token)
    if (!session) {
      const demo = await getDemoUserIfBypassed()
      if (demo) return demo
      return { user: null, reason: "session_expired" }
    }

    const user = await UserModel.findById(session.userId)
    if (!user) {
      const demo = await getDemoUserIfBypassed()
      if (demo) return demo
      return { user: null, reason: "not_authenticated" }
    }

    // Check session sequence — if user has a newer session, this one was superseded
    const currentSeq: number = user.sessionSeq ?? 0
    if (session.seq !== undefined && session.seq < currentSeq) {
      await deleteSession(token)
      const demo = await getDemoUserIfBypassed()
      if (demo) return demo
      return { user: null, reason: "logged_out_elsewhere" }
    }

    // TEMPORARY: if browser holds a session for a different role (e.g. admin) on a bypassed route,
    // return the matching demo user instead of bouncing the page to /login.
    if (demoRole && user.role !== demoRole) {
      const demo = await getDemoUserIfBypassed()
      if (demo) return demo
    }

    return { user: sanitizeUser(user) }
  } catch (error) {
    console.error("getCurrentUser error:", error)
    return { user: null, reason: "not_authenticated" }
  }
}

export async function getCurrentUser(): Promise<
  | Omit<StudentProfile, "password">
  | Omit<CollegeProfile, "password">
  | Omit<RecruiterProfile, "password">
  | Omit<AdminProfile, "password">
  | null
> {
  const { user } = await getCurrentUserWithReason()
  return user
}
