/**
 * GET /api/student/community
 * Returns community data: Discord URL and senior stories.
 * Falls back to defaults if DB is unavailable.
 */
import { NextResponse } from "next/server"
import { requireRole } from "@/backend/lib/auth-guards"
import { SiteConfigModel } from "@/backend/lib/models/site-config"

export async function GET() {
  const { response } = await requireRole(["student"])
  if (response) return response
  try {
    const config = await SiteConfigModel.get()
    return NextResponse.json({
      discordUrl: config.communityDiscordUrl,
      seniorStories: config.seniorStories,
    })
  } catch {
    const defaults = SiteConfigModel.getDefault()
    return NextResponse.json({
      discordUrl: defaults.communityDiscordUrl,
      seniorStories: defaults.seniorStories,
    })
  }
}
