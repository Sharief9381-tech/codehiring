import Link from "next/link"
import Image from "next/image"
import { BackButton } from "@/frontend/components/layout/back-button"

export const metadata = {
  title: "Terms of Service - CodeHiring",
  description: "Terms and recruitment safety rules for using CodeHiring.",
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/codehiring-logo.svg" alt="CodeHiring" width={120} height={30} className="h-7 w-auto" />
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-muted-foreground">Terms of Service</span>
          <BackButton fallback="/" />
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 py-12 space-y-8 text-muted-foreground">
        <div className="space-y-3">
          <p className="text-sm text-primary font-semibold uppercase tracking-widest">Legal</p>
          <h1 className="text-4xl font-bold text-foreground">Terms of Service</h1>
          <p className="text-xs rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200 inline-block">
            Draft terms — subject to formal legal counsel review prior to public production launch.
          </p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">1. Acceptance &amp; Verification</h2>
          <p>By using CodeHiring, students, colleges, and recruiters agree to provide truthful information. Colleges and companies require administrative review before accessing privileged institutional or hiring capabilities.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">2. Zero-Fee Recruitment Safety Policy</h2>
          <p>Recruiters must <strong className="text-foreground">never</strong> charge registration fees, refundable deposits, offer-letter payments, or request OTPs, PINs, or banking credentials from candidates. Report violations immediately via <Link href="/safety" className="text-primary underline">Safety Resources</Link>.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">3. Acceptable Use &amp; Moderation</h2>
          <p>Scraping, impersonation, spam, harassment, and fake job postings are prohibited. Consequential moderation actions are reviewed by authorized human administrators and may be appealed through the platform.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">4. Contact &amp; Grievances</h2>
          <p>For legal, account, or grievance requests, please submit a tracked ticket in the <Link href="/support" className="text-primary underline">Help &amp; Support Center</Link>.</p>
        </section>
      </div>
    </div>
  )
}
