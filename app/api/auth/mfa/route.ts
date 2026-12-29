/**
 * Phase 24 — Multi-Factor Authentication (TOTP + Recovery Codes) & Session Management API.
 * GET  /api/auth/mfa — MFA status, active sessions, recent security events
 * POST /api/auth/mfa — enroll | confirm | regenerate_codes | disable | revoke_session | revoke_other_sessions
 *
 * Uses established `otpauth` library (RFC 6238) and AES-256-GCM field encryption when keyring is set.
 * Never exposes plaintext TOTP secrets or session tokens in responses.
 */
import bcrypt from "bcryptjs"
import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { ObjectId } from "mongodb"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS, assertNoMongoOperators, UnsafeQueryError } from "@/backend/lib/db-security"
import { encryptSensitiveField, decryptSensitiveField, isEncryptedEnvelope, loadEncryptionKeyRing } from "@/backend/lib/field-crypto"
import {
  generateRecoveryCodes,
  generateTotpEnrollment,
  isMfaRequiredForRole,
  verifyTotpCode,
} from "@/backend/lib/mfa"
import { TRUST_SAFETY_COLLECTIONS } from "@/backend/lib/trust-safety-collections"
import { recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import { safeLogError } from "@/backend/lib/token-security"

const MfaActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enroll") }),
  z.object({ action: z.literal("confirm"), code: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit code.") }),
  z.object({ action: z.literal("regenerate_codes"), code: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit code.") }),
  z.object({ action: z.literal("disable"), password: z.string().min(1).max(128) }),
  z.object({ action: z.literal("revoke_session"), sessionId: z.string().trim().min(1).max(64) }),
  z.object({ action: z.literal("revoke_other_sessions") }),
])

function sealSecret(secretBase32: string): string {
  if (loadEncryptionKeyRing()) {
    return encryptSensitiveField(secretBase32)
  }
  return secretBase32
}

function openSecret(stored: string): string {
  if (isEncryptedEnvelope(stored)) {
    return decryptSensitiveField(stored)
  }
  return stored
}

export async function GET() {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({
      mfaEnabled: false,
      mfaRequired: isMfaRequiredForRole(String(user.role ?? "")),
      recoveryCodesRemaining: 0,
      passkeys: [],
      sessions: [],
      recentEvents: [],
      lastPasswordChange: null,
      encryptionKeyConfigured: Boolean(loadEncryptionKeyRing()),
    }, { headers: PRIVATE_NO_STORE_HEADERS })
  }

  try {
    const db = await getDatabase()
    const cookieStore = await cookies()
    const currentToken = cookieStore.get("session_token")?.value ?? ""

    const [cred, rawSessions, events, userDoc] = await Promise.all([
      db.collection(TRUST_SAFETY_COLLECTIONS.mfaCredentials).findOne(
        { userId },
        { projection: { enabled: 1, enabledAt: 1, recoveryCodeHashes: 1, passkeys: 1, updatedAt: 1 } },
      ),
      db.collection("sessions").find(
        { userId, expiresAt: { $gt: new Date() } },
        { projection: { _id: 1, token: 1, createdAt: 1, expiresAt: 1, lastSeenAt: 1, userAgent: 1, ip: 1 } },
      ).sort({ createdAt: -1 }).limit(20).toArray(),
      db.collection(TRUST_SAFETY_COLLECTIONS.securityEvents).find(
        { userId },
        { projection: { _id: 0, eventType: 1, severity: 1, summary: 1, createdAt: 1 } },
      ).sort({ createdAt: -1 }).limit(20).toArray(),
      ObjectId.isValid(userId)
        ? db.collection("users").findOne({ _id: new ObjectId(userId) }, { projection: { passwordChangedAt: 1 } })
        : Promise.resolve(null),
    ])

    const sessions = rawSessions.map((s) => ({
      sessionId: String(s._id),
      isCurrent: Boolean(currentToken && s.token === currentToken),
      userAgent: s.userAgent ? String(s.userAgent).slice(0, 120) : "Browser session",
      createdAt: s.createdAt ?? null,
      lastSeenAt: s.lastSeenAt ?? s.createdAt ?? null,
      expiresAt: s.expiresAt ?? null,
    }))

    return NextResponse.json({
      mfaEnabled: Boolean(cred?.enabled),
      mfaEnabledAt: cred?.enabledAt ?? null,
      mfaRequired: isMfaRequiredForRole(String(user.role ?? "")),
      recoveryCodesRemaining: Array.isArray(cred?.recoveryCodeHashes) ? cred.recoveryCodeHashes.length : 0,
      passkeys: Array.isArray(cred?.passkeys)
        ? cred.passkeys.map((p: any) => ({ id: String(p.id), label: String(p.label ?? "Passkey"), createdAt: p.createdAt }))
        : [],
      sessions,
      recentEvents: events,
      lastPasswordChange: (userDoc as any)?.passwordChangedAt ?? null,
      encryptionKeyConfigured: Boolean(loadEncryptionKeyRing()),
    }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("auth-mfa-get", err)
    return NextResponse.json({ error: "Failed to load account security settings." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    try {
      assertNoMongoOperators(raw)
    } catch (e) {
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request." }, { status: 400 })
      throw e
    }
    const parsed = MfaActionSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid MFA request." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const col = db.collection(TRUST_SAFETY_COLLECTIONS.mfaCredentials)
    const now = new Date()
    const data = parsed.data

    if (data.action === "enroll") {
      const { secretBase32, otpauthUrl } = generateTotpEnrollment(String(user.email ?? userId))
      const sealed = sealSecret(secretBase32)
      await col.updateOne(
        { userId },
        {
          $set: { pendingSecret: sealed, updatedAt: now },
          $setOnInsert: { userId, enabled: false, recoveryCodeHashes: [], passkeys: [], createdAt: now },
        },
        { upsert: true },
      )
      return NextResponse.json({
        success: true,
        otpauthUrl,
        manualKey: secretBase32,
        encryptedAtRest: isEncryptedEnvelope(sealed),
      }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    if (data.action === "confirm") {
      const cred = await col.findOne({ userId })
      if (!cred?.pendingSecret) {
        return NextResponse.json({ error: "No pending authenticator setup found. Start enrollment first." }, { status: 400 })
      }
      const secretBase32 = openSecret(String(cred.pendingSecret))
      if (!verifyTotpCode(secretBase32, data.code)) {
        return NextResponse.json({ error: "Invalid authenticator code. Please check your device clock and retry." }, { status: 400 })
      }
      const { plainCodes, hashedCodes } = generateRecoveryCodes(8)
      await col.updateOne(
        { userId },
        {
          $set: {
            enabled: true,
            secret: cred.pendingSecret,
            recoveryCodeHashes: hashedCodes,
            enabledAt: now,
            updatedAt: now,
          },
          $unset: { pendingSecret: "" },
        },
      )
      await recordSecurityEvent({
        userId,
        actorRole: String(user.role ?? "user"),
        eventType: "mfa_enabled",
        severity: "informational",
        summary: "Authenticator-based MFA (TOTP) enabled and recovery codes generated.",
      })
      return NextResponse.json({ success: true, mfaEnabled: true, recoveryCodes: plainCodes }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    if (data.action === "regenerate_codes") {
      const cred = await col.findOne({ userId })
      if (!cred?.enabled || !cred?.secret) {
        return NextResponse.json({ error: "MFA is not currently enabled." }, { status: 400 })
      }
      if (!verifyTotpCode(openSecret(String(cred.secret)), data.code)) {
        return NextResponse.json({ error: "Invalid authenticator code." }, { status: 400 })
      }
      const { plainCodes, hashedCodes } = generateRecoveryCodes(8)
      await col.updateOne({ userId }, { $set: { recoveryCodeHashes: hashedCodes, updatedAt: now } })
      await recordSecurityEvent({
        userId,
        actorRole: String(user.role ?? "user"),
        eventType: "mfa_recovery_codes_regenerated",
        severity: "low",
        summary: "One-time MFA recovery codes were regenerated.",
      })
      return NextResponse.json({ success: true, recoveryCodes: plainCodes }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    if (data.action === "disable") {
      if (!ObjectId.isValid(userId)) {
        return NextResponse.json({ error: "Invalid account session." }, { status: 400 })
      }
      const userDoc = await db.collection("users").findOne({ _id: new ObjectId(userId) }, { projection: { password: 1 } })
      const ok = userDoc?.password ? await bcrypt.compare(data.password, String(userDoc.password)) : false
      if (!ok) {
        return NextResponse.json({ error: "Incorrect password. Re-authentication required to disable MFA." }, { status: 401 })
      }
      await col.updateOne(
        { userId },
        { $set: { enabled: false, recoveryCodeHashes: [], updatedAt: now }, $unset: { secret: "", pendingSecret: "" } },
      )
      await recordSecurityEvent({
        userId,
        actorRole: String(user.role ?? "user"),
        eventType: "mfa_disabled",
        severity: "high",
        summary: "MFA was disabled after password re-authentication.",
        createAlert: isMfaRequiredForRole(String(user.role ?? "")),
      })
      return NextResponse.json({ success: true, mfaEnabled: false }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    if (data.action === "revoke_session") {
      if (!ObjectId.isValid(data.sessionId)) {
        return NextResponse.json({ error: "Invalid session identifier." }, { status: 400 })
      }
      const res = await db.collection("sessions").deleteOne({ _id: new ObjectId(data.sessionId), userId })
      if (res.deletedCount === 0) {
        return NextResponse.json({ error: "Session not found." }, { status: 404 })
      }
      await recordSecurityEvent({
        userId,
        actorRole: String(user.role ?? "user"),
        eventType: "session_revoked",
        severity: "informational",
        summary: "User signed out an individual active session.",
      })
      return NextResponse.json({ success: true }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    if (data.action === "revoke_other_sessions") {
      const cookieStore = await cookies()
      const currentToken = cookieStore.get("session_token")?.value ?? ""
      const res = await db.collection("sessions").deleteMany({
        userId,
        ...(currentToken ? { token: { $ne: currentToken } } : {}),
      })
      await recordSecurityEvent({
        userId,
        actorRole: String(user.role ?? "user"),
        eventType: "sessions_revoked_all_others",
        severity: "informational",
        summary: `Signed out ${res.deletedCount} other active session(s).`,
      })
      return NextResponse.json({ success: true, revokedCount: res.deletedCount }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 })
  } catch (err) {
    safeLogError("auth-mfa-post", err)
    return NextResponse.json({ error: "Failed to update account security settings." }, { status: 500 })
  }
}
