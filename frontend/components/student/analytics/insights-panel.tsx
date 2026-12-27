"use client"

import Link from "next/link"
import { ArrowRight, CheckCircle2, Flame, Sparkles, Target, TrendingUp } from "lucide-react"
import type { DsaTopicRow, PeriodMetrics } from "./helpers"
import { DATE_RANGE_LABELS, type DateRangeKey } from "./helpers"

interface InsightsPanelProps {
  strongestTopics: DsaTopicRow[]
  weakestTopics: DsaTopicRow[]
  period: PeriodMetrics
  range: DateRangeKey
  totalSolved: number | null
  effectiveSolved: number
  contestsCount: number | null
  githubContribs: number | null
  hasDifficulty: boolean
  hardSolved: number
  mediumSolved: number
}

interface InsightItem {
  id: string
  tone: "success" | "warning" | "primary" | "neutral"
  icon: React.ComponentType<{ className?: string }>
  title: string
  detail: string
  ctaLabel?: string
  href?: string
}

const TONE_CLASS: Record<InsightItem["tone"], string> = {
  success: "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-600 dark:text-emerald-400",
  warning: "border-amber-500/25 bg-amber-500/[0.06] text-amber-600 dark:text-amber-400",
  primary: "border-violet-500/25 bg-violet-500/[0.06] text-violet-600 dark:text-violet-400",
  neutral: "border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.03] text-foreground",
}

export function InsightsPanel({
  strongestTopics,
  weakestTopics,
  period,
  range,
  totalSolved,
  effectiveSolved,
  contestsCount,
  githubContribs,
  hasDifficulty,
  hardSolved,
  mediumSolved,
}: InsightsPanelProps) {
  const insights: InsightItem[] = []

  if (strongestTopics.length > 0) {
    const names = strongestTopics.map((t) => `${t.topic} (${t.solved} solved)`).join(", ")
    insights.push({
      id: "strong-topics",
      tone: "success",
      icon: CheckCircle2,
      title: "Strongest verified topics",
      detail: `Highest solved volume from tagged submissions: ${names}.`,
    })
  }

  if (weakestTopics.length > 0) {
    const topWeak = weakestTopics[0]
    insights.push({
      id: "weak-topics",
      tone: "warning",
      icon: Target,
      title: `Focus next: ${topWeak.topic}`,
      detail: `Lowest recorded success rate (${topWeak.successRatePct}%, ${topWeak.solved}/${topWeak.attempted} solved).`,
      ctaLabel: `Practice ${topWeak.topic}`,
      href: `/student/practice?topic=${encodeURIComponent(topWeak.query)}`,
    })
  }

  if (period.hasDataInWindow) {
    const consistencyMsg =
      period.currentStreak > 0
        ? `Active streak of ${period.currentStreak} day${period.currentStreak === 1 ? "" : "s"} with ${period.activeDays} active day${period.activeDays === 1 ? "" : "s"} in the last ${DATE_RANGE_LABELS[range]}.`
        : `${period.activeDays} active day${period.activeDays === 1 ? "" : "s"} logged in the last ${DATE_RANGE_LABELS[range]}. Solve one problem today to restart your streak.`
    insights.push({
      id: "consistency",
      tone: period.currentStreak >= 5 ? "success" : "primary",
      icon: Flame,
      title: period.currentStreak >= 5 ? "Strong coding consistency" : "Build daily momentum",
      detail:
        period.deltaPct !== null
          ? `${consistencyMsg} Activity is ${period.deltaPct >= 0 ? "+" : ""}${period.deltaPct}% vs the previous ${DATE_RANGE_LABELS[range]}.`
          : consistencyMsg,
      ctaLabel: "Open Daily Practice",
      href: "/student/practice",
    })
  }

  if (totalSolved !== null) {
    const remaining = Math.max(0, 400 - effectiveSolved)
    insights.push({
      id: "goal-solved",
      tone: remaining === 0 ? "success" : "primary",
      icon: TrendingUp,
      title: remaining === 0 ? "Problem-solving goal reached" : `${remaining} effective problems to readiness cap`,
      detail:
        remaining === 0
          ? `You reached ${effectiveSolved} overlap-adjusted problems across connected platforms.`
          : `Currently at ${effectiveSolved} / 400 overlap-adjusted problems (best platform 100% + others 50%).`,
      ctaLabel: "Solve Problems",
      href: "/student/problems",
    })
  }

  if (hasDifficulty && mediumSolved > 0 && hardSolved < 15) {
    insights.push({
      id: "difficulty-push",
      tone: "neutral",
      icon: Sparkles,
      title: "Ready to mix in Hard problems",
      detail: `You have ${mediumSolved} Medium and ${hardSolved} Hard LeetCode solves. Adding 1–2 Hard problems per week builds interview depth.`,
      ctaLabel: "Practice Hard DSA",
      href: "/student/problems",
    })
  }

  if (contestsCount !== null && contestsCount < 10) {
    insights.push({
      id: "contests-goal",
      tone: "neutral",
      icon: Target,
      title: "Increase contest exposure",
      detail: `${contestsCount} rated contest${contestsCount === 1 ? "" : "s"} recorded so far. Regular timed contests raise both rating and interview pacing.`,
      ctaLabel: "Open Company Track",
      href: "/student/prep",
    })
  } else if (githubContribs !== null && githubContribs >= 365) {
    insights.push({
      id: "github-goal",
      tone: "success",
      icon: CheckCircle2,
      title: "Annual GitHub target exceeded",
      detail: `${githubContribs.toLocaleString("en-US")} contributions logged in the past year (target: 365, 1/day average).`,
    })
  }

  if (insights.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#18181F] p-6 text-center text-sm text-muted-foreground">
        Not enough verified history yet to generate personalized insights. Sync your platforms and solve problems to unlock recommendations.
      </div>
    )
  }

  return (
    <section className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-5 md:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
            Actionable Insights
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Generated strictly from your verified connected data — no fabricated conclusions.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {insights.slice(0, 6).map((item) => {
          const Icon = item.icon
          return (
            <article
              key={item.id}
              className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-[#0B0B10]/60 p-4 flex flex-col justify-between gap-3 transition-colors hover:border-violet-500/40 motion-reduce:transition-none"
            >
              <div className="space-y-2">
                <div className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${TONE_CLASS[item.tone]}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.detail}</p>
              </div>
              {item.href && item.ctaLabel && (
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded"
                >
                  {item.ctaLabel} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
