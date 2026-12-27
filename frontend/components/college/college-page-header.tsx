import React from "react"
import { cn } from "@/shared/utils"

interface CollegePageHeaderProps {
  title: string
  description: string
  meta?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}

/**
 * Shared institutional page header used across all College Workspace pages
 * for consistent typography, spacing, alignment, and action hierarchy.
 */
export function CollegePageHeader({
  title,
  description,
  meta,
  actions,
  className,
}: CollegePageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 border-b border-border/80 pb-5 lg:flex-row lg:items-end lg:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground leading-tight truncate">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          {description}
        </p>
        {meta && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-xs text-muted-foreground">
            {meta}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </header>
  )
}
