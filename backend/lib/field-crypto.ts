/**
 * Field-level AES-256-GCM authenticated encryption for sensitive stored credentials
 * and integration tokens (e.g., OAuth access tokens, webhook secrets).
 *
 * Keys MUST be supplied via environment variables OUTSIDE MongoDB:
 *   - `DATA_ENCRYPTION_KEY`: 32-byte key (64 hex chars or 44-char base64)
 *   - OR `DATA_ENCRYPTION_KEYS`: JSON map `{"v1":"<key>","v2":"<key>"}` + `DATA_ENCRYPTION_ACTIVE_KEY_ID`
 *
 * Envelope format: `enc:v1:<keyId>:<iv_b64>:<authTag_b64>:<ciphertext_b64>`
 */
import crypto from "crypto"

const ENVELOPE_PREFIX = "enc:v1:"

interface KeyRing {
  activeKeyId: string
  keys: Map<string, Buffer>
}

function decodeKey(raw: string): Buffer | null {
  const trimmed = raw.trim()
  if (/^[a-f0-9]{64}$/i.test(trimmed)) {
    return Buffer.from(trimmed, "hex")
  }
  try {
    const buf = Buffer.from(trimmed, "base64")
    return buf.length === 32 ? buf : null
  } catch {
    return null
  }
}

export function loadEncryptionKeyRing(env: NodeJS.ProcessEnv = process.env): KeyRing | null {
  const keys = new Map<string, Buffer>()
  if (env.DATA_ENCRYPTION_KEYS) {
    try {
      const parsed = JSON.parse(env.DATA_ENCRYPTION_KEYS) as Record<string, string>
      for (const [kid, raw] of Object.entries(parsed)) {
        const buf = typeof raw === "string" ? decodeKey(raw) : null
        if (buf && /^[a-zA-Z0-9_-]{1,24}$/.test(kid)) {
          keys.set(kid, buf)
        }
      }
    } catch {
      return null
    }
    const activeKeyId = (env.DATA_ENCRYPTION_ACTIVE_KEY_ID || "").trim()
    if (activeKeyId && keys.has(activeKeyId)) {
      return { activeKeyId, keys }
    }
    const first = keys.keys().next().value
    return first ? { activeKeyId: first, keys } : null
  }

  if (env.DATA_ENCRYPTION_KEY) {
    const buf = decodeKey(env.DATA_ENCRYPTION_KEY)
    if (!buf) return null
    keys.set("k1", buf)
    return { activeKeyId: "k1", keys }
  }
  return null
}

export function isEncryptedEnvelope(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(ENVELOPE_PREFIX)
}

export function encryptSensitiveField(
  plaintext: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const ring = loadEncryptionKeyRing(env)
  if (!ring) {
    throw new Error("DATA_ENCRYPTION_KEY is not configured or invalid (requires 32-byte hex/base64 key).")
  }
  const key = ring.keys.get(ring.activeKeyId)!
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv)
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${ENVELOPE_PREFIX}${ring.activeKeyId}:${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`
}

export function decryptSensitiveField(
  envelope: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!isEncryptedEnvelope(envelope)) {
    throw new Error("Value is not a valid encrypted envelope.")
  }
  const ring = loadEncryptionKeyRing(env)
  if (!ring) {
    throw new Error("DATA_ENCRYPTION_KEY is not configured.")
  }
  const parts = envelope.slice(ENVELOPE_PREFIX.length).split(":")
  if (parts.length !== 4) {
    throw new Error("Malformed encrypted envelope.")
  }
  const [kid, ivB64, tagB64, ctB64] = parts
  const key = ring.keys.get(kid)
  if (!key) {
    throw new Error(`Encryption key "${kid}" is not present in keyring.`)
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"))
  decipher.setAuthTag(Buffer.from(tagB64, "base64"))
  const pt = Buffer.concat([
    decipher.update(Buffer.from(ctB64, "base64")),
    decipher.final(),
  ])
  return pt.toString("utf8")
}

/**
 * Rotates an encrypted envelope to the current active key ID in the keyring.
 */
export function rotateEncryptedField(
  envelope: string,
  env: NodeJS.ProcessEnv = process.env,
): { envelope: string; rotated: boolean; keyId: string } {
  const ring = loadEncryptionKeyRing(env)
  if (!ring) {
    throw new Error("DATA_ENCRYPTION_KEY is not configured.")
  }
  const currentKid = envelope.slice(ENVELOPE_PREFIX.length).split(":")[0]
  if (currentKid === ring.activeKeyId) {
    return { envelope, rotated: false, keyId: ring.activeKeyId }
  }
  const plaintext = decryptSensitiveField(envelope, env)
  return {
    envelope: encryptSensitiveField(plaintext, env),
    rotated: true,
    keyId: ring.activeKeyId,
  }
}
