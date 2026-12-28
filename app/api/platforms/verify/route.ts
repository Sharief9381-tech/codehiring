import { NextResponse } from "next/server"
import { requireAuth } from "@/backend/lib/auth-guards"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"
import { fetchLeetCodeStats } from '@/backend/lib/platforms/leetcode'
import { fetchGitHubStats } from '@/backend/lib/platforms/github'
import { fetchCodeChefStats } from '@/backend/lib/platforms/codechef'
import { fetchCodeforcesStats } from '@/backend/lib/platforms/codeforces'
import { fetchHackerRankStats } from '@/backend/lib/platforms/hackerrank'
import { fetchHackerEarthStats } from '@/backend/lib/platforms/hackerearth'
import { fetchGeeksforGeeksStats } from '@/backend/lib/platforms/geeksforgeeks'
import { fetchAtCoderStats } from '@/backend/lib/platforms/atcoder'
import { fetchSPOJStats } from '@/backend/lib/platforms/spoj'
import { fetchKattisStats } from '@/backend/lib/platforms/kattis'
import { fetchTopCoderStats } from '@/backend/lib/platforms/topcoder'
import { fetchInterviewBitStats } from '@/backend/lib/platforms/interviewbit'
import { fetchCSESStats } from '@/backend/lib/platforms/cses'
import { fetchCodeStudioStats } from '@/backend/lib/platforms/codestudio'
import { fetchExercismStats } from '@/backend/lib/platforms/exercism'
import { fetchKaggleStats } from '@/backend/lib/platforms/kaggle'
import { fetchUVaStats } from '@/backend/lib/platforms/uva'

export async function POST(request: Request) {
  try {
    const { userId, response } = await requireAuth()
    if (response) return response
    const rl = await rateLimitDistributed(`platforms-verify:${userId}`, "platforms-verify", 20, 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many verification requests" },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
        },
      )
    }
    const body = await request.json()
    const { platform, username, includeStats } = body

    if (!platform || !username) {
      return NextResponse.json(
        { error: "Platform and username are required" },
        { status: 400 }
      )
    }


    // Define platform fetchers
    const platformFetchers: Record<string, (u: string) => Promise<object | null>> = {
      leetcode: fetchLeetCodeStats,
      github: fetchGitHubStats,
      codechef: fetchCodeChefStats,
      codeforces: fetchCodeforcesStats,
      hackerrank: fetchHackerRankStats,
      hackerearth: fetchHackerEarthStats,
      geeksforgeeks: fetchGeeksforGeeksStats,
      atcoder: fetchAtCoderStats,
      spoj: fetchSPOJStats,
      kattis: fetchKattisStats,
      topcoder: fetchTopCoderStats,
      interviewbit: fetchInterviewBitStats,
      cses: fetchCSESStats,
      codestudio: fetchCodeStudioStats,
      exercism: fetchExercismStats,
      kaggle: fetchKaggleStats,
      uva: fetchUVaStats,
    }

    const fetchFunction = platformFetchers[platform.toLowerCase()]
    
    if (!fetchFunction) {
      return NextResponse.json(
        { error: `Platform "${platform}" is not supported` },
        { status: 400 }
      )
    }

    try {
      const stats = (await fetchFunction(username)) as { username?: unknown } | null
      
      if (stats) {
        return NextResponse.json({
          success: true,
          platform,
          username,
          verified: true,
          message: `Profile found for ${username} on ${platform}`,
          stats: {
            // Return basic stats for verification feedback
            username: stats.username,
            hasData: Object.keys(stats).length > 1 // More than just username
          },
          ...(includeStats ? { fullStats: stats } : {}),
        })
      } else {
        return NextResponse.json({
          success: false,
          platform,
          username,
          verified: false,
          message: `Profile not found for ${username} on ${platform}`
        })
      }
    } catch (error) {
      console.error(`Error verifying ${platform} profile:`, error)
      return NextResponse.json({
        success: false,
        platform,
        username,
        verified: false,
        message: `Failed to verify profile: ${error instanceof Error ? error.message : 'Unknown error'}`
      })
    }

  } catch (error) {
    console.error("=== PLATFORM VERIFICATION ERROR ===", error)
    return NextResponse.json(
      { error: `Failed to verify platform: ${error instanceof Error ? error.message : 'Unknown error'}` },
      { status: 500 }
    )
  }
}
