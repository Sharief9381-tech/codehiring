"use client"

export function AnalyticsSkeleton() {
  return (
    <div className="space-y-6 motion-reduce:animate-none" aria-label="Loading analytics">
      {/* Header skeleton */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-xl bg-muted/70 animate-pulse" />
          <div className="h-4 w-72 rounded-lg bg-muted/60 animate-pulse" />
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-56 rounded-xl bg-muted/70 animate-pulse" />
          <div className="h-10 w-28 rounded-xl bg-muted/70 animate-pulse" />
        </div>
      </div>

      {/* 6 KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-5 space-y-3"
          >
            <div className="h-4 w-20 rounded bg-muted/70 animate-pulse" />
            <div className="h-8 w-16 rounded bg-muted/70 animate-pulse" />
            <div className="h-3 w-24 rounded bg-muted/60 animate-pulse" />
          </div>
        ))}
      </div>

      {/* Trend + Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 h-80 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-6 animate-pulse" />
        <div className="lg:col-span-4 h-80 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#18181F] p-6 animate-pulse" />
      </div>
    </div>
  )
}
