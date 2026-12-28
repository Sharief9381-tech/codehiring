/**
 * Reusable encryption-at-rest wrapper for recoverable integration credentials
 * and OAuth tokens (AES-256-GCM envelopes via `./field-crypto`).
 *
 * NOTE: Passwords, OTPs, and verification/reset tokens MUST remain one-way HASHED
 * (bcrypt / SHA-256), never encrypted with this helper.
 *
 * Never silently falls back to plaintext storage when encryption keys are missing.
 */
import {
  encryptSensitiveField,
  decryptSensitiveField,
  isEncryptedEnvelope,
  rotateEncryptedField,
} from "./field-crypto"

export const RECOVERABLE_SECRET_KEYS = [
  "accessToken",
  "refreshToken",
  "oauthToken",
  "webhookSecret",
  "clientSecret",
  "integrationToken",
] as const

export function encryptRecoverableSecrets<T extends Record<string, any>>(
  doc: T,
  env: NodeJS.ProcessEnv = process.env,
): T {
  const out: Record<string, any> = { ...doc }
  for (const key of RECOVERABLE_SECRET_KEYS) {
    const val = out[key]
    if (typeof val === "string" && val.length > 0 && !isEncryptedEnvelope(val)) {
      out[key] = encryptSensitiveField(val, env)
    }
  }
  return out as T
}

export function decryptRecoverableSecret(
  value: unknown,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  if (typeof value !== "string" || !value) return null
  if (!isEncryptedEnvelope(value)) {
    throw new Error("Refusing to read unencrypted recoverable secret.")
  }
  return decryptSensitiveField(value, env)
}

export function stripRecoverableSecrets<T extends Record<string, any>>(doc: T): T {
  const out: Record<string, any> = { ...doc }
  for (const key of RECOVERABLE_SECRET_KEYS) {
    if (key in out) delete out[key]
  }
  return out as T
}

export { isEncryptedEnvelope, rotateEncryptedField }
