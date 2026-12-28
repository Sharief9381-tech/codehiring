/**
 * HackerEarth public profile fetcher.
 *
 * Pulls 100% real public data from HackerEarth's live endpoints in parallel:
 *  1. /@{u}/?_rsc=1                         -> Points (global_badge_progress.current_score), badges, skills
 *  2. /profiles/api/{u}/submission-activity/ -> Solutions Submitted (activity_summary.lifetime_submissions), dated heatMap
 *  3. /profiles/api/{u}/challenge-activity/  -> Contest Ratings (contest_data.ratings_graph)
 *  4. /users/pagelets/{u}/coding-data/       -> Problems Solved, rating, globalRank
 *  5. /@{u}/ HTML fallback                   -> name, avatar, country, verification
 */
export interface HackerEarthStats {
  username: string
  name: string
  country: string
  school: string
  company: string
  avatar: string
  rating: number
  maxRating: number
  globalRank: number
  countryRank: number
  problemsSolved: number
  points?: number
  solutionsSubmitted?: number
  totalScore?: number
  heatMap?: Record<string, number>
  contests: { name: string; rank: number; score: number; participants: number }[]
  badges: { name: string; type: string; earned_date: string }[]
  skills: string[]
  _apiLimited?: boolean
  _profileVerified?: boolean
}

function extractNumber(html: string, ...patterns: RegExp[]): number {
  for (const p of patterns) {
    const m = html.match(p)
    if (m) return parseInt((m[1] ?? m[2] ?? "0").replace(/,/g, ""), 10)
  }
  return 0
}

function extractString(html: string, ...patterns: RegExp[]): string {
  for (const p of patterns) {
    const m = html.match(p)
    if (m) return (m[1] ?? m[2] ?? "").trim()
  }
  return ""
}

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9",
}

export async function fetchHackerEarthStats(username: string): Promise<HackerEarthStats | null> {
  try {
    let u = username.trim().replace(/^@/, "")
    const urlMatch = u.match(/(?:https?:\/\/)?(?:www\.)?hackerearth\.com\/@?([^\/\?\s#]+)/i)
    if (urlMatch) u = urlMatch[1]
    u = u.replace(/\/+$/, "").trim()
    if (!u || !/^[a-zA-Z0-9_.-]+$/.test(u)) return null

    const encoded = encodeURIComponent(u)

    const [rscRes, subRes, chalRes, pageletRes] = await Promise.allSettled([
      fetch(`https://www.hackerearth.com/@${encoded}/?_rsc=1`, {
        headers: { ...BROWSER_HEADERS, Accept: "*/*", RSC: "1" },
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`https://www.hackerearth.com/profiles/api/${encoded}/submission-activity/`, {
        headers: { ...BROWSER_HEADERS, Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`https://www.hackerearth.com/profiles/api/${encoded}/challenge-activity/`, {
        headers: { ...BROWSER_HEADERS, Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`https://www.hackerearth.com/users/pagelets/${encoded}/coding-data/`, {
        headers: { ...BROWSER_HEADERS, Accept: "text/html" },
        signal: AbortSignal.timeout(10000),
      }),
    ])

    let verified = false
    let name = u
    let country = ""
    let avatar = ""
    let points: number | undefined
    let skills: string[] = []
    const badges: { name: string; type: string; earned_date: string }[] = []

    // 1. Parse RSC payload (Points, Badges, Skills, Location)
    if (rscRes.status === "fulfilled" && rscRes.value.ok) {
      const rsc = await rscRes.value.text().catch(() => "")
      if (rsc && (rsc.includes("global_badge_progress") || rsc.toLowerCase().includes(u.toLowerCase()))) {
        verified = true
        const scoreMatch = rsc.match(/"global_badge_progress"\s*:\s*\{\s*"current_score"\s*:\s*(\d+)/)
        if (scoreMatch) points = Number(scoreMatch[1])

        const locMatch = rsc.match(/"location"\s*:\s*"([^"]+)"/)
        if (locMatch) country = locMatch[1]

        const skillsMatch = rsc.match(/"skills"\s*:\s*(\[[^\]]*\])/)
        if (skillsMatch) {
          try {
            const parsed = JSON.parse(skillsMatch[1])
            if (Array.isArray(parsed)) skills = parsed.map(String).filter(Boolean)
          } catch {
            // Ignore malformed JSON snippet
          }
        }

        const badgeMatches = rsc.matchAll(
          /"badge"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"[^}]*"b_type"\s*:\s*"([^"]+)"[^}]*\}[^}]*"timestamp"\s*:\s*"([^"]+)"/g,
        )
        for (const bm of badgeMatches) {
          badges.push({ name: bm[1], type: bm[2], earned_date: bm[3] })
        }
      }
    }

    // 2. Parse submission-activity JSON (Solutions Submitted + real dated heatMap)
    let solutionsSubmitted: number | undefined
    const heatMap: Record<string, number> = {}
    if (subRes.status === "fulfilled" && subRes.value.ok) {
      const subData = await subRes.value.json().catch(() => null)
      if (subData && typeof subData === "object") {
        verified = true
        const lifetime = subData.activity_summary?.lifetime_submissions
        if (typeof lifetime === "number" && Number.isFinite(lifetime)) {
          solutionsSubmitted = lifetime
        }
        if (Array.isArray(subData.submission_activity)) {
          let sumFallback = 0
          for (const entry of subData.submission_activity) {
            const date = typeof entry?.date === "string" ? entry.date.slice(0, 10) : ""
            const total = Number(entry?.total ?? 0)
            if (date && Number.isFinite(total) && total > 0) {
              heatMap[date] = (heatMap[date] ?? 0) + total
              sumFallback += total
            }
          }
          if (solutionsSubmitted === undefined && sumFallback > 0) {
            solutionsSubmitted = sumFallback
          }
        }
      }
    }

    // 3. Parse challenge-activity JSON (Contest Ratings)
    let contestRating = 0
    let maxRating = 0
    const contests: { name: string; rank: number; score: number; participants: number }[] = []
    if (chalRes.status === "fulfilled" && chalRes.value.ok) {
      const chalData = await chalRes.value.json().catch(() => null)
      const graph = chalData?.contest_data?.ratings_graph
      if (Array.isArray(graph)) {
        verified = true
        if (graph.length > 0) {
          const ratings = graph
            .map((g: any) => Number(g?.rating ?? g?.new_rating ?? g?.value ?? 0))
            .filter((n: number) => Number.isFinite(n) && n > 0)
          if (ratings.length > 0) {
            contestRating = Math.round(ratings[ratings.length - 1])
            maxRating = Math.round(Math.max(...ratings))
          }
          for (const g of graph) {
            contests.push({
              name: String(g?.name ?? g?.title ?? "Contest"),
              rank: Number(g?.rank ?? 0),
              score: Number(g?.score ?? 0),
              participants: Number(g?.participants ?? 0),
            })
          }
        }
      }
    }

    // 4. Parse coding-data pagelet (Problems Solved, optional Rating / Global Rank)
    let problemsSolved = 0
    let globalRank = 0
    let pageletPoints = 0
    if (pageletRes.status === "fulfilled" && pageletRes.value.ok) {
      const pHtml = await pageletRes.value.text().catch(() => "")
      if (pHtml.includes("coding-data") || pHtml.includes("score-card")) {
        verified = true
        problemsSolved = extractNumber(
          pHtml,
          /Problems\s+Solved<\/span>\s*<span[^>]*>\s*([\d,]+)/i,
          /Problems\s+Solved[^<0-9]{0,20}([\d,]+)/i,
        )
        const pRating = extractNumber(
          pHtml,
          /Rating<\/span>\s*<span[^>]*>\s*([\d,]+)/i,
          /Current\s+Rating<\/span>\s*<span[^>]*>\s*([\d,]+)/i,
        )
        const pMaxRating = extractNumber(pHtml, /Max(?:imum)?\s+Rating<\/span>\s*<span[^>]*>\s*([\d,]+)/i)
        globalRank = extractNumber(pHtml, /Global\s+Rank<\/span>\s*<span[^>]*>\s*#?([\d,]+)/i)
        pageletPoints = extractNumber(pHtml, /Points<\/span>\s*<span[^>]*>\s*([\d,]+)/i)
        if (!contestRating && pRating > 0) contestRating = pRating
        if (!maxRating && pMaxRating > 0) maxRating = pMaxRating
      }
    }

    if (points === undefined && pageletPoints > 0) {
      points = pageletPoints
    }

    // 5. Fallback check on full profile HTML if none of the structured sources confirmed the user
    if (!verified) {
      const htmlRes = await fetch(`https://www.hackerearth.com/@${encoded}/`, {
        headers: { ...BROWSER_HEADERS, Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(12000),
      }).catch(() => null)
      if (!htmlRes || !htmlRes.ok || htmlRes.status === 404) return null
      const html = await htmlRes.text()
      const lower = html.toLowerCase()
      if (lower.includes("page not found") || lower.includes("user not found") || html.length < 5000) {
        return null
      }
      const ogTitle = extractString(html, /<meta\s+property="og:title"\s+content="([^"]+)"/i)
      avatar = extractString(html, /<meta\s+property="og:image"\s+content="([^"]+)"/i)
      name = ogTitle.replace(/\s*\|\s*HackerEarth.*/i, "").trim() || u
      verified = html.toLowerCase().includes(u.toLowerCase()) || Boolean(ogTitle)
      if (!verified) return null
    }

    return {
      username: u,
      name,
      country,
      school: "",
      company: "",
      avatar,
      rating: contestRating,
      maxRating: maxRating || contestRating,
      globalRank,
      countryRank: 0,
      problemsSolved,
      ...(points !== undefined ? { points, totalScore: points } : {}),
      ...(solutionsSubmitted !== undefined ? { solutionsSubmitted } : {}),
      ...(Object.keys(heatMap).length > 0 ? { heatMap } : {}),
      contests,
      badges,
      skills,
      _apiLimited: points === undefined && solutionsSubmitted === undefined && problemsSolved === 0,
      _profileVerified: verified,
    }
  } catch (error) {
    console.error("[HackerEarth] Unexpected error:", error)
    return null
  }
}
