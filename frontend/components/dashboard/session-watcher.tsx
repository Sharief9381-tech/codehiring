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
  // TEMPORARY: disabled while login is turned off across student/college/recruiter routes.
  return null
}
