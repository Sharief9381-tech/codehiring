"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { AlertTriangle, ArrowRight } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

export function RecruiterProfileBanner({ missingFields }: { missingFields: string[] }) {
  const pathname = usePathname()
  if (!missingFields.length || pathname === "/recruiter/profile") return null

  return (
    <div
      role="alert"
      className="mx-4 mt-4 md:mx-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm"
    >
      <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200 min-w-0">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold">Complete your Company Profile to unlock hiring actions</p>
          <p className="text-xs opacity-90 mt-0.5">
            Missing required details: {missingFields.join(", ")}.
          </p>
        </div>
      </div>
      <Button asChild size="sm" className="shrink-0 gap-1.5 bg-violet-600 hover:bg-violet-700 text-[#ffffff] border-0">
        <Link href="/recruiter/profile">
          Complete Profile
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  )
}
