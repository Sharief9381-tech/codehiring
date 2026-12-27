import React from "react"
import { AlertCircle, RefreshCw } from "lucide-react"
import { cn } from "@/shared/utils"
import { Button } from "@/frontend/components/ui/button"

interface SectionCardProps {
  id?: string
  title: string
  description?: string
  action?: React.ReactNode
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}

export function SectionCard({
  id,
  title,
  description,
  action,
  loading = false,
  error = null,
  onRetry,
  className,
  bodyClassName,
  children,
}: SectionCardProps) {
  return (
    <section
      id={id}
      className={cn(
        "rounded-xl border border-border bg-card overflow-hidden",
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border/70 px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {description && (
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
      </div>

      <div className={cn("p-5", bodyClassName)}>
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label={`Loading ${title}`}>
            <div className="h-4 w-1/3 rounded-md bg-muted animate-pulse" />
            <div className="h-24 w-full rounded-lg bg-muted/60 animate-pulse" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-foreground">
              <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {onRetry && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRetry}
                className="gap-1.5 shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            )}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  )
}

interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  action?: React.ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 px-5 py-8 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground mb-3">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
