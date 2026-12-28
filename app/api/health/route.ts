import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"
import { getOperationalFlagsSnapshot } from "@/backend/lib/feature-flags"
import { getAccessAuditFailureCount } from "@/backend/lib/access-audit"
import { getAuthAuditFailureCount } from "@/backend/lib/auth-audit"

export const dynamic = "force-dynamic"

export async function GET() {
  const mem = process.memoryUsage()
  let dbStatus: "connected" | "unconfigured" | "error" = "unconfigured"
  let healthy = true

  if (isDatabaseAvailable()) {
    try {
      const db = await getDatabase()
      await db.command({ ping: 1 }, { timeoutMS: 3000 })
      dbStatus = "connected"
    } catch {
      dbStatus = "error"
      healthy = false
    }
  }

  return NextResponse.json(
    {
      status: healthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      memoryMB: Math.round(mem.rss / (1024 * 1024)),
      checks: {
        database: dbStatus,
        executorConfigured: Boolean(process.env.EXECUTOR_URL?.trim() && process.env.EXECUTOR_SECRET?.trim()),
        emailConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
        encryptionConfigured: Boolean(process.env.DATA_ENCRYPTION_KEYS?.trim() || process.env.DATA_ENCRYPTION_KEY?.trim()),
      },
      features: getOperationalFlagsSnapshot(),
      auditFailures: getAccessAuditFailureCount() + getAuthAuditFailureCount(),
    },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  )
}
