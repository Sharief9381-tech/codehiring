"use client"

import { useState, useCallback, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AddPlatformDialog } from "@/components/student/add-platform-dialog"
import { Code, GitBranch, Trophy, Globe, ExternalLink, Trash2, Check, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { useRouter } from "next/navigation"

interface PlatformsPageClientProps {
  student: any
}

// Dynamic color palette (same as dashboard)
const availableColors = [
  '#f97316', '#f59e0b', '#10b981', '#64748b', '#3b82f6',
  '#8b5cf6', '#ef4444', '#06b6d4', '#84cc16', '#f472b6',
  '#a855f7', '#22c55e',
]

function getUniquePlatformColor(platformId: string, allPlatforms: string[]) {
  const idx = allPlatforms.indexOf(platformId)
  return availableColors[idx % availableColors.length]
}

export function PlatformsPageClient({ student: initialStudent }: PlatformsPageClientProps) {
  const [student, setStudent] = useState(initialStudent)
  const [syncing, setSyncing] = useState(false)
  const [syncingPlatform, setSyncingPlatform] = useState<string | null>(null)
  const router = useRouter()

  const linkedPlatforms: Record<string, any> = student?.linkedPlatforms || {}
  const connectedIds = Object.keys(linkedPlatforms).filter(k => linkedPlatforms[k])

  // Auto-sync on mount if any platform has no stats yet
  useEffect(() => {
    const now = Date.now()
    const refreshIntervalMs = 24 * 60 * 60 * 1000
    const needsRefresh = connectedIds.some(id => {
      const p = linkedPlatforms[id]
      if (!p) return false
      if (!p.stats || Object.keys(p.stats).length === 0) return true
      const lastSuccess = p.lastSuccessfulSync || p.lastSync
      const lastSuccessTime = lastSuccess ? new Date(lastSuccess).getTime() : 0
      return !Number.isFinite(lastSuccessTime) || now - lastSuccessTime >= refreshIntervalMs
    })
    if (needsRefresh && !syncing) {
      setSyncing(true)
      fetch("/api/platforms/sync", { method: "POST" })
        .then(r => r.json())
        .then(data => {
          if (data.linkedPlatforms) {
            setStudent((prev: any) => ({ ...prev, linkedPlatforms: data.linkedPlatforms }))
          } else {
            refreshStudent()
          }
          router.refresh()
        })
        .catch(() => {})
        .finally(() => setSyncing(false))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const refreshStudent = useCallback(async () => {
    const res = await fetch("/api/auth/user", { cache: "no-store" })
    if (res.ok) {
      const data = await res.json()
      if (data.user) setStudent(data.user)
    }
    // Invalidate the server component cache so dashboard reflects changes
    router.refresh()
  }, [router])

  const handleUnlink = async (platformId: string, platformName: string) => {
    try {
      const res = await fetch("/api/platforms/link", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: platformId }),
      })
      if (res.ok) {
        toast.success(`Unlinked ${platformName}`)
        await refreshStudent()
      } else {
        toast.error("Failed to unlink platform")
      }
    } catch {
      toast.error("Failed to unlink platform")
    }
  }

  const handleSyncPlatform = async (platformId: string) => {
    setSyncingPlatform(platformId)
    try {
      const res = await fetch(`/api/platforms/sync?platform=${encodeURIComponent(platformId)}`, { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Refresh failed")
      if (data.linkedPlatforms) setStudent((prev: any) => ({ ...prev, linkedPlatforms: data.linkedPlatforms }))
      const result = data.results?.[0]
      if (result?.success) toast.success(`${platformId} refreshed`)
      else toast.warning(result?.error || `${platformId} could not be refreshed`)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Refresh failed")
    } finally { setSyncingPlatform(null) }
  }

  const handleSyncAll = async () => {
    setSyncing(true)
    try {
      const res = await fetch("/api/platforms/sync", { method: "POST" })
      if (res.ok) {
        const data = await res.json()
        if (data.linkedPlatforms) {
          setStudent((prev: any) => ({ ...prev, linkedPlatforms: data.linkedPlatforms }))
        } else {
          await refreshStudent()
        }
        const failedPlatforms = Array.isArray(data.results) ? data.results.filter((result: any) => !result.success).map((result: any) => result.platform) : []
        const failed = data.summary?.failed ?? failedPlatforms.length
        const displayNames: Record<string, string> = { leetcode: "LeetCode", codechef: "CodeChef" }
        const failedNames = failedPlatforms.map((id: string) => displayNames[id] || id)
        toast[failed > 0 ? "warning" : "success"](failed > 0 ? "Sync completed. Unavailable: " + (failedNames.length ? failedNames.join(", ") : failed + " platform(s)") : "All " + (data.summary?.successful ?? 0) + " platforms synced")
        // Invalidate server cache so dashboard picks up fresh stats
        router.refresh()
      } else {
        toast.error("Sync failed")
      }
    } catch {
      toast.error("Sync failed")
    } finally {
      setSyncing(false)
    }
  }

  const handlePlatformAdded = useCallback(async () => {
    await new Promise(r => setTimeout(r, 800))
    await refreshStudent()
    toast.success("Platform connected!")
  }, [refreshStudent])

  const renderCard = (platformId: string, platformData: any) => {
    if (!platformData) return null

    const platformColor = getUniquePlatformColor(platformId, connectedIds)

    const platformConfigs: Record<string, any> = {
      leetcode:     { name: "LeetCode",         icon: Code,      getSummary: (s: any) => s?.totalSolved == null ? 'Not available' : `${s.totalSolved} solved`,          getProfileUrl: (u: string) => `https://leetcode.com/u/${u}/` },
      codechef:     { name: "CodeChef",          icon: Code,      getSummary: (s: any) => s?.stars ?? 'Not available',                         getProfileUrl: (u: string) => `https://www.codechef.com/users/${u}` },
      hackerrank:   { name: "HackerRank",        icon: Trophy,    getSummary: (s: any) => Array.isArray(s?.badges) ? `${s.badges.length} badges` : 'Not available',       getProfileUrl: (u: string) => `https://www.hackerrank.com/profile/${u}` },
      github:       { name: "GitHub",            icon: GitBranch, getSummary: (s: any) => s?.publicRepos == null ? 'Not available' : `${s.publicRepos} repos`,           getProfileUrl: (u: string) => `https://github.com/${u}` },
      codeforces:   { name: "Codeforces",        icon: Trophy,    getSummary: (s: any) => s?.rating == null ? 'Not available' : `${s.rating} rating`,               getProfileUrl: (u: string) => `https://codeforces.com/profile/${u}` },
      hackerearth:  { name: "HackerEarth",       icon: Code,      getSummary: (s: any) => s?._apiLimited && s?.problemsSolved == null ? 'Stats restricted' : s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`, getProfileUrl: (u: string) => `https://www.hackerearth.com/@${u}` },
      geeksforgeeks:{ name: "GeeksforGeeks",     icon: Globe,     getSummary: (s: any) => (s?.codingScore ?? s?.score) == null ? 'Not available' : `${s.codingScore ?? s.score} score`, getProfileUrl: (u: string) => `https://auth.geeksforgeeks.org/user/${u}/profile` },
      atcoder:      { name: "AtCoder",           icon: Trophy,    getSummary: (s: any) => s?.rating == null ? 'Not available' : `${s.rating} rating`,               getProfileUrl: (u: string) => `https://atcoder.jp/users/${u}` },
      spoj:         { name: "SPOJ",              icon: Code,      getSummary: (s: any) => s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`,       getProfileUrl: (u: string) => `https://www.spoj.com/users/${u}/` },
      kattis:       { name: "Kattis",            icon: Trophy,    getSummary: (s: any) => s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`,       getProfileUrl: (u: string) => `https://open.kattis.com/users/${u}` },
      topcoder:     { name: "TopCoder",          icon: Trophy,    getSummary: (s: any) => s?.rating == null ? 'Not available' : `${s.rating} rating`,               getProfileUrl: (u: string) => `https://www.topcoder.com/members/${u}` },
      interviewbit: { name: "InterviewBit",      icon: Code,      getSummary: (s: any) => s?._apiLimited && s?.problemsSolved == null ? 'Stats restricted' : s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`, getProfileUrl: (u: string) => `https://www.interviewbit.com/profile/${u}` },
      cses:         { name: "CSES Problem Set",  icon: Trophy,    getSummary: (s: any) => s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`,       getProfileUrl: (u: string) => `https://cses.fi/user/${u}` },
      codestudio:   { name: "CodeStudio",        icon: Code,      getSummary: (s: any) => s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`,       getProfileUrl: (u: string) => `https://www.codingninjas.com/studio/profile/${u}` },
      exercism:     { name: "Exercism",          icon: Globe,     getSummary: (s: any) => s?.completedExercises == null ? 'Not available' : `${s.completedExercises} exercises`, getProfileUrl: (u: string) => `https://exercism.org/profiles/${u}` },
      kaggle:       { name: "Kaggle",            icon: Trophy,    getSummary: (s: any) => s?.tier == null ? 'Not available' : `${s.tier} tier`,            getProfileUrl: (u: string) => `https://www.kaggle.com/${u}` },
      uva:          { name: "UVa Online Judge",  icon: Code,      getSummary: (s: any) => s?.problemsSolved == null ? 'Not available' : `${s.problemsSolved} solved`,       getProfileUrl: (u: string) => `https://uhunt.onlinejudge.org/id/${u}` },
    }

    const config = platformConfigs[platformId] || {
      name: platformId.charAt(0).toUpperCase() + platformId.slice(1),
      icon: Globe,
      getSummary: (s: any) => s?.totalSolved ? `${s.totalSolved} solved` : s?.rating ? `${s.rating} rating` : 'Connected',
      getProfileUrl: (u: string) => platformData?.platformUrl || '#',
    }

    const IconComponent = config.icon
    const syncStatus = platformData?.syncStatus || (platformData?.stats ? 'synced' : 'not_synced')
    const statusLabels: Record<string, string> = {
      synced: 'Synced', syncing: 'Syncing', refresh_failed: 'Refresh failed',
      failed: 'Invalid profile', not_synced: 'Not synced',
    }
    const statusStyles: Record<string, string> = {
      synced: 'bg-emerald-500/10 text-emerald-400',
      syncing: 'bg-blue-500/10 text-blue-400',
      refresh_failed: 'bg-amber-500/10 text-amber-400',
      failed: 'bg-red-500/10 text-red-400',
      not_synced: 'bg-gray-500/10 text-gray-400',
    }
    const stats = (platformData && typeof platformData === 'object' && 'stats' in platformData) ? platformData.stats : null
    let username = typeof platformData === 'object' && platformData?.username ? platformData.username : (typeof platformData === 'string' ? platformData : 'username')
    username = username
      .replace(/^https?:\/\/[^\/]+\//, '')
      .replace(/^u\//, '')
      .replace(/^profile\//, '')
      .replace(/^users\//, '')
      .replace(/^@/, '')
      .replace(/\/$/, '')

    const safeNum = (n: any, fallback = 'N/A') => (n == null || n === 0) ? (n === 0 ? '0' : fallback) : n.toLocaleString('en-US')

    return (
      <Card
        key={platformId}
        className="bg-card border-l-4 text-foreground relative h-80 w-full hover:shadow-md transition-shadow"
        style={{ borderLeftColor: platformColor }}
      >
        <CardContent className="p-6 pb-14 h-full flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: platformColor }}>
                <IconComponent className="h-4 w-4 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="font-semibold text-white truncate">{config.name}</h4>
                <p className="text-xs text-gray-400 truncate">@{username}</p>
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-sm font-medium text-white">{stats ? config.getSummary(stats) : 'Not available'}</p>
            </div>
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge className={statusStyles[syncStatus] || statusStyles.not_synced}>{statusLabels[syncStatus] || 'Not synced'}</Badge>
            {platformData?.lastSuccessfulSync && <span className="text-[10px] text-gray-500">Last successful sync: {new Date(platformData.lastSuccessfulSync).toLocaleString()}</span>}
            {platformData?.lastSyncAttempt && <span className="text-[10px] text-gray-500">Last attempt: {new Date(platformData.lastSyncAttempt).toLocaleString()}</span>}
            {platformData?.syncError && <span className="text-[10px] text-amber-400">{platformData.syncError}</span>}
          </div>
          {/* Stats body */}
          <div className="flex-1 space-y-1 overflow-hidden">
            {!stats || Object.keys(stats).length === 0 ? (
              <div className="text-center py-8 text-xs text-gray-400">
                {syncStatus === 'syncing' ? 'Fetching latest stats...' : 'No statistics available from this profile.'}
              </div>
            ) : stats?._apiLimited && !stats?.problemsSolved && !stats?.score && !stats?.rating ? (
              /* Profile verified but stats not publicly accessible */
              <div className="flex flex-col items-center justify-center py-5 gap-3 text-center">
                <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <Check className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-200">Statistics unavailable</p>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed px-1">
                    {platformId === 'interviewbit'
                      ? 'InterviewBit stats require login €" all their data APIs are auth-only. Your profile is linked and counts toward your score.'
                      : 'Stats are loaded client-side and not publicly accessible. Your profile is linked.'}
                  </p>
                </div>
                <a
                  href={config.getProfileUrl(username)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 border border-blue-400/20 rounded-lg px-3 py-1.5 transition-colors hover:bg-blue-500/5"
                >
                  Open Profile <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ) : (
              <div className="space-y-4">

                {platformId === 'leetcode' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Problems Solved</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.easySolved ?? 'Not available'}</div><div className="text-xs text-gray-400">Easy</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-yellow-400">{stats.mediumSolved ?? 'Not available'}</div><div className="text-xs text-gray-400">Medium</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-red-400">{stats.hardSolved ?? 'Not available'}</div><div className="text-xs text-gray-400">Hard</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/12" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-blue-400">{safeNum(stats.ranking)}</div><div className="text-xs text-gray-400">Global Ranking</div></div></div>
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-purple-400">{stats.contributionPoints ?? 'Not available'}</div><div className="text-xs text-gray-400">Contribution Points</div></div></div>
                      <div className="w-1/12" />
                    </div></div>
                  </>
                )}

                {platformId === 'codechef' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Coding Performance</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-orange-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.currentRating ?? "Not available"}</div><div className="text-xs text-gray-400">Current Rating</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-yellow-400">{stats.stars ?? 'Not available'}</div><div className="text-xs text-gray-400">Stars</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/12" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-red-400">{stats.highestRating ?? "Not available"}</div><div className="text-xs text-gray-400">Highest Rating</div></div></div>
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-purple-400">{safeNum(stats.globalRank)}</div><div className="text-xs text-gray-400">Global Rank</div></div></div>
                      <div className="w-1/12" />
                    </div></div>
                  </>
                )}

                {platformId === 'geeksforgeeks' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">GeeksforGeeks Performance</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-orange-400">{stats.codingScore ?? stats.score ?? 'Not available'}</div><div className="text-xs text-gray-400">Coding Score</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{stats.instituteRank ?? 'Not available'}</div><div className="text-xs text-gray-400">Institute Rank</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-green-400">{stats.currentStreak ?? 'Not available'}</div><div className="text-xs text-gray-400">Current Streak</div></div></div>
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-cyan-400">{stats.potdsSolved ?? 'Not available'}</div><div className="text-xs text-gray-400">POTDs Solved</div></div></div>
                      <div className="w-1/6" />
                    </div></div>
                  </>
                )}

                {platformId === 'hackerrank' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Achievements Overview</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-yellow-400">{(Array.isArray(stats.badges) ? stats.badges.length : 'Not available')}</div><div className="text-xs text-gray-400">Badges</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{(Array.isArray(stats.certifications) ? stats.certifications.length : 'Not available')}</div><div className="text-xs text-gray-400">Certifications</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{(Array.isArray(stats.skills) ? stats.skills.length : 'Not available')}</div><div className="text-xs text-gray-400">Skills</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/12" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-green-400">{stats.totalScore ?? 'Not available'}</div><div className="text-xs text-gray-400">Total Score</div></div></div>
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-orange-400">{safeNum(stats.globalRank)}</div><div className="text-xs text-gray-400">Global Rank</div></div></div>
                      <div className="w-1/12" />
                    </div></div>
                  </>
                )}

                {platformId === 'github' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Development Activity</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.totalContributions ?? 'Not available'}</div><div className="text-xs text-gray-400">Contributions</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.publicRepos ?? 'Not available'}</div><div className="text-xs text-gray-400">Repositories</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{safeNum(stats.followers)}</div><div className="text-xs text-gray-400">Followers</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/12" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-yellow-400">{(stats.languages && typeof stats.languages === 'object' ? Object.keys(stats.languages).length : 'Not available')}</div><div className="text-xs text-gray-400">Languages</div></div></div>
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-orange-400">{safeNum(stats.following)}</div><div className="text-xs text-gray-400">Following</div></div></div>
                      <div className="w-1/12" />
                    </div></div>
                  </>
                )}

                {platformId === 'codeforces' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Competitive Programming</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-orange-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.rating ?? 'Not available'}</div><div className="text-xs text-gray-400">Rating</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{(Array.isArray(stats.contests) ? stats.contests.length : 'Not available')}</div><div className="text-xs text-gray-400">Contests</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/12" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-red-400">{stats.maxRating ?? 'Not available'}</div><div className="text-xs text-gray-400">Max Rating</div></div></div>
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-green-400">{stats.rank ?? 'Not available'}</div><div className="text-xs text-gray-400">Rank</div></div></div>
                      <div className="w-1/12" />
                    </div></div>
                  </>
                )}

                {platformId === 'hackerearth' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Coding Performance</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.rating ?? 'Not available'}</div><div className="text-xs text-gray-400">Rating</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{(Array.isArray(stats.contests) ? stats.contests.length : 'Not available')}</div><div className="text-xs text-gray-400">Contests</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/12" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-red-400">{stats.maxRating ?? 'Not available'}</div><div className="text-xs text-gray-400">Max Rating</div></div></div>
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-yellow-400">{safeNum(stats.globalRank)}</div><div className="text-xs text-gray-400">Global Rank</div></div></div>
                      <div className="w-1/12" />
                    </div></div>
                    {stats._apiLimited && (
                      <p className="text-[10px] text-amber-400/70 text-center">š  Stats from page meta . HackerEarth API is private</p>
                    )}
                  </>
                )}

                {platformId === 'atcoder' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Competitive Programming</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.rating ?? 'Not available'}</div><div className="text-xs text-gray-400">Rating</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{(Array.isArray(stats.contests) ? stats.contests.length : 'Not available')}</div><div className="text-xs text-gray-400">Contests</div></div>
                      </div>
                    </div>
                    <div className="flex justify-center"><div className="flex w-full">
                      <div className="w-1/6" />
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-orange-400">{stats.highestRating ?? "Not available"}</div><div className="text-xs text-gray-400">Highest Rating</div></div></div>
                      <div className="w-1/3 flex justify-center"><div className="text-center"><div className="text-sm font-bold text-cyan-400">{stats.rank ?? 'Not available'}</div><div className="text-xs text-gray-400">Rank</div></div></div>
                      <div className="w-1/6" />
                    </div></div>
                  </>
                )}

                {platformId === 'spoj' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Judge Performance</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.score ?? 'Not available'}</div><div className="text-xs text-gray-400">Score</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{stats.rank ?? stats.worldRank ?? 'Not available'}</div><div className="text-xs text-gray-400">World Rank</div></div>
                      </div>
                    </div>
                  </>
                )}

                {platformId === 'kattis' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Contest Performance</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.score ?? 'Not available'}</div><div className="text-xs text-gray-400">Score</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{stats.rank ?? 'Not available'}</div><div className="text-xs text-gray-400">Rank</div></div>
                      </div>
                    </div>
                  </>
                )}

                {platformId === 'interviewbit' && (
                  <>
                    <div>
                      <p className="text-xs text-gray-400">Interview Prep</p>
                      <div className="flex justify-between items-end">
                        <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.problemsSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Solved</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.score ?? 'Not available'}</div><div className="text-xs text-gray-400">Score</div></div>
                        <div className="text-center"><div className="text-lg font-bold text-purple-400">{stats.rank ?? 'Not available'}</div><div className="text-xs text-gray-400">Rank</div></div>
                      </div>
                    </div>
                    {stats.streakDays != null && stats.streakDays > 0 && (
                      <div className="flex justify-center">
                        <div className="text-center"><div className="text-sm font-bold text-orange-400">{stats.streakDays}</div><div className="text-xs text-gray-400">Day Streak</div></div>
                      </div>
                    )}
                    {stats._apiLimited && (
                      <p className="text-[10px] text-amber-400/70 text-center">š  Stats via page scraping . InterviewBit API is private</p>
                    )}
                  </>
                )}

                {!['leetcode','codechef','hackerrank','github','codeforces','hackerearth','geeksforgeeks','atcoder','spoj','kattis','topcoder','interviewbit','cses','codestudio','exercism','kaggle','uva'].includes(platformId) && (
                  <div>
                    <p className="text-xs text-gray-400">Platform Performance</p>
                    <div className="flex justify-between items-end">
                      <div className="text-center"><div className="text-lg font-bold text-blue-400">{stats.problemsSolved ?? stats.totalSolved ?? "Not available"}</div><div className="text-xs text-gray-400">Problems</div></div>
                      <div className="text-center"><div className="text-lg font-bold text-green-400">{stats.rating ?? stats.score ?? "Not available"}</div><div className="text-xs text-gray-400">Rating</div></div>
                      <div className="text-center"><div className="text-lg font-bold text-purple-400">{stats.rank ?? stats.globalRank ?? "Not available"}</div><div className="text-xs text-gray-400">Rank</div></div>
                    </div>
                  </div>
                )}

              </div>
            )}
          </div>
        </CardContent>

        {/* Footer actions: view, refresh, unlink */}
        <div className="absolute bottom-0 left-0 right-0 p-2 border-t border-gray-700 bg-gray-800/50">
          <div className="flex items-center justify-between">
            <a
              href={config.getProfileUrl(username)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-blue-400 hover:text-blue-300 hover:underline transition-colors"
            >
              View Details <ExternalLink className="h-4 w-4" />
            </a>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => handleSyncPlatform(platformId)} disabled={syncing || syncingPlatform === platformId} title={`Refresh ${config.name}`} className="p-2">
                <RefreshCw className={`h-4 w-4 ${syncingPlatform === platformId ? "animate-spin" : ""}`} />
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleUnlink(platformId, config.name)}
              className="text-red-400 hover:text-red-300 hover:bg-red-900/20 p-2"
              title={`Unlink ${config.name}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {connectedIds.length} platform{connectedIds.length !== 1 ? "s" : ""} connected
        </p>
        <div className="flex gap-2">
          {connectedIds.length > 0 && (
            <Button variant="outline" size="sm" className="gap-2" onClick={handleSyncAll} disabled={syncing || Boolean(syncingPlatform)}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync All"}
            </Button>
          )}
          <AddPlatformDialog onPlatformAdded={handlePlatformAdded} connectedPlatforms={connectedIds} />
        </div>
      </div>

      {/* Empty state */}
      {connectedIds.length === 0 ? (
        <Card>
          <CardContent className="text-center py-16">
            <Code className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-xl font-semibold mb-2">No Platforms Connected</h3>
            <p className="text-muted-foreground mb-6">Connect your coding platforms to track your progress</p>
            <AddPlatformDialog onPlatformAdded={handlePlatformAdded} connectedPlatforms={[]} />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {connectedIds.map(platformId => renderCard(platformId, linkedPlatforms[platformId]))}
        </div>
      )}

      {/* Problems by Platform - segmented colour bar with hover tooltip */}
      {connectedIds.length > 0 && (() => {
        const COLORS: Record<string, string> = {
          leetcode: '#f59e0b', geeksforgeeks: '#0d9488', atcoder: '#8b5cf6',
          codeforces: '#3b82f6', codechef: '#f97316', hackerrank: '#22c55e',
          hackerearth: '#6366f1', spoj: '#f43f5e', kattis: '#ec4899',
          cses: '#84cc16', interviewbit: '#06b6d4', github: '#10b981',
        }
        const bars = connectedIds.map(pid => {
          const pdata = linkedPlatforms[pid]
          if (!pdata || typeof pdata !== 'object') return null
          const s = 'stats' in pdata ? (pdata as any).stats : null
          const rawSolved = s ? (s.totalSolved ?? s.problemsSolved ?? s.completedExercises) : null
          const solved = typeof rawSolved === 'number' && Number.isFinite(rawSolved) ? rawSolved : null
          if (solved === null) return null
          // difficulty breakdown if available
          const easy   = s?.easySolved   ?? s?.easyCount   ?? 0
          const medium = s?.mediumSolved ?? s?.mediumCount ?? 0
          const hard   = s?.hardSolved   ?? s?.hardCount   ?? 0
          return {
            pid,
            name: pid.charAt(0).toUpperCase() + pid.slice(1),
            solved,
            easy, medium, hard,
            color: COLORS[pid] || '#94a3b8',
          }
        }).filter(Boolean) as { pid: string; name: string; solved: number; easy: number; medium: number; hard: number; color: string }[]

        if (bars.length === 0) return null
        bars.sort((a, b) => b.solved - a.solved)

        return (
          <Card>
            <CardContent className="p-5">
              <p className="text-sm font-semibold text-foreground mb-1">Reported Problems by Platform</p>
              <p className="text-xs text-muted-foreground mb-4">Counts are platform-reported and may overlap; no combined unique total is calculated.</p>

              {/* Per-platform rows with hover tooltip */}
              <div className="space-y-2.5">
                {bars.map(p => (
                  <div key={p.pid} className="group relative flex items-center gap-3 cursor-pointer">
                    <span className="text-xs font-medium text-foreground w-28 shrink-0 truncate">{p.name}</span>
                    <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden flex">
                      {/* If difficulty data available - stacked Easy/Med/Hard colours */}
                      {(p.easy > 0 || p.medium > 0 || p.hard > 0) ? (
                        <>
                          {p.easy   > 0 && <div className="h-full bg-emerald-500" style={{ width: `${(p.easy   / p.solved) * 100}%` }} />}
                          {p.medium > 0 && <div className="h-full bg-amber-500"   style={{ width: `${(p.medium / p.solved) * 100}%` }} />}
                          {p.hard   > 0 && <div className="h-full bg-red-500"     style={{ width: `${(p.hard   / p.solved) * 100}%` }} />}
                          {/* remaining = unrated */}
                          {(p.easy + p.medium + p.hard) < p.solved && (
                            <div className="h-full bg-slate-400" style={{ width: `${((p.solved - p.easy - p.medium - p.hard) / p.solved) * 100}%` }} />
                          )}
                        </>
                      ) : (
                        /* No difficulty data - single platform colour */
                        <div className="h-full rounded-full" style={{ width: `${(p.solved / bars[0].solved) * 100}%`, backgroundColor: p.color }} />
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground w-12 text-right shrink-0">{p.solved.toLocaleString()}</span>
                    {/* Hover tooltip */}
                    <div className="absolute left-28 right-12 bottom-full mb-1.5 hidden group-hover:flex items-center gap-2 bg-popover border border-border rounded-lg px-3 py-1.5 shadow-lg z-10 pointer-events-none">
                      <span className="text-[10px] font-semibold text-foreground">{p.name}:</span>
                      {(p.easy > 0 || p.medium > 0 || p.hard > 0) ? (
                        <>
                          <span className="text-[10px] text-emerald-500 font-medium">Easy {p.easy}</span>
                          <span className="text-muted-foreground/40">.</span>
                          <span className="text-[10px] text-amber-500 font-medium">Med {p.medium}</span>
                          <span className="text-muted-foreground/40">.</span>
                          <span className="text-[10px] text-red-500 font-medium">Hard {p.hard}</span>
                        </>
                      ) : (
                        <span className="text-[10px] text-muted-foreground">{p.solved.toLocaleString()} problems</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-muted-foreground mt-3">Hover a bar for available difficulty details.</p>
            </CardContent>
          </Card>
        )
      })()}
    </div>
  )
}
