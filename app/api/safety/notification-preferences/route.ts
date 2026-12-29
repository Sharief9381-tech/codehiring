/**
 * Phase 21 — User Notification Preferences API.
 * GET / PATCH /api/safety/notification-preferences
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { PRIVATE_NO_STORE_HEADERS } from "@/backend/lib/db-security"
import { TRUST_SAFETY_COLLECTIONS } from "@/backend/lib/trust-safety-collections"
import { safeLogError } from "@/backend/lib/token-security"

const PrefsSchema = z.object({
  messages: z.boolean().optional(),
  connectionRequests: z.boolean().optional(),
  interviewInvitations: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
  marketingCommunications: z.boolean().optional(),
})

const DEFAULTS = {
  messages: true,
  connectionRequests: true,
  interviewInvitations: true,
  securityAlerts: true,
  marketingCommunications: false,
}

export async function GET() {
  const { userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ preferences: DEFAULTS }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const doc = await db.collection(TRUST_SAFETY_COLLECTIONS.notificationPreferences).findOne(
      { userId },
      { projection: { _id: 0, messages: 1, connectionRequests: 1, interviewInvitations: 1, securityAlerts: 1, marketingCommunications: 1 } },
    )
    return NextResponse.json({ preferences: { ...DEFAULTS, ...(doc ?? {}) } }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("notif-prefs-get", err)
    return NextResponse.json({ error: "Failed to load notification preferences." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { userId, response } = await requireAuth()
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    const parsed = PrefsSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preference values." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }
    const db = await getDatabase()
    const now = new Date()
    await db.collection(TRUST_SAFETY_COLLECTIONS.notificationPreferences).updateOne(
      { userId },
      { $set: { ...parsed.data, updatedAt: now }, $setOnInsert: { userId, createdAt: now } },
      { upsert: true },
    )
    return NextResponse.json({ success: true, updated: parsed.data }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("notif-prefs-patch", err)
    return NextResponse.json({ error: "Failed to save notification preferences." }, { status: 500 })
  }
}
