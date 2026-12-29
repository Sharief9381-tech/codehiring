import Link from "next/link"
import Image from "next/image"
import { Mail, Twitter, Github, Linkedin } from "lucide-react"

// Replace placeholder strings with real URLs before going live
const SOCIAL = {
  twitter:  "TWITTER_URL_HERE",
  github:   "https://github.com/Sharief9381-tech/CodeHiring",
  linkedin: "LINKEDIN_URL_HERE",
}

const links = {
  Company: [
    { label: "About", href: "/about" },
    { label: "Careers", href: "/careers" },
    { label: "Blog", href: "/blog" },
    { label: "Feedback", href: "/feedback" },
    { label: "Contact", href: "/contact" },
    { label: "Help & Support", href: "/support" },
  ],
  For: [
    { label: "Students", href: "/student/dashboard" },
    { label: "Graduates", href: "/student/dashboard" },
    { label: "Colleges", href: "/college/dashboard" },
    { label: "Recruiters", href: "/recruiter/dashboard" },
  ],
  Legal: [
    { label: "Privacy Policy", href: "/privacy" },
    { label: "Terms of Service", href: "/terms" },
    { label: "Cookie Policy", href: "/cookies" },
    { label: "Security", href: "/security" },
    { label: "Safety Resources", href: "/safety" },
  ],
}

export function Footer() {
  return (
    <footer className="border-t border-white/8 bg-background">
      <div className="mx-auto max-w-7xl px-6 py-14">
        <div className="grid gap-10 grid-cols-1 sm:grid-cols-2 md:grid-cols-6">

          {/* Brand - full width on mobile, 2 cols on md */}
          <div className="col-span-1 sm:col-span-2 md:col-span-2">
            <Link href="/" className="flex items-center mb-4">
              <Image src="/codehiring-logo.svg" alt="CodeHiring" width={150} height={38} className="h-8 w-auto block dark:hidden" />
              <Image src="/codehiring-logo-dark.svg" alt="CodeHiring" width={150} height={38} className="h-8 w-auto hidden dark:block" />
            </Link>
            <p className="text-sm text-muted-foreground leading-relaxed mb-6 max-w-xs">
              Unifying coding performance tracking, placement analytics, and AI-powered recruitment - all in one platform.
            </p>
            <div className="flex items-center gap-3">
              {!SOCIAL.twitter.includes("PLACEHOLDER") && SOCIAL.twitter !== "TWITTER_URL_HERE" && (
                <a href={SOCIAL.twitter} target="_blank" rel="noopener noreferrer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors">
                  <Twitter className="h-4 w-4" />
                </a>
              )}
              {SOCIAL.github && !SOCIAL.github.includes("PLACEHOLDER") && (
                <a href={SOCIAL.github} target="_blank" rel="noopener noreferrer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors">
                  <Github className="h-4 w-4" />
                </a>
              )}
              {!SOCIAL.linkedin.includes("PLACEHOLDER") && SOCIAL.linkedin !== "LINKEDIN_URL_HERE" && (
                <a href={SOCIAL.linkedin} target="_blank" rel="noopener noreferrer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors">
                  <Linkedin className="h-4 w-4" />
                </a>
              )}
              <Link href="/support" aria-label="Help and Support"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors">
                <Mail className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Link columns */}
          {Object.entries(links).map(([title, items]) => (
            <div key={title} className="col-span-1">
              <h4 className="text-sm font-semibold text-foreground mb-4">{title}</h4>
              <ul className="space-y-2.5">
                {items.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="text-sm text-muted-foreground hover:text-primary transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="mt-12 pt-8 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-zinc-600">
            © {new Date().getFullYear()} CodeHiring. All rights reserved.
          </p>
          <p className="text-sm text-zinc-600">
            Built for students, colleges & companies who believe in{" "}
            <span className="text-zinc-400 font-medium">merit over keywords</span>.
          </p>
        </div>
      </div>
    </footer>
  )
}

