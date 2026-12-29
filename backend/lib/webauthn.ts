/**
 * Phase 35 — Standards-based WebAuthn / Passkeys Configuration Helper.
 * Pure Node config resolver + server wrapper around `@simplewebauthn/server`.
 * Uses domain-specific env vars with safe derivation from NEXTAUTH_URL.
 */

export interface WebAuthnConfig {
  rpName: string
  rpID: string
  expectedOrigin: string
}

export function resolveWebAuthnConfig(env: NodeJS.ProcessEnv = process.env): WebAuthnConfig {
  const fallbackOrigin =
    env.NEXTAUTH_URL?.trim() ||
    (env.VERCEL_URL?.trim() ? `https://${env.VERCEL_URL.trim()}` : "http://localhost:3000")
  const expectedOrigin = (env.WEBAUTHN_ORIGIN?.trim() || fallbackOrigin).replace(/\/+$/, "")

  let rpID = env.WEBAUTHN_RP_ID?.trim() || ""
  if (!rpID) {
    try {
      rpID = new URL(expectedOrigin).hostname
    } catch {
      rpID = "localhost"
    }
  }

  return {
    rpName: env.WEBAUTHN_RP_NAME?.trim() || "CodeHiring",
    rpID,
    expectedOrigin,
  }
}

export async function createPasskeyRegistrationOptions(params: {
  userId: string
  userEmail: string
  userName?: string
  existingCredentialIds?: string[]
  env?: NodeJS.ProcessEnv
}) {
  const { generateRegistrationOptions } = await import("@simplewebauthn/server")
  const cfg = resolveWebAuthnConfig(params.env)
  return generateRegistrationOptions({
    rpName: cfg.rpName,
    rpID: cfg.rpID,
    userName: params.userEmail,
    userDisplayName: params.userName || params.userEmail,
    attestationType: "none",
    excludeCredentials: (params.existingCredentialIds ?? []).map((id) => ({ id })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  })
}

export async function verifyPasskeyRegistration(params: {
  response: any
  expectedChallenge: string
  env?: NodeJS.ProcessEnv
}) {
  const { verifyRegistrationResponse } = await import("@simplewebauthn/server")
  const cfg = resolveWebAuthnConfig(params.env)
  return verifyRegistrationResponse({
    response: params.response,
    expectedChallenge: params.expectedChallenge,
    expectedOrigin: cfg.expectedOrigin,
    expectedRPID: cfg.rpID,
    requireUserVerification: false,
  })
}
