/**
 * Phase 7 File Upload & Document Signature Validation Utility.
 * Pure Node helper (zero Next.js or MongoDB imports) — directly unit-testable.
 *
 * Validates magic-byte file signatures (NOT just file extensions or client MIME types),
 * generates server-controlled storage keys, sanitizes display filenames, and NEVER
 * marks files as malware-scanned when no scanning service is configured.
 */
import crypto from "crypto"

export const PERMITTED_DOCUMENT_EXTS = ["pdf", "doc", "docx", "txt"] as const
export type PermittedDocExt = (typeof PERMITTED_DOCUMENT_EXTS)[number]

export const DOCUMENT_MIME_MAP: Readonly<Record<PermittedDocExt, string>> = {
  pdf:  "application/pdf",
  doc:  "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt:  "text/plain",
}

export const MAX_RESUME_BYTES = 5 * 1024 * 1024 // 5 MB

export function sanitizeDisplayFilename(raw: string, fallback = "document.pdf"): string {
  const base = String(raw ?? "")
    .split(/[\\/]/)
    .pop() ?? ""
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120)
  return cleaned && cleaned !== "." && cleaned !== ".." ? cleaned : fallback
}

export function generateServerStorageKey(ext: string): string {
  const safeExt = PERMITTED_DOCUMENT_EXTS.includes(ext as PermittedDocExt) ? ext : "bin"
  return `${Date.now()}-${crypto.randomUUID()}.${safeExt}`
}

/**
 * Verifies actual file header magic bytes match the claimed extension.
 */
export function verifyFileMagicBytes(buffer: Buffer, ext: string): { valid: boolean; reason?: string } {
  if (!buffer || buffer.length === 0) {
    return { valid: false, reason: "File is empty." }
  }
  const e = ext.toLowerCase()
  if (e === "pdf") {
    // %PDF- (25 50 44 46 2D)
    const ok = buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-"
    return ok ? { valid: true } : { valid: false, reason: "File content does not match a valid PDF signature." }
  }
  if (e === "doc") {
    // OLE2 compound document: D0 CF 11 E0 A1 B1 1A E1
    const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
    const ok = buffer.length >= 8 && sig.every((byte, i) => buffer[i] === byte)
    return ok ? { valid: true } : { valid: false, reason: "File content does not match a valid DOC signature." }
  }
  if (e === "docx") {
    // OOXML ZIP archive: 50 4B 03 04
    const ok =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    return ok ? { valid: true } : { valid: false, reason: "File content does not match a valid DOCX archive signature." }
  }
  if (e === "txt") {
    // Reject binary files containing null bytes or Windows/ELF executable headers
    if (buffer.includes(0x00)) {
      return { valid: false, reason: "Binary content is not allowed in text files." }
    }
    const head = buffer.subarray(0, 64).toString("utf8").trimStart().toLowerCase()
    if (head.startsWith("<script") || head.startsWith("<!doctype html") || head.startsWith("<html")) {
      return { valid: false, reason: "Active HTML/script content is not permitted in text uploads." }
    }
    return { valid: true }
  }
  return { valid: false, reason: "Unsupported file format." }
}

/**
 * Returns explicit scan status — NEVER reports "clean" when no antivirus service is configured.
 */
export function getMalwareScanStatus(env: NodeJS.ProcessEnv = process.env): "not_scanned" | "pending_external_scan" {
  return env.MALWARE_SCANNER_URL?.trim() ? "pending_external_scan" : "not_scanned"
}
