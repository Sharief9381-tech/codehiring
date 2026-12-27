export interface CodeforcesStats {
  username: string
  rating: number
  maxRating: number
  rank: string
  maxRank: string
  contribution: number
  friendOfCount: number
  avatar: string
  problemsSolved: number
  contests: {
    contestId: number
    contestName: string
    rank: number
    oldRating: number
    newRating: number
    ratingChange: number
  }[]
  submissions: {
    problem: {
      name: string
      rating: number
      tags: string[]
      contestId?: number
      index?: string
    }
    verdict: string
    language: string
    creationTimeSeconds: number
  }[]
}

async function cfFetch(url: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CodeHiring/1.0)" },
    signal: AbortSignal.timeout(10000),
  })
  if (res.status === 429) throw new Error("Codeforces rate limit hit - try again later")
  return res
}

export async function fetchCodeforcesStats(username: string): Promise<CodeforcesStats | null> {
  try {
    let cleanUsername = username.trim()
    const urlPattern = /(?:https?:\/\/)?(?:www\.)?codeforces\.com\/profile\/([^\/\?\s]+)/i
    const match = cleanUsername.match(urlPattern)
    if (match) cleanUsername = match[1]
    if (!cleanUsername) return null

    // Method 1: Official Codeforces API (returns real numeric rating, contests, problemsSolved & dated submissions)
    try {
      const userRes = await cfFetch(
        `https://codeforces.com/api/user.info?handles=${encodeURIComponent(cleanUsername)}`,
      )
      if (userRes.ok) {
        const userData = await userRes.json()
        if (userData.status === "OK" && userData.result?.[0]) {
          const user = userData.result[0]

          let contests: CodeforcesStats["contests"] = []
          try {
            const ratingRes = await cfFetch(
              `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(cleanUsername)}`,
            )
            if (ratingRes.ok) {
              const ratingData = await ratingRes.json()
              if (ratingData.status === "OK" && Array.isArray(ratingData.result)) {
                contests = ratingData.result
                  .slice(-20)
                  .reverse()
                  .map((c: any) => ({
                    contestId: Number(c.contestId ?? 0),
                    contestName: String(c.contestName ?? ""),
                    rank: Number(c.rank ?? 0),
                    oldRating: Number(c.oldRating ?? 0),
                    newRating: Number(c.newRating ?? 0),
                    ratingChange: Number(c.newRating ?? 0) - Number(c.oldRating ?? 0),
                  }))
              }
            }
          } catch {
            // Optional rating history
          }

          let submissions: CodeforcesStats["submissions"] = []
          let problemsSolved = 0
          try {
            const subRes = await cfFetch(
              `https://codeforces.com/api/user.status?handle=${encodeURIComponent(cleanUsername)}&from=1&count=1000`,
            )
            if (subRes.ok) {
              const subData = await subRes.json()
              if (subData.status === "OK" && Array.isArray(subData.result)) {
                const solvedSet = new Set<string>()
                for (const sub of subData.result) {
                  if (sub.verdict === "OK") {
                    const key =
                      sub.problem?.contestId && sub.problem?.index
                        ? `${sub.problem.contestId}-${sub.problem.index}`
                        : String(sub.problem?.name ?? "")
                    if (key) solvedSet.add(key)
                  }
                }
                problemsSolved = solvedSet.size
                submissions = subData.result.slice(0, 200).map((sub: any) => ({
                  problem: {
                    name: String(sub.problem?.name ?? ""),
                    rating: Number(sub.problem?.rating ?? 0),
                    tags: Array.isArray(sub.problem?.tags) ? sub.problem.tags : [],
                    contestId: sub.problem?.contestId,
                    index: sub.problem?.index,
                  },
                  verdict: String(sub.verdict ?? ""),
                  language: String(sub.programmingLanguage ?? ""),
                  creationTimeSeconds: Number(sub.creationTimeSeconds ?? 0),
                }))
              }
            }
          } catch {
            // Optional submissions fetch
          }

          const rating = Number(user.rating ?? 0)
          const maxRating = Number(user.maxRating ?? rating)
          return {
            username: cleanUsername,
            rating,
            maxRating,
            rank: String(user.rank || "unrated"),
            maxRank: String(user.maxRank || user.rank || "unrated"),
            contribution: Number(user.contribution ?? 0),
            friendOfCount: Number(user.friendOfCount ?? 0),
            avatar: String(user.avatar || user.titlePhoto || ""),
            problemsSolved,
            contests,
            submissions,
          }
        }
      }
    } catch {
      // Fall through to cp-rating-api
    }

    // Method 2: cp-rating-api fallback (always coerce numbers)
    try {
      const cpRes = await fetch(
        `https://cp-rating-api.vercel.app/codeforces/${encodeURIComponent(cleanUsername)}`,
        {
          headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(8000),
        },
      )
      if (cpRes.ok) {
        const cpData = await cpRes.json()
        if (cpData && !cpData.error && cpData.success !== false) {
          const rating = Number(cpData.rating ?? cpData.current_rating ?? 0)
          const maxRating = Number(cpData.max_rating ?? cpData.highest_rating ?? rating)
          return {
            username: cleanUsername,
            rating: Number.isFinite(rating) ? rating : 0,
            maxRating: Number.isFinite(maxRating) ? maxRating : 0,
            rank: String(cpData.rank || "unrated"),
            maxRank: String(cpData.max_rank || cpData.rank || "unrated"),
            contribution: Number(cpData.contribution ?? 0),
            friendOfCount: Number(cpData.friend_of_count ?? 0),
            avatar: String(cpData.avatar || ""),
            problemsSolved: Number(cpData.problems_solved ?? cpData.solved ?? 0),
            contests: Array.isArray(cpData.contests) ? cpData.contests : [],
            submissions: Array.isArray(cpData.submissions) ? cpData.submissions : [],
          }
        }
      }
    } catch {
      // Ignore fallback error
    }

    return null
  } catch (error: any) {
    console.error("Codeforces fetch error:", error?.message)
    return null
  }
}
