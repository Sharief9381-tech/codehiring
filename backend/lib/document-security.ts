/**
 * Phase 36 — Document Storage Categories, Size Policies & Short-Lived Signed Links.
 * Pure Node module (zero Next.js / MongoDB imports) — directly unit-testable.
 *
 * Sensitive documents must NEVER be exposed through permanent public URLs.
 * Malware scan status is explicitly "not_scanned" unless MALWARE_SCANNER_URL is configured.
 */
import crypto from "crypto"

export type DocumentCategory =
  | "resume"
  | "certificate"
  | "profile_image"
  | "college_verification"
  | "company_verification"
  | "offer_letter"

export interface DocumentPolicy {
  maxBytes: number
  allowedExts: ReadonlyArray<string>
  defaultRetentionDays: number
  privateOnly: boolean
}

export const DOCUMENT_POLICIES: Readonly<Record<DocumentCategory, DocumentPolicy>> = {
  resume:               { maxBytes: 5 * 1024 * 1024,  allowedExts: ["pdf", "doc", "docx", "txt"], defaultRetentionDays: 730, privateOnly: true },
  certificate:          { maxBytes: 5 * 1024 * 1024,  allowedExts: ["pdf", "png", "jpg", "jpeg"], defaultRetentionDays: 1095, privateOnly: true },
  profile_image:        { maxBytes: 2 * 1024 * 1024,  allowedExts: ["png", "jpg", "jpeg", "webp"], defaultRetentionDays: 730, privateOnly: false },
  college_verification: { maxBytes: 10 * 1024 * 1024, allowedExts: ["pdf", "png", "jpg", "jpeg"], defaultRetentionDays: 1825, privateOnly: true },
  company_verification: { maxBytes: 10 * 1024 * 1024, allowedExts: ["pdf", "png", "jpg", "jpeg"], defaultRetentionDays: 1825, privateOnly: true },
  offer_letter:         { maxBytes: 5 * 1024 * 1024,  allowedExts: ["pdf"],                       defaultRetentionDays: 1825, privateOnly: true },
}

export function validateDocumentMetadata(params: {
  category: DocumentCategory
  fileName: string
  sizeBytes: number
}): { valid: boolean; reason?: string } {
  const policy = DOCUMENT_POLICIES[params.category]
  if (!policy) return { valid: false, reason: "Unsupported document category." }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { valid: false, reason: "Document appears empty." }
  }
  if (params.sizeBytes > policy.maxBytes) {
    return {
      valid: false,
      reason: `Document exceeds maximum size of ${Math.round(policy.maxBytes / (1024 * 1024))} MB.`,
    }
  }
  const ext = String(params.fileName ?? "").split(".").pop()?.toLowerCase() ?? ""
  if (!policy.allowedExts.includes(ext)) {
    return {
      valid: false,
      reason: `File type ".${ext || "unknown"}" is not permitted for ${params.category}. Allowed: ${policy.allowedExts.join(", ")}.`,
    }
  }
  return { valid: true }
}

/**
 * Generates a short-lived HMAC-SHA256 signed download token bound to document ID + viewer ID + expiry.
 */
export function createSignedDownloadToken(params: {
  documentId: string
  viewerId: string
  ttlSeconds?: number
  secret: string
  nowMs?: number
}): string {
  const ttl = Math.min(900, Math.max(30, params.ttlSeconds ?? 300)) // 30s..15m, default 5m
  const exp = Math.floor((params.nowMs ?? Date.now()) / 1000) + ttl
  const payload = `${params.documentId}.${params.viewerId}.${exp}`
  const sig = crypto.createHmac("sha256", params.secret).update(payload, "utf8").digest("base64url")
  return `${payload}.${sig}`
}

export function verifySignedDownloadToken(params: {
  token: string
  expectedDocumentId: string
  expectedViewerId: string
  secret: string
  nowMs?: number
}): { valid: boolean; reason?: string } {
  const parts = String(params.token ?? "").split(".")
  if (parts.length !== 4) return { valid: false, reason: "Malformed token." }
  const [docId, viewerId, expStr, sig] = parts
  if (docId !== params.expectedDocumentId || viewerId !== params.expectedViewerId) {
    return { valid: false, reason: "Token does not match document or viewer." }
  }
  const exp = Number(expStr)
  const nowSec = Math.floor((params.nowMs ?? Date.now()) / 1000)
  if (!Number.isInteger(exp) || exp <= nowSec) {
    return { valid: false, reason: "Download link has expired." }
  }
  const payload = `${docId}.${viewerId}.${expStr}`
  const expectedSig = crypto.createHmac("sha256", params.secret).update(payload, "utf8").digest("base64url")
  try {
    const a = Buffer.from(sig, "utf8")
    const b = Buffer.from(expectedSig, "utf8")
    return a.length === b.length && crypto.timingSafeEqual(a, b)
      ? { valid: true }
      : { valid: false, reason: "Invalid token signature." }
  } catch {
    return { valid: false, reason: "Invalid token signature." }
  }
}
