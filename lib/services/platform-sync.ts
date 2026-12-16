import { UserModel } from '@/lib/models/user'
import { aggregateStudentStats } from '@/lib/services/stats-aggregator'
import { detectNewAchievements } from '@/lib/services/achievements'
import { fetchLeetCodeStats } from '@/lib/platforms/leetcode'
import { fetchGitHubStats } from '@/lib/platforms/github'
import { fetchCodeChefStats } from '@/lib/platforms/codechef'
import { fetchCodeforcesStats } from '@/lib/platforms/codeforces'
import { fetchHackerRankStats } from '@/lib/platforms/hackerrank'
import { fetchHackerEarthStats } from '@/lib/platforms/hackerearth'
import { fetchGeeksforGeeksStats } from '@/lib/platforms/geeksforgeeks'
import { fetchAtCoderStats } from '@/lib/platforms/atcoder'
import { fetchSPOJStats } from '@/lib/platforms/spoj'
import { fetchKattisStats } from '@/lib/platforms/kattis'
import { fetchTopCoderStats } from '@/lib/platforms/topcoder'
import { fetchInterviewBitStats } from '@/lib/platforms/interviewbit'
import { fetchCSESStats } from '@/lib/platforms/cses'
import { fetchCodeStudioStats } from '@/lib/platforms/codestudio'
import { fetchExercismStats } from '@/lib/platforms/exercism'
import { fetchKaggleStats } from '@/lib/platforms/kaggle'
import { fetchUVaStats } from '@/lib/platforms/uva'
import { fetchGenericPlatformStats } from '@/lib/platforms/generic'
import type { StudentProfile } from '@/lib/types'

export interface PlatformSyncResult {
  platform: string
  success: boolean
  data?: any
  error?: string
}

export interface ActivityEvent {
  platform: string
  username: string
  type: 'problem_solved' | 'contest' | 'contribution' | 'rating_change' | 'platform_connected'
  title: string
  detail: string
  timestamp: Date
}

function generateActivityEvents(platformId: string, username: string, stats: any): ActivityEvent[] {
  const now = new Date()
  const events: ActivityEvent[] = []
  const name = platformId.charAt(0).toUpperCase() + platformId.slice(1)

  if (platformId === 'leetcode') {
    const total = stats.totalSolved || 0
    if (total > 0) events.push({ platform: platformId, username, type: 'problem_solved', title: `${total} problems solved on LeetCode`, detail: `Easy: ${stats.easySolved || 0} . Medium: ${stats.mediumSolved || 0} . Hard: ${stats.hardSolved || 0}`, timestamp: now })
  } else if (platformId === 'codeforces') {
    // Use real recent submissions
    const subs: any[] = stats.submissions || []
    const accepted = subs.filter((s: any) => s.verdict === 'OK').slice(0, 3)
    accepted.forEach((s: any) => {
      events.push({ platform: platformId, username, type: 'problem_solved', title: `Solved "${s.problem?.name || 'a problem'}" on Codeforces`, detail: `Rating: ${s.problem?.rating || 'unrated'} . ${s.language || ''}`, timestamp: new Date((s.creationTimeSeconds || Date.now() / 1000) * 1000) })
    })
    // Most recent contest
    const contests: any[] = stats.contests || []
    if (contests.length > 0) {
      const c = contests[0]
      events.push({ platform: platformId, username, type: 'contest', title: `Participated in "${c.contestName}"`, detail: `Rank: ${c.rank} . Rating: ${c.oldRating} -> ${c.newRating} (${c.ratingChange >= 0 ? '+' : ''}${c.ratingChange})`, timestamp: now })
    }
    if (stats.rating) events.push({ platform: platformId, username, type: 'rating_change', title: `Codeforces rating: ${stats.rating}`, detail: `Max rating: ${stats.maxRating || stats.rating} . Rank: ${stats.rank || 'unrated'}`, timestamp: now })
  } else if (platformId === 'github') {
    if (stats.totalContributions > 0) events.push({ platform: platformId, username, type: 'contribution', title: `${stats.totalContributions} contributions on GitHub`, detail: `${stats.publicRepos || 0} public repos . ${stats.followers || 0} followers`, timestamp: now })
    else if (stats.publicRepos > 0) events.push({ platform: platformId, username, type: 'contribution', title: `${stats.publicRepos} repositories on GitHub`, detail: `${stats.followers || 0} followers`, timestamp: now })
  } else if (platformId === 'codechef') {
    if (stats.currentRating) events.push({ platform: platformId, username, type: 'rating_change', title: `CodeChef rating: ${stats.currentRating} ${stats.stars || ''}`, detail: `Highest: ${stats.highestRating || stats.currentRating} . ${stats.problemsSolved || 0} problems solved`, timestamp: now })
  } else if (platformId === 'hackerrank') {
    const badges = stats.badges?.length || 0
    if (badges > 0) events.push({ platform: platformId, username, type: 'problem_solved', title: `${badges} badges earned on HackerRank`, detail: `${stats.certifications?.length || 0} certifications`, timestamp: now })
  } else if (platformId === 'geeksforgeeks') {
    const solved = stats.problemsSolved || stats.stats?.problemsSolved || 0
    const score = stats.codingScore || stats.score || 0
    if (solved > 0 || score > 0) events.push({ platform: platformId, username, type: 'problem_solved', title: `${solved} problems solved on GeeksforGeeks`, detail: `Coding score: ${score}`, timestamp: now })
  } else {
    const solved = stats.totalSolved || stats.problemsSolved || 0
    const rating = stats.rating || stats.currentRating || 0
    if (solved > 0) events.push({ platform: platformId, username, type: 'problem_solved', title: `${solved} problems solved on ${name}`, detail: rating > 0 ? `Rating: ${rating}` : '', timestamp: now })
    else if (rating > 0) events.push({ platform: platformId, username, type: 'rating_change', title: `${name} rating: ${rating}`, detail: '', timestamp: now })
  }

  return events
}

export class PlatformSyncService {
  static async syncUserPlatforms(userId: string, onlyPlatform?: string): Promise<PlatformSyncResult[]> {
    const user = await UserModel.findById(userId)
    if (!user || user.role !== 'student') {
      throw new Error('User not found or not a student')
    }

    const student = user as any // Use any to avoid type issues
    const results: PlatformSyncResult[] = []

    // Initialize linkedPlatforms if it doesn't exist
    if (!student.linkedPlatforms) {
      await UserModel.update(userId, { linkedPlatforms: {} })
      student.linkedPlatforms = {}
    }

    // Initialize stats if it doesn't exist
    if (!student.stats) {
      await UserModel.update(userId, { 
        stats: {
          totalProblems: 0,
          easyProblems: 0,
          mediumProblems: 0,
          hardProblems: 0,
          githubContributions: 0,
          contestsParticipated: 0,
          rating: 0
        }
      })
    }

    // Define predefined platforms with their fetch functions
    const predefinedPlatforms = {
      leetcode: fetchLeetCodeStats,
      codeforces: fetchCodeforcesStats,
      github: fetchGitHubStats,
      codechef: fetchCodeChefStats,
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
      uva: fetchUVaStats
    }

    // Sync all linked platforms (both predefined and custom)
    for (const [platformId, platformData] of Object.entries(student.linkedPlatforms || {})) {
      if (onlyPlatform && platformId !== onlyPlatform) continue
      const pd = platformData as any

      try {
        const platformKey = platformId.toLowerCase()
        const isGeeksforGeeks = platformKey === 'geeksforgeeks' || platformKey.includes('geek')
        const fetchFunction = isGeeksforGeeks
          ? predefinedPlatforms.geeksforgeeks
          : predefinedPlatforms[platformKey as keyof typeof predefinedPlatforms]

        const rawUsername = String(pd?.username || (typeof platformData === 'string' ? platformData : '')).trim()
        const expectedHosts: Record<string, string[]> = {
          leetcode: ['leetcode.com'], github: ['github.com'], codeforces: ['codeforces.com'],
          codechef: ['codechef.com'], hackerrank: ['hackerrank.com'], hackerearth: ['hackerearth.com'],
          geeksforgeeks: ['geeksforgeeks.org'], atcoder: ['atcoder.jp'], spoj: ['spoj.com'],
          kattis: ['kattis.com'], topcoder: ['topcoder.com'], interviewbit: ['interviewbit.com'],
          cses: ['cses.fi'], codestudio: ['codingninjas.com', 'naukri.com'],
          exercism: ['exercism.org'], kaggle: ['kaggle.com'], uva: ['onlinejudge.org'],
        }
        const isUrl = /^https?:\/\//i.test(rawUsername)
        let validProfileInput = rawUsername.length > 0
        let fetchUsername = rawUsername
        if (isUrl) {
          try {
            const parsed = new URL(rawUsername)
            const hosts = expectedHosts[platformKey] || []
            const customHost = pd?.platformUrl ? new URL(pd.platformUrl).hostname : null
            const hostAllowed = hosts.some(host => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)) ||
              (!fetchFunction && customHost && parsed.hostname === customHost)
            validProfileInput = parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port && Boolean(hostAllowed)
            const segments = parsed.pathname.split('/').filter(Boolean)
            fetchUsername = (segments.pop() || '').replace(/^@/, '')
            if (platformKey === 'github' && segments.length === 0) fetchUsername = parsed.pathname.split('/').filter(Boolean)[0] || ''
            validProfileInput = validProfileInput && fetchUsername.length > 0
          } catch {
            validProfileInput = false
          }
        } else if (rawUsername.includes('/') || /\s/.test(rawUsername)) {
          validProfileInput = false
        }
        if (!validProfileInput) {
          const error = rawUsername ? 'Profile URL does not match the selected platform or username is invalid' : 'Username is required'
          const status = pd?.stats ? 'refresh_failed' : 'not_synced'
          await UserModel.update(userId, {
            [`linkedPlatforms.${platformId}.syncStatus`]: status,
            [`linkedPlatforms.${platformId}.syncError`]: error,
            [`linkedPlatforms.${platformId}.lastSyncAttempt`]: new Date(),
          })
          results.push({ platform: platformId, success: false, error })
          continue
        }

        await UserModel.update(userId, {
          [`linkedPlatforms.${platformId}.syncStatus`]: 'syncing',
          [`linkedPlatforms.${platformId}.syncError`]: null,
          [`linkedPlatforms.${platformId}.lastSyncAttempt`]: new Date(),
        })

        const fetchPromise = fetchFunction
          ? fetchFunction(fetchUsername)
          : fetchGenericPlatformStats(platformId, fetchUsername, pd.platformUrl)
        let timeoutId: ReturnType<typeof setTimeout> | undefined
        let stats = null
        try {
          stats = await Promise.race([
            fetchPromise,
            new Promise<null>((_, reject) => {
              timeoutId = setTimeout(() => reject(new Error('Platform request timed out after 20 seconds')), 20_000)
            }),
          ])
        } finally {
          if (timeoutId) clearTimeout(timeoutId)
        }

        if (stats) {
          const newEvents = generateActivityEvents(platformId, pd.username, stats)

          // Single atomic update - avoids race conditions and ensures stats object
          // (which may contain arrays like badges[]) is stored correctly
          await UserModel.update(userId, {
            [`linkedPlatforms.${platformId}.lastSync`]: new Date(),
            [`linkedPlatforms.${platformId}.lastSuccessfulSync`]: new Date(),
            [`linkedPlatforms.${platformId}.syncStatus`]: 'synced',
            [`linkedPlatforms.${platformId}.syncError`]: null,
            [`linkedPlatforms.${platformId}.stats`]: stats,
            [`linkedPlatforms.${platformId}.isActive`]: true,
          })

          // Prepend new events to recentActivity array (keep last 20)
          if (newEvents.length > 0) {
            const existing = (student.recentActivity || []) as any[]
            const merged = [...newEvents, ...existing.filter((e: any) => e.platform !== platformId)]
            await UserModel.update(userId, { recentActivity: merged.slice(0, 20) })
          }

          // Detect and save newly earned achievements
          const freshStudent = await UserModel.findById(userId)
          if (freshStudent) {
            const updatedAchievements = detectNewAchievements(freshStudent, platformId)
            if (updatedAchievements !== (freshStudent as any).achievements) {
              await UserModel.update(userId, { achievements: updatedAchievements })
              // Keep student in sync for subsequent platform loops
              ;(student as any).achievements = updatedAchievements
            }
          }

          results.push({ platform: platformId, success: true, data: stats })
        } else {

          const error = 'Unable to fetch data. The profile may be private, unavailable, or rate limited.'
          const previousStats = pd.stats
          const status = previousStats ? 'refresh_failed' : 'not_synced'
          await UserModel.update(userId, {
            [`linkedPlatforms.${platformId}.syncStatus`]: status,
            [`linkedPlatforms.${platformId}.syncError`]: error,
            [`linkedPlatforms.${platformId}.lastSyncAttempt`]: new Date(),
            // Keep the last successful stats and timestamp unchanged.
          })

          results.push({ platform: platformId, success: false, error })
        }
      } catch (error: any) {
        console.error(`Error syncing ${platformId}:`, error)
        const message = error instanceof Error ? error.message : 'Unknown platform sync error'
        const previousStats = pd.stats
        const status = previousStats ? 'refresh_failed' : 'not_synced'
        try {
          await UserModel.update(userId, {
            [`linkedPlatforms.${platformId}.syncStatus`]: status,
            [`linkedPlatforms.${platformId}.syncError`]: message,
            [`linkedPlatforms.${platformId}.lastSyncAttempt`]: new Date(),
          })
        } catch (statusError) {
          console.error(`Unable to save ${platformId} sync status:`, statusError)
        }
        results.push({ platform: platformId, success: false, error: message })
      }
    }

    // -- Aggregate all platform stats into user.stats ----------------------
    try {
      await aggregateStudentStats(userId)
    } catch (aggError) {
      console.error('Failed to aggregate stats:', aggError)
    }

    return results
  }

  static async linkPlatform(userId: string, platform: string, username: string, platformUrl?: string): Promise<boolean> {
    try {
      const updateData: Record<string, any> = {}
      updateData[`linkedPlatforms.${platform}`] = {
        username,
        linkedAt: new Date(),
        isActive: true,
        syncStatus: 'not_synced',
        syncError: null,
        platformUrl: platformUrl // Store platform URL for custom platforms
      }

      await UserModel.update(userId, updateData)
      
      // Immediately sync the new platform
      await this.syncUserPlatforms(userId)
      
      return true
    } catch (error) {
      console.error('Error linking platform:', error)
      return false
    }
  }

  static async unlinkPlatform(userId: string, platform: string): Promise<boolean> {
    try {
      const updateData: Record<string, any> = {}
      updateData[`linkedPlatforms.${platform}`] = null

      await UserModel.update(userId, updateData)
      return true
    } catch (error) {
      console.error('Error unlinking platform:', error)
      return false
    }
  }

  static async scheduleSync(userId: string): Promise<void> {
    // This would integrate with a job queue system like Bull or Agenda
    // For now, we'll just sync immediately
    await this.syncUserPlatforms(userId)
  }
}