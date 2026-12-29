import Link from "next/link"
import Image from "next/image"
import { BackButton } from "@/frontend/components/layout/back-button"

export const metadata = {
  title: "Privacy Policy - CodeHiring",
  description: "How CodeHiring collects, uses, protects, and lets you control your data.",
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/codehiring-logo.svg" alt="CodeHiring" width={120} height={30} className="h-7 w-auto" />
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-muted-foreground">Privacy Policy</span>
          <BackButton fallback="/" />
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 py-12 space-y-8 text-muted-foreground">
        <div className="space-y-3">
          <p className="text-sm text-primary font-semibold uppercase tracking-widest">Legal</p>
          <h1 className="text-4xl font-bold text-foreground">Privacy Policy</h1>
          <p className="text-xs rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200 inline-block">
            Draft operational policy — subject to formal legal review (including India DPDP Act 2023) before public production launch.
          </p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">1. Information We Collect</h2>
          <p>We collect account details (name, email, role, bcrypt-hashed password), academic/organizational profile fields, connected coding-platform handles, authorized resumes/documents, and security/audit metadata.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">2. Privacy by Default &amp; Contact Consent</h2>
          <p>Student phone numbers, personal emails, WhatsApp details, addresses, and private resumes are private by default. Accepting a recruiter connection does not disclose contact information without explicit, recipient-specific consent in <Link href="/student/settings/privacy" className="text-primary underline">Privacy &amp; Communication</Link>. Previously downloaded copies cannot be automatically recalled after consent withdrawal.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">3. Security &amp; Password Protection</h2>
          <p>Passwords are stored as adaptive <strong className="text-foreground">bcrypt</strong> hashes (cost 12) — never plaintext. Sessions use cryptographically random HTTP-only cookies over HTTPS/TLS, privileged accounts support MFA/TOTP &amp; WebAuthn passkeys, and sensitive stored secrets support AES-256-GCM encryption when keyrings are configured. See <Link href="/security" className="text-primary underline">Security</Link>.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">4. AI Processing Disclosure</h2>
          <p>Optional AI features (resume feedback, insights, mock interviews, recruiter copilot) send only task-relevant context to configured providers under daily quotas and kill switches. AI never makes final hiring or eligibility decisions.</p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-xl font-semibold text-foreground">5. Your Rights &amp; Data Deletion</h2>
          <p>Students can export personal data, withdraw optional consent immediately, manage cookies (<Link href="/cookies" className="text-primary underline">Cookie Policy</Link>), and request atomic account deletion. Submit privacy requests via our tracked <Link href="/support?category=privacy_assistance" className="text-primary underline">Help &amp; Support Center</Link>.</p>
        </section>
      </div>
    </div>
  )
}
