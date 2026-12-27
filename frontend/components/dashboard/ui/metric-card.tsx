import React from "react"
import { cn } from "@/shared/utils"

interface MetricCardProps {
  label: string
  value: string | number
  subtitle?: string
  icon?: React.ComponentType<{ className?: string }>
  accentClassName?: string
  loading?: boolean
  className?: string
}

export function MetricCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accentClassName = "text-primary bg-primary/10",
  loading = false,
  className,
}: MetricCardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-4 sm:p-5 transition-colors hover:border-border/80",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-medium text-muted-foreground tracking-wide">
          {label}
        </span>
        {Icon && (
          <span
            className={cn(
              "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
              accentClassName,
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-7 w-20 rounded-md bg-muted animate-pulse" />
          <div className="h-3.5 w-28 rounded-md bg-muted/60 animate-pulse" />
        </div>
      ) : (
        <>
          <p className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          {subtitle && (
            <p className="text-xs text-muted-foreground mt-1.5 leading-snug">
              {subtitle}
            </p>
          )}
        </>
      )}
    </div>
  )
}
