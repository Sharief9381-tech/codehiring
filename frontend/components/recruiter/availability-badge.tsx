"use client"

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/frontend/components/ui/tooltip"
import { AVAILABILITY_META, type DataAvailabilityState } from "@/shared/recruiter-utils"

interface AvailabilityBadgeProps {
  state: DataAvailabilityState
  className?: string
}

export function AvailabilityBadge({ state, className = "" }: AvailabilityBadgeProps) {
  if (state === "value") return null
  const meta = AVAILABILITY_META[state]
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className} ${className}`}
          >
            {meta.label}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs">
          {meta.description}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

interface AvailabilityValueProps {
  value: string | number | null | undefined
  state: DataAvailabilityState
  suffix?: string
  prefix?: string
  className?: string
}

export function AvailabilityValue({
  value,
  state,
  suffix = "",
  prefix = "",
  className = "",
}: AvailabilityValueProps) {
  if (state !== "value" && state !== "stale") {
    return <AvailabilityBadge state={state} className={className} />
  }
  if (value === null || value === undefined || value === "") {
    return <AvailabilityBadge state="not_available" className={className} />
  }
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="tabular-nums font-semibold text-foreground">
        {prefix}
        {typeof value === "number" ? value.toLocaleString("en-US") : value}
        {suffix}
      </span>
      {state === "stale" && <AvailabilityBadge state="stale" />}
    </span>
  )
}
