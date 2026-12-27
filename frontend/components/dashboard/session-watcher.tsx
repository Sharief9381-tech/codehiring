"use client"

/**
 * SessionWatcher — mounts inside every authenticated layout.
 * Polls /api/auth/user every 30 seconds.
 * If the server returns reason: "logged_out_elsewhere", it clears local state
 * and redirects to /login with a query param so the login page can show a banner.
 */

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"

const POLL_INTERVAL_MS = 30_000  // 30 seconds

export function SessionWatcher() {
  const router = useRouter()
  const checkingRef = useRef(false)
  const redirectedRef = useRef(false)

  useEffect(() => {
    const checkSession = async () => {
      if (checkingRef.current || redirectedRef.current) return
      checkingRef.current = true
      try {
        const res = await fetch("/api/auth/user", {
          credentials: "include",
          cache: "no-store",
        })
        if (res.status === 401) {
          const data = await res.json().catch(() => ({}))
          const reason = typeof data?.reason === "string" ? data.reason : "session_expired"
          redirectedRef.current = true
          router.replace(`/login?reason=${encodeURIComponent(reason)}`)
        }
      } catch {
        // Ignore transient network errors
      } finally {
        checkingRef.current = false
      }
    }

    const interval = setInterval(checkSession, POLL_INTERVAL_MS)
    const onVisibility = () => {
      if (document.visibilityState === "visible") void checkSession()
    }
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [router])

  return null
}
