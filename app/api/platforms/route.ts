import { NextResponse } from "next/server"
import {
  fetchLeetCodeStats,
  fetchGitHubStats,
  fetchCodeChefStats,
  fetchCodeforcesStats,
  fetchHackerRankStats,
  fetchHackerEarthStats,
} from "@/lib/platforms"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const platform = searchParams.get("platform")
  const username = searchParams.get("username")

  if (!platform || !username) {
    return NextResponse.json(
      { error: "Platform and username are required" },
      { status: 400 }
    )
  }

  try {
    let stats = null

    switch (platform.toLowerCase()) {
      case "leetcode":
        stats = await fetchLeetCodeStats(username)
        break
      case "github":
        stats = await fetchGitHubStats(username)
        break
      case "codechef":
        stats = await fetchCodeChefStats(username)
        break
      case "codeforces":
        stats = await fetchCodeforcesStats(username)
        break
      case "hackerrank":
        stats = await fetchHackerRankStats(username)
        break
      case "hackerearth":
        stats = await fetchHackerEarthStats(username)
        break
      default:
        return NextResponse.json(
          { error: "Unsupported platform" },
          { status: 400 }
        )
    }

    if (!stats) {
      return NextResponse.json(
        { error: "Profile data is unavailable. The username may be invalid, the profile may be private, or the platform may be rate limited." },
        { status: 404 }
      )
    }

    return NextResponse.json({ stats })
  } catch (error) {
    console.error("Platform API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch platform stats" },
      { status: 500 }
    )
  }
}
