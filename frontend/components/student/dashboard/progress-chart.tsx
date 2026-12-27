"use client"

import { useState } from "react"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

interface ProgressChartProps {
  daily: number[]
  monthlyData: Array<{ month: string; problems: number }>
  sources: string[]
  hasHistoricalData: boolean
}

type Mode = "7d" | "30d" | "90d" | "monthly"

export function ProgressChart({ daily, monthlyData, sources, hasHistoricalData }: ProgressChartProps) {
  const [mode, setMode] = useState<Mode>("30d")

  if (!hasHistoricalData || (daily.length === 0 && monthlyData.every((m) => m.problems === 0))) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 px-5 py-8 text-center">
        <p className="text-sm font-semibold text-foreground mb-1">No dated submission history yet</p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          Weekly, 30-day, 90-day, and monthly coding activity charts appear once dated accepted submissions are available from LeetCode or Codeforces.
        </p>
      </div>
    )
  }

  const chartData =
    mode === "monthly"
      ? monthlyData.map((m) => ({ label: m.month, count: m.problems }))
      : daily
        .slice(-(mode === "7d" ? 7 : mode === "30d" ? 30 : 90))
        .map((count, idx, arr) => {
          const daysAgo = arr.length - 1 - idx
          return {
            label: daysAgo === 0 ? "Today" : `${daysAgo}d`,
            count,
          }
        })

  const total = chartData.reduce((sum, item) => sum + item.count, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-semibold text-foreground tabular-nums">
            {total} submission{total === 1 ? "" : "s"}
          </span>
          {sources.length > 0 && (
            <span className="text-xs text-muted-foreground">
              Sources: {sources.map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(", ")}
            </span>
          )}
        </div>

        <div
          className="inline-flex rounded-xl border border-border bg-muted/40 p-0.5 gap-0.5"
          role="group"
          aria-label="Activity range"
        >
          {(["7d", "30d", "90d", "monthly"] as Mode[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMode(option)}
              aria-pressed={mode === option}
              className={`h-7 px-3 rounded-lg text-xs font-semibold capitalize transition-all duration-200 ${mode === option
                ? "bg-zinc-900 text-[#ffffff] dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <div className="rounded-xl border border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
          No recorded submissions in this range.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                interval={mode === "90d" ? 13 : mode === "30d" ? 4 : 0}
                tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              />
              <Tooltip
                wrapperStyle={{ zIndex: 30 }}
                cursor={{ fill: "rgba(124, 58, 237, 0.08)" }}
                contentStyle={{
                  backgroundColor: "var(--card)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "var(--foreground)",
                }}
                itemStyle={{ color: "var(--foreground)", fontWeight: 600 }}
                labelStyle={{ color: "var(--muted-foreground)", fontWeight: 600 }}
              />
              <Bar dataKey="count" name="Submissions" fill="#7c3aed" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
