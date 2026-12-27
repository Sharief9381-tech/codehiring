export interface LeetCodeStats {
  username: string
  totalSolved: number
  easySolved: number
  mediumSolved: number
  hardSolved: number
  ranking: number
  contributionPoints: number
  reputation: number
  contestRating?: number
  contestGlobalRanking?: number
  attendedContestsCount?: number
  contests?: {
    contestName: string
    rank: number
    oldRating: number
    newRating: number
    ratingChange: number
    ratingUpdateTimeSeconds?: number
  }[]
  totalSubmissions?: number
  acceptedSubmissions?: number
  acceptanceRate?: number
  submissionCalendar?: Record<string, number>  // unix timestamp (day) -> count
}

export async function fetchLeetCodeStats(username: string): Promise<LeetCodeStats | null> {
  try {
    // Clean the username - handle both username and full URL
    let cleanUsername = username.trim()
    
    // Extract username from LeetCode URL if provided
    const urlPattern = /(?:https?:\/\/)?(?:www\.)?leetcode\.com\/(?:u\/)?([^\/\?\s]+)/i
    const match = cleanUsername.match(urlPattern)
    if (match) {
      cleanUsername = match[1]
    }
    
    
    // Using the public LeetCode GraphQL API
    const query = `
      query getUserProfile($username: String!) {
        userContestRanking(username: $username) {
          rating
          globalRanking
          attendedContestsCount
        }
        userContestRankingHistory(username: $username) {
          attended
          rating
          ranking
          contest {
            title
            startTime
          }
        }
        matchedUser(username: $username) {
          username
          submitStats: submitStatsGlobal {
            acSubmissionNum {
              difficulty
              count
              submissions
            }
            totalSubmissionNum {
              difficulty
              count
              submissions
            }
          }
          profile {
            ranking
          }
          contributions {
            points
          }
          submissionCalendar
        }
      }
    `

    const response = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Referer": "https://leetcode.com",
        "User-Agent": "Mozilla/5.0 (compatible; CodeTrack/1.0)",
      },
      body: JSON.stringify({
        query,
        variables: { username: cleanUsername },
      }),
    })

    if (!response.ok) {
      console.error("LeetCode API error:", response.status, response.statusText)
      return null
    }

    const data = await response.json()
    
    // Check for GraphQL errors
    if (data.errors) {
      console.error("LeetCode GraphQL errors:", data.errors)
      return null
    }
    
    if (!data.data?.matchedUser) {
      return null // Return null instead of fake data when profile doesn't exist
    }

    const user = data.data.matchedUser
    const contest = data.data.userContestRanking
    const acList = user.submitStats?.acSubmissionNum || []
    const totalList = user.submitStats?.totalSubmissionNum || []
    
    const easySolved = acList.find((s: { difficulty: string }) => s.difficulty === "Easy")?.count || 0
    const mediumSolved = acList.find((s: { difficulty: string }) => s.difficulty === "Medium")?.count || 0
    const hardSolved = acList.find((s: { difficulty: string }) => s.difficulty === "Hard")?.count || 0

    const acceptedSubmissions = acList.find((s: { difficulty: string }) => s.difficulty === "All")?.submissions ?? 0
    const totalSubmissions = totalList.find((s: { difficulty: string }) => s.difficulty === "All")?.submissions ?? 0
    const acceptanceRate =
      totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 1000) / 10 : undefined

    const contestRating = typeof contest?.rating === "number" && contest.rating > 0 ? Math.round(contest.rating) : undefined
    const contestGlobalRanking = typeof contest?.globalRanking === "number" && contest.globalRanking > 0 ? contest.globalRanking : undefined
    const attendedContestsCount = typeof contest?.attendedContestsCount === "number" ? contest.attendedContestsCount : undefined

    // Build real chronological contest rating history from attended contests
    const rawContestHistory: any[] = Array.isArray(data.data?.userContestRankingHistory)
      ? data.data.userContestRankingHistory
      : []
    const attended = rawContestHistory
      .filter((h) => h?.attended && typeof h.rating === "number" && h.rating > 0)
      .sort((a, b) => Number(a?.contest?.startTime ?? 0) - Number(b?.contest?.startTime ?? 0))

    let prevRating = 1500
    const contests: LeetCodeStats["contests"] = attended
      .map((h) => {
        const newRating = Math.round(Number(h.rating))
        const oldRating = prevRating
        prevRating = newRating
        return {
          contestName: String(h?.contest?.title ?? "LeetCode Contest"),
          rank: Number(h?.ranking ?? 0),
          oldRating,
          newRating,
          ratingChange: newRating - oldRating,
          ...(Number(h?.contest?.startTime ?? 0) > 0
            ? { ratingUpdateTimeSeconds: Number(h.contest.startTime) }
            : {}),
        }
      })
      .slice(-20)

    return {
      username: cleanUsername,
      totalSolved: easySolved + mediumSolved + hardSolved,
      easySolved,
      mediumSolved,
      hardSolved,
      ranking: user.profile?.ranking || 0,
      contributionPoints: user.contributions?.points || 0,
      reputation: 0,
      ...(contestRating !== undefined ? { contestRating } : {}),
      ...(contestGlobalRanking !== undefined ? { contestGlobalRanking } : {}),
      ...(attendedContestsCount !== undefined ? { attendedContestsCount } : {}),
      ...(contests.length > 0 ? { contests } : {}),
      ...(totalSubmissions > 0 ? { totalSubmissions, acceptedSubmissions, acceptanceRate } : {}),
      // submissionCalendar: JSON string like '{"1735689600":3,"1735776000":1,...}'
      // Keys are unix timestamps (day start), values are submission counts
      submissionCalendar: user.submissionCalendar
        ? JSON.parse(user.submissionCalendar)
        : undefined,
    }
  } catch (error) {
    console.error("Error fetching LeetCode stats:", error)
    return null
  }
}
