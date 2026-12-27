/**
 * Clearly labelled SAMPLE dataset used ONLY when a student explicitly clicks
 * "Preview Demo Dashboard" from the Analytics empty state.
 * Never rendered automatically as real user statistics.
 */
function buildSampleCalendar(daysBack: number, seed: number): Array<{ date: string; count: number }> {
  const out: Array<{ date: string; count: number }> = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  for (let i = daysBack; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const x = Math.sin((i + seed) * 1.73) * 10000
    const r = x - Math.floor(x)
    const count = r > 0.42 ? Math.floor((r - 0.35) * 10) : 0
    if (count > 0) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
      out.push({ date: key, count })
    }
  }
  return out
}

function buildSampleUnixCalendar(daysBack: number, seed: number): Record<string, number> {
  const cal: Record<string, number> = {}
  for (const row of buildSampleCalendar(daysBack, seed)) {
    const ts = Math.floor(new Date(`${row.date}T12:00:00Z`).getTime() / 1000)
    cal[String(ts)] = row.count
  }
  return cal
}

function buildSampleGithubWeeks() {
  const days = buildSampleCalendar(364, 17)
  const map = new Map(days.map((d) => [d.date, d.count]))
  const weeks: Array<{ contributionDays: Array<{ date: string; contributionCount: number }> }> = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  let currentWeek: Array<{ date: string; contributionCount: number }> = []

  for (let i = 364; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    currentWeek.push({ date: key, contributionCount: map.get(key) ?? 0 })
    if (currentWeek.length === 7) {
      weeks.push({ contributionDays: currentWeek })
      currentWeek = []
    }
  }
  if (currentWeek.length > 0) weeks.push({ contributionDays: currentWeek })
  return weeks
}

export function createSampleAnalyticsStudent(): Record<string, any> {
  const nowSec = Math.floor(Date.now() / 1000)
  const sampleHeatMap: Record<string, number> = {}
  for (const row of buildSampleCalendar(180, 9)) sampleHeatMap[row.date] = row.count

  const cfSubs = [
    { problem: { name: "Two Arrays", rating: 1000, tags: ["arrays", "two pointers"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 2 },
    { problem: { name: "Prefix Sums", rating: 1100, tags: ["arrays", "prefix sum"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 4 },
    { problem: { name: "Balanced Substring", rating: 1200, tags: ["strings", "hashing"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 5 },
    { problem: { name: "Cyclic Shifts", rating: 1300, tags: ["strings", "greedy"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 8 },
    { problem: { name: "Tree Distances", rating: 1500, tags: ["trees", "dfs and similar"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 10 },
    { problem: { name: "Shortest Route", rating: 1600, tags: ["graphs", "shortest paths"] }, verdict: "WRONG_ANSWER", creationTimeSeconds: nowSec - 86400 * 11 },
    { problem: { name: "Shortest Route", rating: 1600, tags: ["graphs", "shortest paths"] }, verdict: "WRONG_ANSWER", creationTimeSeconds: nowSec - 86400 * 12 },
    { problem: { name: "Grid Paths DP", rating: 1500, tags: ["dp", "dynamic programming"] }, verdict: "WRONG_ANSWER", creationTimeSeconds: nowSec - 86400 * 14 },
    { problem: { name: "Coin Combinations", rating: 1400, tags: ["dp"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 15 },
    { problem: { name: "Binary Search Cut", rating: 1300, tags: ["binary search", "sortings"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 18 },
    { problem: { name: "Greedy Intervals", rating: 1200, tags: ["greedy", "sortings"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 21 },
    { problem: { name: "Stack Brackets", rating: 1000, tags: ["stack", "data structures"] }, verdict: "OK", creationTimeSeconds: nowSec - 86400 * 24 },
  ]

  const sampleGhWeeks = buildSampleGithubWeeks()
  const sampleGhTotal = sampleGhWeeks.reduce(
    (s, w) => s + w.contributionDays.reduce((ds, d) => ds + d.contributionCount, 0),
    0,
  )

  return {
    _id: "sample-demo-analytics",
    name: "Sample Student (Demo)",
    skills: ["TypeScript", "Python", "React", "SQL", "DSA"],
    isOpenToWork: true,
    linkedinUrl: "https://linkedin.com/in/example",
    linkedPlatforms: {
      leetcode: {
        username: "demo_lc",
        lastSync: new Date().toISOString(),
        stats: {
          totalSolved: 248,
          easySolved: 112,
          mediumSolved: 110,
          hardSolved: 26,
          contestRating: 1642,
          attendedContestsCount: 9,
          ranking: 142580,
          totalSubmissions: 412,
          acceptedSubmissions: 298,
          acceptanceRate: 72.3,
          submissionCalendar: buildSampleUnixCalendar(364, 3),
        },
      },
      codechef: {
        username: "demo_cc",
        lastSync: new Date().toISOString(),
        stats: {
          currentRating: 1485,
          highestRating: 1520,
          stars: "2★",
          globalRank: 18420,
          problemsSolved: 164,
          contestsParticipated: 6,
          heatMap: sampleHeatMap,
        },
      },
      codeforces: {
        username: "demo_cf",
        lastSync: new Date().toISOString(),
        stats: {
          rating: 1295,
          maxRating: 1340,
          rank: "pupil",
          problemsSolved: 118,
          contests: [
            { contestName: "Round 940", newRating: 1120, ratingChange: 60, rank: 8420 },
            { contestName: "Round 946", newRating: 1175, ratingChange: 55, rank: 6910 },
            { contestName: "Round 952", newRating: 1152, ratingChange: -23, rank: 7820 },
            { contestName: "Round 958", newRating: 1230, ratingChange: 78, rank: 5110 },
            { contestName: "Round 964", newRating: 1295, ratingChange: 65, rank: 4230 },
          ],
          submissions: cfSubs,
        },
      },
      hackerrank: {
        username: "demo_hr",
        lastSync: new Date().toISOString(),
        stats: {
          totalScore: 540,
          badges: [
            { name: "Problem Solving", stars: 4, points: 260, solved: 32 },
            { name: "SQL", stars: 3, points: 170, solved: 18 },
            { name: "Python", stars: 3, points: 110, solved: 14 },
          ],
          contests: [],
        },
      },
      geeksforgeeks: {
        username: "demo_gfg",
        lastSync: new Date().toISOString(),
        stats: {
          problemsSolved: 86,
          codingScore: 245,
          longestStreak: 14,
          potdsSolved: 22,
        },
      },
      github: {
        username: "demo-dev",
        lastSync: new Date().toISOString(),
        stats: {
          publicRepos: 19,
          totalContributions: sampleGhTotal,
          followers: 12,
          languages: { TypeScript: 9, Python: 6, JavaScript: 4 },
          contributionCalendar: { weeks: sampleGhWeeks },
        },
      },
    },
  }
}
