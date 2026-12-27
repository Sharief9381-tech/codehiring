export interface CodeChefStats {
  username: string
  currentRating: number
  highestRating: number
  stars: string
  globalRank: number
  countryRank: number
  problemsSolved: number
  contestsParticipated?: number
  contests?: {
    contestName: string
    rank: number
    oldRating: number
    newRating: number
    ratingChange: number
    ratingUpdateTimeSeconds?: number
  }[]
  // Daily heatmap: { "YYYY-MM-DD": count }
  heatMap?: Record<string, number>
}

function parseCodeChefRatingArray(raw: any[]): NonNullable<CodeChefStats["contests"]> {
  const valid = raw.filter((c) => c && (Number(c.rating) > 0 || Number(c.newRating) > 0))
  valid.sort((a, b) => {
    const ta = new Date(String(a.end_date ?? a.date ?? "")).getTime() || 0
    const tb = new Date(String(b.end_date ?? b.date ?? "")).getTime() || 0
    return ta - tb
  })
  let prev = 0
  return valid
    .map((c) => {
      const newRating = Math.round(Number(c.rating ?? c.newRating ?? 0))
      const oldRating = prev > 0 ? prev : newRating
      prev = newRating
      const ts = new Date(String(c.end_date ?? c.date ?? "")).getTime()
      return {
        contestName: String(c.name ?? c.contestName ?? c.code ?? "CodeChef Contest"),
        rank: Number(c.rank ?? 0),
        oldRating,
        newRating,
        ratingChange: oldRating > 0 && newRating !== oldRating ? newRating - oldRating : 0,
        ...(!Number.isNaN(ts) && ts > 0 ? { ratingUpdateTimeSeconds: Math.floor(ts / 1000) } : {}),
      }
    })
    .slice(-20)
}

export async function fetchCodeChefStats(username: string): Promise<CodeChefStats | null> {
  try {
    let cleanUsername = username.trim()

    // Extract username from CodeChef URL if provided
    const urlPattern = /(?:https?:\/\/)?(?:www\.)?codechef\.com\/users\/([^\/\?\s#]+)/i
    const match = cleanUsername.match(urlPattern)
    if (match) cleanUsername = match[1]

    // CodeChef supports letters, numbers, underscores, dots, and hyphens
    if (!cleanUsername || !/^[a-zA-Z0-9_.-]+$/.test(cleanUsername)) {
      return null
    }

    let apiResult: CodeChefStats | null = null

    // 1. Community API — correct endpoint is /handle/{username}
    try {
      const apiUrl = `https://codechef-api.vercel.app/handle/${encodeURIComponent(cleanUsername)}`
      const res = await fetch(apiUrl, {
        headers: { Accept: "application/json", "User-Agent": "CodeHiring/1.0" },
        signal: AbortSignal.timeout(10000),
      })

      if (res.ok) {
        const data = await res.json()
        if (data && data.success !== false && !data.error && (data.currentRating !== undefined || data.rating !== undefined)) {
          const currentRating = Number(data.currentRating ?? data.rating ?? 0) || 0
          const highestRating = Number(data.highestRating ?? data.maxRating ?? currentRating) || currentRating
          const globalRank = Number(data.globalRank ?? data.global_rank ?? 0) || 0
          const countryRank = Number(data.countryRank ?? data.country_rank ?? 0) || 0
          const problemsSolved =
            Number(
              data.problemsSolved ??
                data.fullySolved?.count ??
                data.solved ??
                data.totalSolved ??
                0,
            ) || 0
          const stars = typeof data.stars === "string" && data.stars.trim()
            ? data.stars.trim()
            : getStarsFromRating(currentRating)

          let heatMap: Record<string, number> | undefined
          if (Array.isArray(data.heatMap)) {
            heatMap = {}
            for (const entry of data.heatMap) {
              if (entry?.date && entry.value != null) {
                heatMap[String(entry.date)] = Number(entry.value) || 0
              }
            }
          } else if (data.heatMap && typeof data.heatMap === "object") {
            heatMap = data.heatMap as Record<string, number>
          }

          const apiContests = Array.isArray(data.ratingData)
            ? parseCodeChefRatingArray(data.ratingData)
            : []
          const contestsParticipated = Array.isArray(data.ratingData)
            ? data.ratingData.length
            : typeof data.contestsParticipated === "number"
              ? data.contestsParticipated
              : undefined

          apiResult = {
            username: cleanUsername,
            currentRating,
            highestRating,
            stars,
            globalRank,
            countryRank,
            problemsSolved,
            ...(contestsParticipated !== undefined ? { contestsParticipated } : {}),
            ...(apiContests.length > 0 ? { contests: apiContests } : {}),
            ...(heatMap ? { heatMap } : {}),
          }
        }
      }
    } catch {
      // Fall through to direct HTML scraping
    }

    // 2. Direct HTML scrape (used as fallback OR to fill problemsSolved when community API omits it)
    if (!apiResult || apiResult.problemsSolved === 0) {
      try {
        const profileUrl = `https://www.codechef.com/users/${encodeURIComponent(cleanUsername)}`
        const res = await fetch(profileUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
            Accept: "text/html,application/xhtml+xml",
            "Accept-Language": "en-US,en;q=0.9",
          },
          signal: AbortSignal.timeout(12000),
        })

        if (res.ok) {
          const html = await res.text()

          const ratingMatch =
            html.match(/class="rating-number"[^>]*>\s*(\d+)/i) ||
            html.match(/"currentRating"\s*:\s*(\d+)/) ||
            html.match(/"rating"\s*:\s*(\d+)/)
          const parsedRating = ratingMatch ? parseInt(ratingMatch[1], 10) : 0

          const highMatch =
            html.match(/Highest Rating\s*(\d+)/i) ||
            html.match(/"highestRating"\s*:\s*(\d+)/)
          const parsedHigh = highMatch ? parseInt(highMatch[1], 10) : 0

          const solvedMatch =
            html.match(/Total Problems Solved:\s*(\d+)/i) ||
            html.match(/"problemsSolved"\s*:\s*(\d+)/) ||
            html.match(/(\d+)\s*problems?\s*solved/i)
          const parsedSolved = solvedMatch ? parseInt(solvedMatch[1], 10) : 0

          const globalMatch =
            html.match(/"globalRank"\s*:\s*(\d+)/) ||
            html.match(/Global Rank[^0-9]{0,80}(\d+)/i)
          const parsedGlobal = globalMatch ? parseInt(globalMatch[1], 10) : 0

          const countryMatch =
            html.match(/"countryRank"\s*:\s*(\d+)/) ||
            html.match(/Country Rank[^0-9]{0,80}(\d+)/i)
          const parsedCountry = countryMatch ? parseInt(countryMatch[1], 10) : 0

          let parsedContests: number | undefined
          let scrapedContests: NonNullable<CodeChefStats["contests"]> = []
          const allRatingMatch = html.match(/all_rating\s*=\s*(\[[\s\S]*?\])\s*;/)
          if (allRatingMatch) {
            try {
              const parsed = JSON.parse(allRatingMatch[1])
              if (Array.isArray(parsed)) {
                parsedContests = parsed.length
                scrapedContests = parseCodeChefRatingArray(parsed)
              }
            } catch {
              // Ignore malformed embedded JSON
            }
          }
          if (parsedContests === undefined) {
            const contestsHeaderMatch =
              html.match(/<h3[^>]*>\s*Contests\s*\((\d+)\)\s*<\/h3>/i) ||
              html.match(/No\.?\s*of\s*Contests[^0-9]{0,40}(\d+)/i)
            if (contestsHeaderMatch) parsedContests = parseInt(contestsHeaderMatch[1], 10)
          }

          if (apiResult) {
            return {
              ...apiResult,
              problemsSolved: apiResult.problemsSolved || parsedSolved,
              currentRating: apiResult.currentRating || parsedRating,
              highestRating: apiResult.highestRating || parsedHigh || apiResult.currentRating || parsedRating,
              globalRank: apiResult.globalRank || parsedGlobal,
              countryRank: apiResult.countryRank || parsedCountry,
              ...(apiResult.contestsParticipated !== undefined
                ? { contestsParticipated: apiResult.contestsParticipated }
                : parsedContests !== undefined
                  ? { contestsParticipated: parsedContests }
                  : {}),
              ...(apiResult.contests && apiResult.contests.length > 0
                ? { contests: apiResult.contests }
                : scrapedContests.length > 0
                  ? { contests: scrapedContests }
                  : {}),
            }
          }

          if (parsedRating > 0 || parsedSolved > 0 || parsedGlobal > 0) {
            return {
              username: cleanUsername,
              currentRating: parsedRating,
              highestRating: parsedHigh || parsedRating,
              stars: getStarsFromRating(parsedRating),
              globalRank: parsedGlobal,
              countryRank: parsedCountry,
              problemsSolved: parsedSolved,
              ...(parsedContests !== undefined ? { contestsParticipated: parsedContests } : {}),
              ...(scrapedContests.length > 0 ? { contests: scrapedContests } : {}),
            }
          }
        }
      } catch {
        // Return API result if we have it
      }
    }

    return apiResult
  } catch (error) {
    console.error("Error fetching CodeChef stats:", error)
    return null
  }
}

function getStarsFromRating(rating: number): string {
  if (rating >= 2500) return "7*"
  if (rating >= 2200) return "6*"
  if (rating >= 2000) return "5*"
  if (rating >= 1800) return "4*"
  if (rating >= 1600) return "3*"
  if (rating >= 1400) return "2*"
  return "1*"
}
