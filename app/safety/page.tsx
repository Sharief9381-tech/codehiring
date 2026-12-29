import Link from "next/link"
import { ShieldAlert, ExternalLink, Phone, ArrowLeft, Info } from "lucide-react"
import { INDIA_SAFETY_RESOURCES } from "@/backend/lib/trust-safety-collections"
import { RecruitmentSafetyBanner } from "@/frontend/components/safety/safety-banner"

export const metadata = {
  title: "Safety Resources - CodeHiring",
  description: "Recruitment safety guidance and official Indian government reporting resources.",
}

export default function SafetyResourcesPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-card/60 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to CodeHiring
          </Link>
          <Link href="/support" className="text-sm font-medium text-primary hover:underline">
            Help &amp; Support
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" /> Trust &amp; Safety
          </div>
          <h1 className="text-3xl font-bold text-foreground">Recruitment Safety &amp; Official Reporting Resources</h1>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
            CodeHiring strictly prohibits recruiters from charging registration fees, security deposits, offer-letter payments, or requesting OTPs or banking credentials.
          </p>
        </div>

        <RecruitmentSafetyBanner />

        <section className="rounded-xl border border-border bg-card p-6 space-y-3">
          <h2 className="text-lg font-semibold text-foreground">CodeHiring Internal Reporting</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Use the <strong>Report</strong> button on any job listing, recruiter profile, or message to submit a confidential report directly to CodeHiring&apos;s Trust &amp; Safety moderators. Internal reports generate a tracked <code className="font-mono text-xs bg-secondary px-1.5 py-0.5 rounded">RPT-*</code> reference ID.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href="/support?category=safety_concern" className="inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
              Submit a Safety Ticket
            </Link>
            <Link href="/student/settings/privacy" className="inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary">
              Privacy &amp; Communication Settings
            </Link>
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 px-4 py-3 text-xs text-muted-foreground">
            <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Important distinction:</strong> The resources below are <strong>official Indian government reporting services</strong>, independent of CodeHiring. For financial fraud or telecom spam, report directly to the appropriate authority in addition to notifying CodeHiring.
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {INDIA_SAFETY_RESOURCES.map((res) => (
              <div key={res.id} className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="font-semibold text-foreground">{res.name}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{res.description}</p>
                  {res.phone && (
                    <p className="inline-flex items-center gap-1.5 text-sm font-mono font-semibold text-foreground">
                      <Phone className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Helpline: {res.phone}
                    </p>
                  )}
                </div>
                <a
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  Open Official Portal <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
