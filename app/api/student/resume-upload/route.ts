/**
 * POST /api/student/resume-upload
 * Accepts a PDF, DOC, DOCX, or TXT file (max 5 MB).
 *
 * Limit: each user may upload at most 2 resumes total (across all time).
 * On the second upload the new file replaces `resumeFile` (the active one)
 * and both files are recorded in `resumeFiles[]`.
 * A third upload is rejected with HTTP 429.
 *
 * Stores the file as a base64 data-URI in MongoDB under `resumeFile`.
 * Also maintains `resumeFiles` array for history / limit tracking.
 */
import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import { requireRole } from "@/backend/lib/auth-guards"
import { requireFeatureEnabled } from "@/backend/lib/feature-flags"
import {
  verifyFileMagicBytes,
  sanitizeDisplayFilename,
  generateServerStorageKey,
  getMalwareScanStatus,
} from "@/backend/lib/file-security"
import { safeLogError } from "@/backend/lib/token-security"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { getRateLimitPolicy, buildRetryAfterSeconds } from "@/backend/lib/rate-limit-policy"
import { UserModel } from "@/backend/lib/models/user"
import { getDatabase } from "@/backend/lib/database"

const ALLOWED_EXTS = ["pdf", "doc", "docx", "txt"]
const MIME: Record<string, string> = {
  pdf:  "application/pdf",
  doc:  "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt:  "text/plain",
}
const MAX_BYTES      = 5 * 1024 * 1024  // 5 MB
const MAX_UPLOADS    = 2                // per user, all time

export async function POST(request: Request) {
  try {
    const flagRes = requireFeatureEnabled("file_uploads")
    if (flagRes) return flagRes

    const { user, userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const uploadPolicy = getRateLimitPolicy("file_upload")
    const rl = await rateLimitDistributed(userId, "resume-upload", uploadPolicy.limit, uploadPolicy.windowMs, {
      failClosed: uploadPolicy.failClosed,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: rl.unavailable ? "Service temporarily unavailable." : "Too many uploads. Please wait a minute before trying again." },
        {
          status: rl.unavailable ? 503 : 429,
          headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
        },
      )
    }

    if (!ObjectId.isValid(String((user as any)._id ?? ""))) {
      return NextResponse.json(
        { error: "Sign in with a student account to store resumes on the server.", guestMode: true },
        { status: 400 },
      )
    }

    // Check current upload count directly from DB (source of truth)
    const db      = await getDatabase()
    const dbUser  = await db.collection("users").findOne(
      { _id: (user as any)._id },
      { projection: { resumeFiles: 1 } },
    )
    const existing: any[] = dbUser?.resumeFiles ?? []

    if (existing.length >= MAX_UPLOADS) {
      return NextResponse.json(
        {
          error: `Upload limit reached. Each account may upload at most ${MAX_UPLOADS} resumes. Delete an existing resume to upload a new one.`,
          limitReached: true,
          uploadCount: existing.length,
          maxUploads: MAX_UPLOADS,
        },
        { status: 429 },
      )
    }

    const formData = await request.formData()
    const file     = formData.get("file") as File | null
    if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 })

    const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
    if (!ALLOWED_EXTS.includes(ext)) {
      return NextResponse.json(
        { error: "Only PDF, DOC, DOCX, or TXT files are supported" },
        { status: 400 },
      )
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File too large – max 5 MB" }, { status: 400 })
    }

    const arrayBuffer = await file.arrayBuffer()
    const fileBuf     = Buffer.from(arrayBuffer)
    const sigCheck    = verifyFileMagicBytes(fileBuf, ext)
    if (!sigCheck.valid) {
      return NextResponse.json(
        { error: sigCheck.reason ?? "Invalid file content." },
        { status: 400 },
      )
    }

    const base64      = fileBuf.toString("base64")
    const mimeType    = MIME[ext] ?? "application/octet-stream"
    const dataUri     = `data:${mimeType};base64,${base64}`
    const safeName    = sanitizeDisplayFilename(file.name, `resume.${ext}`)
    const storageKey  = generateServerStorageKey(ext)
    const scanStatus  = getMalwareScanStatus()

    const fileRecord = {
      dataUri,
      fileName:   safeName,
      storageKey,
      scanStatus,
      mimeType,
      uploadedAt: new Date().toISOString(),
      sizeBytes:  fileBuf.byteLength,
    }

    // Push to resumeFiles array and set as the active resumeFile
    await db.collection("users").updateOne(
      { _id: (user as any)._id },
      {
        $set:  { resumeFile: fileRecord, updatedAt: new Date() },
        $push: { resumeFiles: fileRecord } as any,
      },
    )

    return NextResponse.json({
      success:     true,
      fileName:    safeName,
      storageKey,
      scanStatus,
      mimeType,
      sizeBytes:   fileBuf.byteLength,
      uploadCount: existing.length + 1,
      maxUploads:  MAX_UPLOADS,
      uploadsLeft: MAX_UPLOADS - (existing.length + 1),
    })
  } catch (err) {
    safeLogError("resume-upload", err)
    return NextResponse.json(
      { error: "Upload failed. Please try again." },
      { status: 500 },
    )
  }
}

/**
 * DELETE /api/student/resume-upload
 * Removes the active resume AND clears the full history,
 * resetting the upload count to 0.
 */
export async function DELETE() {
  try {
    const flagRes = requireFeatureEnabled("file_uploads")
    if (flagRes) return flagRes

    const { user, userId, response: _authRes } = await requireRole(["student"])
    if (_authRes) return _authRes

    const uploadPolicy = getRateLimitPolicy("file_upload")
    const rl = await rateLimitDistributed(userId, "resume-upload", uploadPolicy.limit, uploadPolicy.windowMs, {
      failClosed: uploadPolicy.failClosed,
    })
    if (!rl.allowed) {
      return NextResponse.json(
        { error: rl.unavailable ? "Service temporarily unavailable." : "Too many uploads. Please wait a minute before trying again." },
        {
          status: rl.unavailable ? 503 : 429,
          headers: rl.unavailable ? undefined : { "Retry-After": buildRetryAfterSeconds(rl.resetAt) },
        },
      )
    }

    if (!ObjectId.isValid(String((user as any)._id ?? ""))) {
      return NextResponse.json({ success: true, guestMode: true })
    }

    const db = await getDatabase()
    await db.collection("users").updateOne(
      { _id: (user as any)._id },
      {
        $unset: { resumeFile: "" },
        $set:   { resumeFiles: [], updatedAt: new Date() },
      },
    )

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json({ error: "Failed to remove file" }, { status: 500 })
  }
}
