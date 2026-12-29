/**
 * Phase 35 — Authenticated WebAuthn / Passkeys Management API.
 * GET    /api/auth/passkeys — list caller's registered passkeys & RP config readiness
 * POST   /api/auth/passkeys — action: "begin_register" | "finish_register"
 * DELETE /api/auth/passkeys — remove a passkey by ID
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS } from "@/backend/lib/db-security"
import { TRUST_SAFETY_COLLECTIONS } from "@/backend/lib/trust-safety-collections"
import { recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import {
  createPasskeyRegistrationOptions,
  resolveWebAuthnConfig,
  verifyPasskeyRegistration,
} from "@/backend/lib/webauthn"
import { safeLogError } from "@/backend/lib/token-security"

const PostSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin_register") }),
  z.object({
    action: z.literal("finish_register"),
    label: z.string().trim().min(1).max(60).optional(),
    response: z.record(z.unknown()),
  }),
])

export async function GET() {
  const { userId, response } = await requireAuth()
  if (response) return response
  const cfg = resolveWebAuthnConfig()
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ passkeys: [], rpID: cfg.rpID, rpName: cfg.rpName }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const cred = await db.collection(TRUST_SAFETY_COLLECTIONS.mfaCredentials).findOne(
      { userId },
      { projection: { passkeys: 1 } },
    )
    const passkeys = Array.isArray(cred?.passkeys)
      ? cred.passkeys.map((p: any) => ({
          id: String(p.id),
          label: String(p.label ?? "Passkey"),
          createdAt: p.createdAt ?? null,
        }))
      : []
    return NextResponse.json({ passkeys, rpID: cfg.rpID, rpName: cfg.rpName }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("auth-passkeys-get", err)
    return NextResponse.json({ error: "Failed to load passkeys." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    const parsed = PostSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid request." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Database temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const col = db.collection(TRUST_SAFETY_COLLECTIONS.mfaCredentials)
    const now = new Date()

    if (parsed.data.action === "begin_register") {
      const cred = await col.findOne({ userId }, { projection: { passkeys: 1 } })
      const existingIds = Array.isArray(cred?.passkeys) ? cred.passkeys.map((p: any) => String(p.id)) : []
      const options = await createPasskeyRegistrationOptions({
        userId,
        userEmail: String(user.email ?? userId),
        userName: String(user.name ?? user.email ?? userId),
        existingCredentialIds: existingIds,
      })
      await col.updateOne(
        { userId },
        {
          $set: { pendingWebAuthnChallenge: options.challenge, pendingChallengeExpiresAt: new Date(now.getTime() + 5 * 60_000), updatedAt: now },
          $setOnInsert: { userId, enabled: false, recoveryCodeHashes: [], passkeys: [], createdAt: now },
        },
        { upsert: true },
      )
      return NextResponse.json({ options }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    const cred = await col.findOne({ userId })
    const challenge = cred?.pendingWebAuthnChallenge ? String(cred.pendingWebAuthnChallenge) : ""
    const exp = cred?.pendingChallengeExpiresAt ? new Date(cred.pendingChallengeExpiresAt).getTime() : 0
    if (!challenge || exp <= Date.now()) {
      return NextResponse.json({ error: "Registration challenge expired. Please restart passkey setup." }, { status: 400 })
    }

    const verification = await verifyPasskeyRegistration({
      response: parsed.data.response,
      expectedChallenge: challenge,
    })
    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json({ error: "Passkey verification failed." }, { status: 400 })
    }

    const info = verification.registrationInfo
    const passkeyEntry = {
      id: info.credential.id,
      publicKeyB64: Buffer.from(info.credential.publicKey).toString("base64"),
      counter: info.credential.counter,
      label: parsed.data.label || "Passkey",
      createdAt: now,
    }

    await col.updateOne(
      { userId },
      {
        $push: { passkeys: passkeyEntry } as any,
        $unset: { pendingWebAuthnChallenge: "", pendingChallengeExpiresAt: "" },
        $set: { updatedAt: now },
      },
    )

    await recordSecurityEvent({
      userId,
      actorRole: String(user.role ?? "user"),
      eventType: "passkey_registered",
      severity: "informational",
      summary: `Registered WebAuthn passkey "${passkeyEntry.label}".`,
    })

    return NextResponse.json({ success: true, id: passkeyEntry.id, label: passkeyEntry.label }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("auth-passkeys-post", err)
    return NextResponse.json({ error: "Failed to process passkey request." }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    const id = String(raw?.id ?? new URL(request.url).searchParams.get("id") ?? "").trim()
    if (!id) return NextResponse.json({ error: "Passkey id is required." }, { status: 400 })
    if (!isDatabaseAvailable()) return NextResponse.json({ error: "Database temporarily unavailable." }, { status: 503 })
    const db = await getDatabase()
    await db.collection(TRUST_SAFETY_COLLECTIONS.mfaCredentials).updateOne(
      { userId },
      { $pull: { passkeys: { id } } as any, $set: { updatedAt: new Date() } },
    )
    await recordSecurityEvent({
      userId,
      actorRole: String(user.role ?? "user"),
      eventType: "passkey_removed",
      severity: "low",
      summary: "Removed a registered WebAuthn passkey.",
    })
    return NextResponse.json({ success: true }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("auth-passkeys-delete", err)
    return NextResponse.json({ error: "Failed to remove passkey." }, { status: 500 })
  }
}
