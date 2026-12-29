import { NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/backend/lib/auth-guards"
import { rateLimitDistributed } from "@/backend/lib/rate-limit"

interface SearchResult {
  title: string
  url: string
  snippet: string
}

interface Platform {
  id: string
  name: string
  description: string
  url: string
  icon: string
  placeholder: string
  example: string
  isCustom: boolean
}

export async function POST(request: NextRequest) {
  try {
    const { userId, response } = await requireAuth()
    if (response) return response
    const rl = await rateLimitDistributed(`platforms-search:${userId}`, "platforms-search", 20, 60 * 1000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: { "Retry-After": String(Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000))) },
        },
      )
    }

    const body = await request.json().catch(() => ({}))
    const query = typeof body?.query === "string" ? body.query.trim().slice(0, 120) : ""
    if (!query) {
      return NextResponse.json({ error: "Query parameter is required" }, { status: 400 })
    }

    const apiKey = process.env.BRAVE_SEARCH_API_KEY?.trim()
    if (!apiKey) {
      return NextResponse.json(
        {
          platforms: [],
          query,
          total: 0,
          available: false,
          error: "Platform search service is not configured.",
        },
        { status: 503 },
      )
    }

    const searchUrl = new URL("https://api.search.brave.com/res/v1/web/search")
    searchUrl.searchParams.set("q", `${query} coding platform`)

    const searchResponse = await fetch(searchUrl.toString(), {
      method: "GET",
      headers: {
        "X-Subscription-Token": apiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    })

    if (!searchResponse.ok) {
      return NextResponse.json(
        {
          platforms: [],
          query,
          total: 0,
          available: false,
          error: "Platform search provider is temporarily unavailable.",
        },
        { status: 502 },
      )
    }

    const searchData = await searchResponse.json()
    const platforms = processPlatformResults(searchData.web?.results || [])

    return NextResponse.json({
      platforms,
      query,
      total: platforms.length,
      available: true,
    })
  } catch (error) {
    console.error("Platform search error:", error instanceof Error ? error.name : "Error")
    return NextResponse.json(
      {
        platforms: [],
        total: 0,
        available: false,
        error: "Platform search is temporarily unavailable.",
      },
      { status: 503 },
    )
  }
}

function processPlatformResults(results: SearchResult[]): Platform[] {
  const platforms: Platform[] = []
  const seenDomains = new Set<string>()
  const codingPattern = /coding|programming|algorithm|contest|competitive|leetcode|codeforces|codechef|hackerrank|hackerearth|atcoder|topcoder|spoj|online\s*judge|practice\s*problem/i

  for (const result of results.slice(0, 10)) {
    try {
      const parsed = new URL(result.url)
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue
      const domain = parsed.hostname.replace(/^www\./, "")
      if (seenDomains.has(domain)) continue
      const combined = `${result.title} ${result.snippet} ${domain}`
      if (!codingPattern.test(combined)) continue
      seenDomains.add(domain)
      platforms.push({
        id: domain.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 40),
        name: result.title.slice(0, 80),
        description: result.snippet.slice(0, 200),
        url: parsed.origin,
        icon: "Globe",
        placeholder: `Enter your ${domain} username`,
        example: "username",
        isCustom: true,
      })
    } catch {
      continue
    }
  }
  return platforms
}
