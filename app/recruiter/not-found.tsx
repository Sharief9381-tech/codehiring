import Link from "next/link"
import { ArrowLeft, Compass } from "lucide-react"
import { Button } from "@/frontend/components/ui/button"

export default function RecruiterNotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center p-6 text-center space-y-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card">
        <Compass className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h1 className="text-xl font-bold text-foreground">Page not found</h1>
        <p className="text-sm text-muted-foreground">
          The recruiter page you requested does not exist or has been moved. Use the shortcuts below to return to your workspace.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button asChild size="sm" className="gap-1.5 bg-[#6D28D9] hover:bg-[#5B21B6] text-[#ffffff] border-0">
          <Link href="/recruiter/dashboard">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href="/recruiter/pipeline">Applicant Pipeline</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href="/recruiter/jobs">Job Postings</Link>
        </Button>
      </div>
    </div>
  )
}
