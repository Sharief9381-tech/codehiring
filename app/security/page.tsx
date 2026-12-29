import Link from "next/link"
import Image from "next/image"
import { ShieldCheck, Lock, KeyRound, Server, Eye, AlertTriangle } from "lucide-react"
import { SpotlightCard } from "@/frontend/components/landing/spotlight-card"
import { BackButton } from "@/frontend/components/layout/back-button"

export const metadata = {
  title: "Security - CodeHiring",
  description: "Technical and operational measures protecting CodeHiring accounts and data.",
}

const practices = [
  {
    icon: Lock,
    title: "Adaptive Password Hashing",
    desc: "Passwords are hashed with bcrypt (cost factor 12) and never stored or logged in plaintext. Legacy hashes upgrade transparently on login.",
  },
  {
    icon: KeyRound,
    title: "Sessions & MFA",
    desc: "Cryptographically random session identifiers sit in HttpOnly, SameSite cookies over HTTPS. Supports RFC 6238 TOTP MFA, recovery codes, and WebAuthn passkeys.",
  },
  {
    icon: Server,
    title: "Encrypted Transport & TLS",
    desc: "All traffic and production MongoDB connections enforce TLS with strict certificate and hostname validation.",
  },
  {
    icon: Eye,
    title: "Privacy by Default",
    desc: "Sensitive fields are stripped from API responses. Student contact information stays hidden until explicitly consented per recipient.",
  },
  {
    icon: ShieldCheck,
    title: "RBAC & Organization Isolation",
    desc: "Server-side role, ownership, and verified college/company membership checks protect every non-public API route.",
  },
  {
    icon: AlertTriangle,
    title: "Abuse & Scam Protection",
    desc: "Distributed rate limits, atomic concurrency leases, daily quotas, anti-spam rules, and recruitment-safety moderation guard against abuse.",
  },
]

export default function SecurityPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/codehiring-logo.svg" alt="CodeHiring" width={120} height={30} className="h-7 w-auto" />
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-muted-foreground">Security</span>
          <BackButton fallback="/" />
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-12">
          <p className="text-sm text-primary font-semibold uppercase tracking-widest mb-3">Trust &amp; Safety</p>
          <h1 className="text-4xl font-bold text-foreground mb-4">Security</h1>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
            An overview of the security safeguards built into CodeHiring. No online system can guarantee complete security; please review our <Link href="/safety" className="text-primary underline">Safety Resources</Link> if you encounter suspicious activity.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 mb-14">
          {practices.map((p) => (
            <SpotlightCard key={p.title} spotlightColor="rgba(139,92,246,0.15)" className="p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 mb-4">
                <p.icon className="h-5 w-5 text-primary" aria-hidden="true" />
              </div>
              <h3 className="font-semibold text-foreground mb-2">{p.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{p.desc}</p>
            </SpotlightCard>
          ))}
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-8 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10">
              <AlertTriangle className="h-5 w-5 text-amber-500" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-semibold text-foreground">Found a Security Issue?</h2>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Please report suspected vulnerabilities privately through our tracked <Link href="/support?category=safety_concern" className="text-primary underline">Help &amp; Support Center</Link> rather than posting them publicly.
          </p>
        </div>
      </div>
    </div>
  )
}
