"use client"

import { useEffect } from "react"
import { Button } from "@/frontend/components/ui/button"

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Log minimal digest only — never expose stack traces or PII
    console.error("[app-error]", error.digest ?? "unknown")
  }, [error])

  return (
    <main
      role="alert"
      className="min-h-[70vh] flex flex-col items-center justify-center px-6 py-16 text-center"
    >
      <h1 className="text-2xl font-bold text-foreground mb-2">Something went wrong</h1>
      <p className="text-sm text-muted-foreground max-w-md mb-6">
        An unexpected error occurred while loading this page. Please try again.
      </p>
      <Button onClick={reset} aria-label="Try loading this page again">
        Try again
      </Button>
    </main>
  )
}
