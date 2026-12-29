/**
 * Help & Support Tickets API (Founder Contact Protection).
 * GET  /api/support/tickets — caller's own tickets (admin sees all)
 * POST /api/support/tickets — submit support ticket (TKT-YYYYMMDD-XXXXXXXX), 5/day limit
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { assertNoMongoOperators, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getSpamLimitRule } from "@/backend/lib/anti-spam"
import {
  SUPPORT_CATEGORIES,
  TRUST_SAFETY_COLLECTIONS,
  generateReferenceId,
} from "@/backend/lib/trust-safety-collections"
import { safeLogError } from "@/backend/lib/token-security"

const TicketSchema = z.object({
  category: z.enum(SUPPORT_CATEGORIES),
  subject: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(3000),
})

export async function GET() {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ tickets: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const isAdmin = user.role === "admin" || user.role === "super_admin"
    const tickets = await db
      .collection(TRUST_SAFETY_COLLECTIONS.supportTickets)
      .find(isAdmin ? {} : { userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray()
    return NextResponse.json({ tickets }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("support-tickets-get", err)
    return NextResponse.json({ error: "Failed to load support tickets." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response
  const rule = getSpamLimitRule("support_ticket")
  const rl = await rateLimitDistributed(`ticket:${userId}`, "support-ticket", rule.limit, rule.windowMs, { failClosed: true })
  if (!rl.allowed) {
    return NextResponse.json(
      { error: rl.unavailable ? "Service temporarily unavailable." : `Daily support ticket limit (${rule.limit}/day) reached.` },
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
      if (e instanceof UnsafeQueryError) return NextResponse.json({ error: "Invalid request." }, { status: 400 })
      throw e
    }
    const parsed = TicketSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid ticket data." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }
    const db = await getDatabase()
    const now = new Date()
    const ticketRef = generateReferenceId("TKT")
    await db.collection(TRUST_SAFETY_COLLECTIONS.supportTickets).insertOne({
      ticketRef,
      userId,
      userRole: String(user.role ?? "user"),
      category: parsed.data.category,
      subject: parsed.data.subject,
      description: parsed.data.description,
      status: "open",
      createdAt: now,
      updatedAt: now,
    })
    return NextResponse.json({ success: true, ticketRef, status: "open" }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("support-tickets-post", err)
    return NextResponse.json({ error: "Failed to create support ticket." }, { status: 500 })
  }
}
