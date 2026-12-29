import Link from "next/link"
import { ArrowLeft, Compass, Home, LifeBuoy } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

export default function NotFound() {
  return (
    <main className="min-h-[75vh] flex flex-col items-center justify-center px-6 py-20 text-center bg-background text-foreground">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-400">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-400 mb-2">
        404 · Page Not Found
      </p>
      <h1 className="text-3xl font-bold tracking-tight text-foreground mb-3">
        We couldn&apos;t find that page
      </h1>
      <p className="text-sm text-muted-foreground max-w-md mb-8">
        The link may be outdated, moved, or require signing in to the appropriate workspace.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild className="gap-2">
          <Link href="/">
            <Home className="h-4 w-4" aria-hidden="true" /> Go Home
          </Link>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link href="/login">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Sign In
          </Link>
        </Button>
        <Button asChild variant="outline" className="gap-2">
          <Link href="/support">
            <LifeBuoy className="h-4 w-4" aria-hidden="true" /> Get Support
          </Link>
        </Button>
      </div>
    </main>
  )
}
