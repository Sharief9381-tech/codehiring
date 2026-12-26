import { NextResponse } from "next/server"
import { getDatabase, isDatabaseAvailable } from "@/backend/lib/database"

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
      },
    },
    { status: healthy ? 200 : 503 },
  )
}
