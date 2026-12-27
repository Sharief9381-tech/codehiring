"use client"

import Link from "next/link"
import { ArrowRight, BarChart3, Flame, Sparkles, TrendingUp, Trophy } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"
import { PlatformLogo } from "@/frontend/components/student/platform-logo"

const SUPPORTED = [
  { id: "leetcode", name: "LeetCode", detail: "Solved, difficulty, ratings" },
  { id: "hackerrank", name: "HackerRank", detail: "Badges, tracks, points" },
  { id: "codechef", name: "CodeChef", detail: "Ratings, stars, contests" },
  { id: "geeksforgeeks", name: "GeeksforGeeks", detail: "Solved, score, streak" },
  { id: "github", name: "GitHub", detail: "Repos, calendar, languages" },
]

const BENEFITS = [
  { icon: TrendingUp, title: "Activity Trends", desc: "Track daily, weekly, and monthly coding momentum." },
  { icon: Flame, title: "Streaks & Heatmaps", desc: "See consistency and active days in one view." },
  { icon: Trophy, title: "Contest Ratings", desc: "Keep each platform's rating scale separate and honest." },
  { icon: Sparkles, title: "Actionable Insights", desc: "Spot topic gaps and next milestones from real data." },
]

export function AnalyticsEmptyState({ onPreviewDemo }: { onPreviewDemo: () => void }) {
  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-6 md:p-10 text-center space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10">
          <BarChart3 className="h-7 w-7 text-violet-600 dark:text-violet-400" aria-hidden="true" />
        </div>

        <div className="max-w-xl mx-auto space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Connect your coding profiles to unlock analytics
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Link your public usernames once — CodeHiring pulls real problems solved, streaks, activity calendars,
            contest ratings, and GitHub contributions. We never ask for platform passwords.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            size="default"
            className="gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-[#ffffff] border-0 px-5"
          >
            <Link href="/student/platforms">
              Connect Platforms <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={onPreviewDemo}
            className="gap-2 rounded-xl border-zinc-300 dark:border-white/[0.12] bg-transparent hover:bg-muted text-foreground px-5"
          >
            Preview Demo Dashboard
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Demo preview uses clearly labelled sample data and never alters your account.
        </p>

        {/* Supported platforms */}
        <div className="pt-6 border-t border-zinc-200 dark:border-white/[0.08] space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Supported Platforms
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-left">
            {SUPPORTED.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0B10]/60 p-3"
              >
                <PlatformLogo platformId={p.id} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{p.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{p.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {BENEFITS.map((b) => {
          const Icon = b.icon
          return (
            <div
              key={b.title}
              className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-5 space-y-2"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10">
                <Icon className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              </div>
              <p className="text-base font-semibold text-foreground">{b.title}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
