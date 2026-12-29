/**
 * Phase 21 — Secure In-Platform Messaging API.
 * Enforces blocks, messaging restrictions, anti-spam limits (20 new conversations/day,
 * 10 messages/min/conversation), duplicate fingerprint detection, recruitment scam warnings,
 * and embedded contact-info warnings.
 *
 * NOTE: Messages are protected in transit (TLS) and in access-controlled MongoDB storage.
 * This service does NOT claim end-to-end encryption.
 */
import { NextResponse } from "next/server"
import { z } from "zod"
import { requireAuth } from "@/backend/lib/auth-guards"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { assertNoMongoOperators, PRIVATE_NO_STORE_HEADERS, UnsafeQueryError } from "@/backend/lib/db-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import {
  computeMessageFingerprint,
  containsEmbeddedContactInfo,
  getSpamLimitRule,
  inspectMessageLinks,
} from "@/backend/lib/anti-spam"
import { evaluateRecruitmentSafety } from "@/backend/lib/recruitment-safety"
import { TRUST_SAFETY_COLLECTIONS, generateReferenceId } from "@/backend/lib/trust-safety-collections"
import { getUserModerationRestriction, isBlockedBetween, recordSecurityEvent } from "@/backend/lib/trust-safety-db"
import { safeLogError } from "@/backend/lib/token-security"

const SendMessageSchema = z.object({
  conversationId: z.string().trim().min(1).max(80).optional(),
  recipientId: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1, "Message cannot be empty.").max(2500),
})

const UpdateConvSchema = z.object({
  conversationId: z.string().trim().min(1).max(80),
  action: z.enum(["accept", "reject", "archive", "unarchive", "mute", "unmute", "mark_read"]),
})

export async function GET(request: Request) {
  const { userId, response } = await requireAuth()
  if (response) return response
  if (!isDatabaseAvailable()) {
    return NextResponse.json({ conversations: [], messages: [] }, { headers: PRIVATE_NO_STORE_HEADERS })
  }
  try {
    const db = await getDatabase()
    const { searchParams } = new URL(request.url)
    const conversationId = searchParams.get("conversationId")?.trim()
    const q = searchParams.get("q")?.trim().slice(0, 80)

    if (conversationId) {
      const conv = await db
        .collection(TRUST_SAFETY_COLLECTIONS.conversations)
        .findOne({ conversationId, participants: userId })
      if (!conv) return NextResponse.json({ error: "Conversation not found." }, { status: 404 })
      const msgQuery: Record<string, unknown> = { conversationId }
      if (q) msgQuery.body = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }
      const messages = await db
        .collection(TRUST_SAFETY_COLLECTIONS.messages)
        .find(msgQuery, { projection: { _id: 0 } })
        .sort({ createdAt: 1 })
        .limit(200)
        .toArray()
      return NextResponse.json({ conversation: conv, messages }, { headers: PRIVATE_NO_STORE_HEADERS })
    }

    const conversations = await db
      .collection(TRUST_SAFETY_COLLECTIONS.conversations)
      .find(
        { participants: userId },
        { projection: { _id: 0 } },
      )
      .sort({ updatedAt: -1 })
      .limit(100)
      .toArray()
    return NextResponse.json({ conversations }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-messages-get", err)
    return NextResponse.json({ error: "Failed to load messages." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const { user, userId, response } = await requireAuth()
  if (response) return response

  const restriction = await getUserModerationRestriction(userId)
  if (restriction.suspended || restriction.restrictedMessaging) {
    return NextResponse.json(
      { error: "Messaging is currently restricted on your account pending moderation review." },
      { status: 403 },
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
    const parsed = SendMessageSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid message." }, { status: 400 })
    }
    const { recipientId, body } = parsed.data
    if (recipientId === userId) {
      return NextResponse.json({ error: "You cannot message yourself." }, { status: 400 })
    }
    if (await isBlockedBetween(userId, recipientId)) {
      return NextResponse.json({ error: "Messaging is unavailable with this user." }, { status: 403 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }

    const db = await getDatabase()
    const now = new Date()

    // Locate or create conversation
    let conversationId = parsed.data.conversationId
    const conv = conversationId
      ? await db.collection(TRUST_SAFETY_COLLECTIONS.conversations).findOne({ conversationId, participants: userId })
      : await db.collection(TRUST_SAFETY_COLLECTIONS.conversations).findOne({
          participants: { $all: [userId, recipientId], $size: 2 },
        })

    if (!conv) {
      const convRule = getSpamLimitRule("new_conversation")
      const convRl = await rateLimitDistributed(`newconv:${userId}`, "new-conversation", convRule.limit, convRule.windowMs, { failClosed: true })
      if (!convRl.allowed) {
        return NextResponse.json(
          { error: `Daily limit of ${convRule.limit} new conversations reached.` },
          { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((convRl.resetAt - Date.now()) / 1000))) } },
        )
      }
      conversationId = generateReferenceId("CNV")
      const newConv = {
        conversationId,
        participants: [userId, recipientId],
        initiatedBy: userId,
        requestStatus: "pending",
        archivedBy: [] as string[],
        mutedBy: [] as string[],
        unreadCounts: { [recipientId]: 0, [userId]: 0 },
        lastMessageAt: now,
        createdAt: now,
        updatedAt: now,
      }
      await db.collection(TRUST_SAFETY_COLLECTIONS.conversations).insertOne(newConv)
    } else {
      conversationId = String(conv.conversationId)
      if (conv.requestStatus === "rejected") {
        return NextResponse.json({ error: "This message request was declined." }, { status: 403 })
      }
    }

    // Per-conversation rate limit (10 messages/min)
    const msgRule = getSpamLimitRule("message_per_conversation")
    const msgRl = await rateLimitDistributed(`msg:${userId}:${conversationId}`, "msg-conv", msgRule.limit, msgRule.windowMs, { failClosed: true })
    if (!msgRl.allowed) {
      return NextResponse.json(
        { error: "Sending too fast. Please wait a moment before sending another message." },
        { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((msgRl.resetAt - Date.now()) / 1000))) } },
      )
    }

    // Duplicate message fingerprint check (5-minute window)
    const fingerprint = computeMessageFingerprint(userId, body)
    const dupCol = db.collection(TRUST_SAFETY_COLLECTIONS.spamFingerprints)
    const existingDup = await dupCol.findOne({ fingerprint })
    if (existingDup) {
      return NextResponse.json({ error: "Duplicate message detected. Avoid sending identical repeated messages." }, { status: 429, headers: { "Retry-After": "30" } })
    }
    await dupCol.insertOne({ fingerprint, userId, expiresAt: new Date(now.getTime() + 5 * 60 * 1000) }).catch(() => {})

    // Safety, link, and unconsented contact info inspection
    const safety = evaluateRecruitmentSafety(body)
    const linkInfo = inspectMessageLinks(body)
    const contactInfo = containsEmbeddedContactInfo(body)
    const warnings: string[] = []
    if (safety.warningText) warnings.push(safety.warningText)
    if (linkInfo.hasShortenedOrExternalChatLink) {
      warnings.push("External chat or shortened link detected. Verify the sender before clicking.")
    }
    if (contactInfo.hasEmail || contactInfo.hasPhone) {
      warnings.push("Contact details detected inside message. Use Privacy & Communication controls for consented sharing.")
    }

    const message = {
      conversationId,
      senderId: userId,
      senderRole: String(user.role ?? "user"),
      body,
      moderationOutcome: safety.outcome,
      warnings,
      createdAt: now,
    }
    await db.collection(TRUST_SAFETY_COLLECTIONS.messages).insertOne(message)
    await db.collection(TRUST_SAFETY_COLLECTIONS.conversations).updateOne(
      { conversationId },
      {
        $set: { lastMessagePreview: body.slice(0, 120), lastMessageAt: now, updatedAt: now },
        $inc: { [`unreadCounts.${recipientId}`]: 1 },
      },
    )

    if (safety.requiresManualReview) {
      await recordSecurityEvent({
        userId,
        actorRole: String(user.role ?? "user"),
        eventType: "suspicious_message_flagged",
        severity: "high",
        summary: `Message in ${conversationId} flagged for recruitment safety review.`,
        createAlert: true,
      })
    }

    return NextResponse.json(
      { success: true, conversationId, message, warnings },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS },
    )
  } catch (err) {
    safeLogError("safety-messages-post", err)
    return NextResponse.json({ error: "Failed to send message." }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const { userId, response } = await requireAuth()
  if (response) return response
  try {
    const raw = await request.json().catch(() => ({}))
    const parsed = UpdateConvSchema.safeParse(raw)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.errors[0]?.message ?? "Invalid action." }, { status: 400 })
    }
    if (!isDatabaseAvailable()) {
      return NextResponse.json({ error: "Service temporarily unavailable." }, { status: 503 })
    }
    const db = await getDatabase()
    const { conversationId, action } = parsed.data
    const now = new Date()

    let update: Record<string, unknown> = { $set: { updatedAt: now } }
    if (action === "accept") update = { $set: { requestStatus: "accepted", updatedAt: now } }
    else if (action === "reject") update = { $set: { requestStatus: "rejected", updatedAt: now } }
    else if (action === "archive") update = { $addToSet: { archivedBy: userId }, $set: { updatedAt: now } }
    else if (action === "unarchive") update = { $pull: { archivedBy: userId }, $set: { updatedAt: now } }
    else if (action === "mute") update = { $addToSet: { mutedBy: userId }, $set: { updatedAt: now } }
    else if (action === "unmute") update = { $pull: { mutedBy: userId }, $set: { updatedAt: now } }
    else if (action === "mark_read") update = { $set: { [`unreadCounts.${userId}`]: 0, updatedAt: now } }

    const res = await db
      .collection(TRUST_SAFETY_COLLECTIONS.conversations)
      .updateOne({ conversationId, participants: userId }, update)
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 })
    }
    return NextResponse.json({ success: true, action }, { headers: PRIVATE_NO_STORE_HEADERS })
  } catch (err) {
    safeLogError("safety-messages-patch", err)
    return NextResponse.json({ error: "Failed to update conversation." }, { status: 500 })
  }
}
