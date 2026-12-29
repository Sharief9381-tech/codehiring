import Link from "next/link"
import Image from "next/image"
import { Mail, MessageSquare, Building2, GraduationCap, ShieldAlert, Lock } from "lucide-react"
import { SpotlightCard } from "@/frontend/components/landing/spotlight-card"
import { BackButton } from "@/frontend/components/layout/back-button"

export const metadata = {
  title: "Contact & Support - CodeHiring",
  description: "Contact CodeHiring through our protected in-platform Help & Support portal.",
}

const BUSINESS_SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || ""

const channels = [
  {
    icon: MessageSquare,
    title: "Help & Support Tickets",
    desc: "Account assistance, platform questions, and tracked support tickets.",
    href: "/support",
    label: "Open Support Center",
  },
  {
    icon: GraduationCap,
    title: "College & Verification Help",
    desc: "Institution onboarding, branch catalog, and membership verification assistance.",
    href: "/support?category=college_verification",
    label: "Request College Support",
  },
  {
    icon: Building2,
    title: "Recruiter Verification Help",
    desc: "Company verification, job publishing, and campus partnership enquiries.",
    href: "/support?category=recruiter_verification",
    label: "Request Recruiter Support",
  },
  {
    icon: ShieldAlert,
    title: "Safety & Fraud Reporting",
    desc: "Report suspicious recruiters, fake jobs, spam messages, or payment demands.",
    href: "/safety",
    label: "View Safety Resources",
  },
]

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/codehiring-logo.svg" alt="CodeHiring" width={120} height={30} className="h-7 w-auto" />
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-muted-foreground">Contact</span>
          <BackButton fallback="/" />
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-12">
          <p className="text-sm text-primary font-semibold uppercase tracking-widest mb-3">Contact</p>
          <h1 className="text-4xl font-bold text-foreground mb-4">Protected Contact Channels</h1>
          <p className="text-lg text-muted-foreground leading-relaxed max-w-xl">
            To protect users and staff from spam and impersonation, please use our tracked Help &amp; Support portal. Personal phone numbers and founder emails are intentionally never published.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 mb-10">
          {channels.map((c) => (
            <SpotlightCard key={c.title} spotlightColor="rgba(139,92,246,0.15)" className="cursor-pointer hover:border-primary/40">
              <Link href={c.href} className="group block p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 mb-4">
                  <c.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="font-semibold text-foreground mb-1 group-hover:text-primary transition-colors">{c.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed mb-3">{c.desc}</p>
                <span className="text-sm font-medium text-primary group-hover:underline">{c.label}</span>
              </Link>
            </SpotlightCard>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-secondary/20 px-5 py-4">
          <div className="flex items-center gap-3">
            <Lock className="h-4 w-4 text-muted-foreground shrink-0" />
            <p className="text-sm text-muted-foreground">
              {BUSINESS_SUPPORT_EMAIL ? (
                <>
                  Official business inbox:{" "}
                  <a href={`mailto:${BUSINESS_SUPPORT_EMAIL}`} className="text-foreground font-medium underline">
                    {BUSINESS_SUPPORT_EMAIL}
                  </a>
                </>
              ) : (
                <>Use <Link href="/support" className="text-foreground font-medium underline">Help &amp; Support</Link> to receive a tracked ticket reference ID.</>
              )}
            </p>
          </div>
          <Link href="/privacy" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5" /> Privacy &amp; Data Rights
          </Link>
        </div>
      </div>
    </div>
  )
}
