"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ShieldCheck, KeyRound, Laptop, LogOut, ArrowLeft, AlertTriangle, CheckCircle2, Fingerprint, Trash2 } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

interface PasskeyItem {
  id: string
  label: string
  createdAt: string | null
}

function base64UrlToUint8Array(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ""
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

interface SessionItem {
  sessionId: string
  isCurrent: boolean
  userAgent: string
  createdAt: string | null
  lastSeenAt: string | null
}

interface SecurityEventItem {
  eventType: string
  severity: string
  summary: string
  createdAt: string
}

export default function AccountSecurityPage() {
  const [mfaEnabled, setMfaEnabled] = useState(false)
  const [mfaRequired, setMfaRequired] = useState(false)
  const [recoveryRemaining, setRecoveryRemaining] = useState(0)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [events, setEvents] = useState<SecurityEventItem[]>([])
  const [lastPasswordChange, setLastPasswordChange] = useState<string | null>(null)
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([])
  const [passkeyRpId, setPasskeyRpId] = useState<string>("")
  const [passkeyLabel, setPasskeyLabel] = useState("")
  const [passkeyBusy, setPasskeyBusy] = useState(false)
  const [removePasskeyId, setRemovePasskeyId] = useState<string | null>(null)
  const [passkeyError, setPasskeyError] = useState("")
  const [passkeyMessage, setPasskeyMessage] = useState("")
  const [enrollData, setEnrollData] = useState<{ otpauthUrl: string; manualKey: string } | null>(null)
  const [code, setCode] = useState("")
  const [disablePw, setDisablePw] = useState("")
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)

  const applySecurityPayload = (d: Record<string, unknown>, pk?: Record<string, unknown>) => {
    setMfaEnabled(Boolean(d.mfaEnabled))
    setMfaRequired(Boolean(d.mfaRequired))
    setRecoveryRemaining(Number(d.recoveryCodesRemaining ?? 0))
    setSessions(Array.isArray(d.sessions) ? (d.sessions as SessionItem[]) : [])
    setEvents(Array.isArray(d.recentEvents) ? (d.recentEvents as SecurityEventItem[]) : [])
    setLastPasswordChange(typeof d.lastPasswordChange === "string" ? d.lastPasswordChange : null)
    if (pk) {
      setPasskeys(Array.isArray(pk.passkeys) ? (pk.passkeys as PasskeyItem[]) : [])
      setPasskeyRpId(typeof pk.rpID === "string" ? pk.rpID : "")
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [res, pkRes] = await Promise.all([
        fetch("/api/auth/mfa"),
        fetch("/api/auth/passkeys"),
      ])
      if (res.ok) {
        const d = await res.json()
        const pk = pkRes.ok ? await pkRes.json() : undefined
        applySecurityPayload(d, pk)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([fetch("/api/auth/mfa"), fetch("/api/auth/passkeys")])
      .then(async ([res, pkRes]) => {
        if (!active || !res.ok) return
        const d = await res.json()
        const pk = pkRes.ok ? await pkRes.json() : undefined
        if (active) applySecurityPayload(d, pk)
      })
      .catch(() => {
        if (active) setError("Could not load security settings. Please try again.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const postAction = async (payload: Record<string, unknown>) => {
    setError("")
    setMessage("")
    const res = await fetch("/api/auth/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error || "Action failed.")
      return null
    }
    return data
  }

  const startEnroll = async () => {
    const data = await postAction({ action: "enroll" })
    if (data?.manualKey) {
      setEnrollData({ otpauthUrl: data.otpauthUrl, manualKey: data.manualKey })
    }
  }

  const confirmEnroll = async () => {
    const data = await postAction({ action: "confirm", code })
    if (data?.success) {
      setEnrollData(null)
      setCode("")
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : [])
      setMessage("Authenticator MFA enabled. Save your one-time recovery codes securely.")
      void load()
    }
  }

  const disableMfa = async () => {
    const data = await postAction({ action: "disable", password: disablePw })
    if (data?.success) {
      setDisablePw("")
      setRecoveryCodes([])
      setMessage("MFA has been disabled.")
      void load()
    }
  }

  const revokeSession = async (sessionId: string) => {
    const data = await postAction({ action: "revoke_session", sessionId })
    if (data?.success) {
      setMessage("Session signed out.")
      void load()
    }
  }

  const revokeOthers = async () => {
    const data = await postAction({ action: "revoke_other_sessions" })
    if (data?.success) {
      setMessage(`Signed out ${data.revokedCount ?? 0} other session(s).`)
      void load()
    }
  }

  const registerPasskey = async () => {
    setPasskeyError("")
    setPasskeyMessage("")
    if (typeof window === "undefined" || !("PublicKeyCredential" in window) || !navigator.credentials?.create) {
      setPasskeyError("Passkeys (WebAuthn) are not supported in this browser or context. Use HTTPS or a compatible browser.")
      return
    }
    setPasskeyBusy(true)
    try {
      const beginRes = await fetch("/api/auth/passkeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "begin_register" }),
      })
      const beginData = await beginRes.json().catch(() => ({}))
      if (!beginRes.ok || !beginData?.options) {
        setPasskeyError(beginData.error || "Could not start passkey registration.")
        return
      }
      const opts = beginData.options
      const publicKey: PublicKeyCredentialCreationOptions = {
        ...opts,
        challenge: base64UrlToUint8Array(String(opts.challenge)),
        user: {
          ...opts.user,
          id: base64UrlToUint8Array(String(opts.user.id)),
        },
        excludeCredentials: Array.isArray(opts.excludeCredentials)
          ? opts.excludeCredentials.map((cred: { id: string; type: PublicKeyCredentialType; transports?: AuthenticatorTransport[] }) => ({
              ...cred,
              id: base64UrlToUint8Array(String(cred.id)),
            }))
          : undefined,
      }
      const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null
      if (!credential) {
        setPasskeyError("Passkey setup was cancelled.")
        return
      }
      const attestation = credential.response as AuthenticatorAttestationResponse
      const serialized = {
        id: credential.id,
        rawId: arrayBufferToBase64Url(credential.rawId),
        type: credential.type,
        authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
        clientExtensionResults: credential.getClientExtensionResults(),
        response: {
          clientDataJSON: arrayBufferToBase64Url(attestation.clientDataJSON),
          attestationObject: arrayBufferToBase64Url(attestation.attestationObject),
          transports: typeof attestation.getTransports === "function" ? attestation.getTransports() : undefined,
        },
      }
      const finishRes = await fetch("/api/auth/passkeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "finish_register",
          label: passkeyLabel.trim() || undefined,
          response: serialized,
        }),
      })
      const finishData = await finishRes.json().catch(() => ({}))
      if (!finishRes.ok) {
        setPasskeyError(finishData.error || "Passkey verification failed.")
        return
      }
      setPasskeyLabel("")
      setPasskeyMessage(`Passkey "${finishData.label || "Passkey"}" registered.`)
      void load()
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setPasskeyError("Passkey registration was cancelled or timed out.")
      } else if (err instanceof DOMException && err.name === "InvalidStateError") {
        setPasskeyError("This authenticator is already registered for your account.")
      } else {
        setPasskeyError("Passkey registration failed. Please try again.")
      }
    } finally {
      setPasskeyBusy(false)
    }
  }

  const removePasskey = async (id: string) => {
    setPasskeyError("")
    setPasskeyMessage("")
    setPasskeyBusy(true)
    try {
      const res = await fetch(`/api/auth/passkeys?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setPasskeyError(data.error || "Could not remove passkey.")
        return
      }
      setRemovePasskeyId(null)
      setPasskeyMessage("Passkey removed.")
      void load()
    } finally {
      setPasskeyBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-5xl px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
          </Link>
          <Link href="/safety" className="text-xs font-medium text-primary hover:underline">
            Safety Resources
          </Link>
        </div>
      </div>

      <main className="mx-auto max-w-5xl px-6 py-10 space-y-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">Settings</p>
          <h1 className="text-3xl font-bold text-foreground">Account Security</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage authenticator-app MFA (TOTP), one-time recovery codes, active sessions, and recent security events.
          </p>
        </div>

        {mfaRequired && !mfaEnabled && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>MFA is required for administrator, college, placement officer, and recruiter roles. Please enroll an authenticator app now.</span>
          </div>
        )}
        {message && (
          <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {message}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-foreground inline-flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" /> Multi-Factor Authentication (TOTP)
              </h2>
              <p className="text-xs text-muted-foreground">
                Status: <strong>{loading ? "Loading..." : mfaEnabled ? "Enabled" : "Not enrolled"}</strong>
                {mfaEnabled ? ` · ${recoveryRemaining} recovery code(s) remaining` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                Last password change: {lastPasswordChange ? new Date(lastPasswordChange).toLocaleDateString() : "Not recorded"}
              </p>
            </div>
            {!mfaEnabled && !enrollData && (
              <Button onClick={() => void startEnroll()} className="gap-1.5">
                <KeyRound className="h-4 w-4" /> Set Up Authenticator
              </Button>
            )}
          </div>

          {enrollData && (
            <div className="rounded-lg border border-border bg-secondary/30 p-4 space-y-3">
              <p className="text-sm font-medium text-foreground">
                Add this setup key to Google Authenticator, 1Password, or Authy:
              </p>
              <p className="font-mono text-sm bg-background border border-border rounded px-3 py-2 break-all text-foreground">
                {enrollData.manualKey}
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit code"
                  className="rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono w-40 text-foreground"
                />
                <Button onClick={() => void confirmEnroll()} disabled={code.length !== 6}>Verify &amp; Enable</Button>
              </div>
            </div>
          )}

          {recoveryCodes.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                Save these one-time recovery codes now (shown once):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-foreground">
                {recoveryCodes.map((rc) => (
                  <span key={rc} className="rounded bg-background border border-border px-2 py-1 text-center">{rc}</span>
                ))}
              </div>
            </div>
          )}

          {mfaEnabled && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
              <input
                type="password"
                value={disablePw}
                onChange={(e) => setDisablePw(e.target.value)}
                placeholder="Confirm password to disable MFA"
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground w-64"
              />
              <Button variant="outline" size="sm" disabled={!disablePw} onClick={() => void disableMfa()} className="text-rose-600 dark:text-rose-400">
                Disable MFA
              </Button>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-foreground inline-flex items-center gap-2">
                <Fingerprint className="h-5 w-5 text-primary" /> Passkeys (WebAuthn)
              </h2>
              <p className="text-xs text-muted-foreground">
                Register hardware security keys or device biometrics for phishing-resistant verification.
                {passkeyRpId ? ` Relying party: ${passkeyRpId}.` : ""}
              </p>
            </div>
          </div>

          {passkeyMessage && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {passkeyMessage}
            </div>
          )}
          {passkeyError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-700 dark:text-rose-300">
              {passkeyError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={passkeyLabel}
              onChange={(e) => setPasskeyLabel(e.target.value.slice(0, 60))}
              placeholder="Passkey label (e.g., MacBook Touch ID)"
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground w-72 max-w-full"
            />
            <Button onClick={() => void registerPasskey()} disabled={passkeyBusy} className="gap-1.5">
              <Fingerprint className="h-4 w-4" /> {passkeyBusy ? "Waiting for device..." : "Add Passkey"}
            </Button>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading registered passkeys...</p>
          ) : passkeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No passkeys registered yet.</p>
          ) : (
            <div className="space-y-2">
              {passkeys.map((pk) => (
                <div key={pk.id} className="rounded-lg border border-border p-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{pk.label}</p>
                    <p className="text-xs text-muted-foreground">
                      Added: {pk.createdAt ? new Date(pk.createdAt).toLocaleString() : "—"} · ID: <span className="font-mono">{pk.id.slice(0, 14)}…</span>
                    </p>
                  </div>
                  {removePasskeyId === pk.id ? (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="destructive" disabled={passkeyBusy} onClick={() => void removePasskey(pk.id)}>
                        Confirm Remove
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setRemovePasskeyId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setRemovePasskeyId(pk.id)} className="gap-1.5 text-rose-600 dark:text-rose-400">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-foreground inline-flex items-center gap-2">
              <Laptop className="h-5 w-5 text-primary" /> Active Sessions
            </h2>
            <Button variant="outline" size="sm" onClick={() => void revokeOthers()} className="gap-1.5">
              <LogOut className="h-3.5 w-3.5" /> Sign Out All Other Devices
            </Button>
          </div>
          {sessions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active session records available.</p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <div key={s.sessionId} className="rounded-lg border border-border p-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {s.userAgent} {s.isCurrent && <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">(Current)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Created: {s.createdAt ? new Date(s.createdAt).toLocaleString() : "—"}
                    </p>
                  </div>
                  {!s.isCurrent && (
                    <Button variant="outline" size="sm" onClick={() => void revokeSession(s.sessionId)}>Sign Out</Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-6 space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Recent Security Activity</h2>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground">No recent security events recorded.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {events.map((ev, i) => (
                <li key={`${ev.createdAt}-${i}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-foreground">{ev.summary}</p>
                    <p className="text-xs text-muted-foreground capitalize">{ev.severity} · {ev.eventType.replace(/_/g, " ")}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{new Date(ev.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}
