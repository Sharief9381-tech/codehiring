import React from "react"
import { cn } from "@/shared/utils"

const STATUS_STYLES: Record<string, string> = {
  // Positive / placed / accepted / active
  placed: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  accepted: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  offer: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  "offer received": "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  "offer sent": "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  active: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  published: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  synced: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  completed: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25",
  upcoming: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25",
  assessment: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  assessments: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  interviews: "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25",
  offers: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",

  // In progress (purple, orange, pink, yellow — zero blue)
  interviewing: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  "interview scheduled": "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25",
  "technical interview": "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/25",
  "hr interview": "bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/25",
  reviewing: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25",
  "under review": "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25",
  screening: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25",
  shortlisted: "bg-pink-500/10 text-pink-700 dark:text-pink-400 border-pink-500/25",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  applied: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25",

  // Negative / attention
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
  error: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
  "sync error": "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",

  // Neutral
  searching: "bg-muted text-muted-foreground border-border",
  prospect: "bg-muted text-muted-foreground border-border",
  inactive: "bg-muted text-muted-foreground border-border",
  archived: "bg-muted text-muted-foreground border-border",
  expiring: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
  expired: "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25",
  cancelled: "bg-muted text-muted-foreground border-border",
  draft: "bg-muted text-muted-foreground border-border",
  closed: "bg-muted text-muted-foreground border-border",
}

interface StatusBadgeProps {
  status: string
  className?: string
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const key = status.trim().toLowerCase()
  const style = STATUS_STYLES[key] ?? "bg-muted text-muted-foreground border-border"
  const label = status.charAt(0).toUpperCase() + status.slice(1)

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        style,
        className,
      )}
    >
      {label}
    </span>
  )
}
