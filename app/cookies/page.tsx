import Link from "next/link"
import Image from "next/image"
import { BackButton } from "@/frontend/components/layout/back-button"

export const metadata = {
  title: "Cookie Policy - CodeHiring",
  description: "Cookies and local browser preferences used by CodeHiring.",
}

export default function CookiesPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-background/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-4xl px-6 py-4 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/codehiring-logo.svg" alt="CodeHiring" width={120} height={30} className="h-7 w-auto" />
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-muted-foreground">Cookie Policy</span>
          <BackButton fallback="/" />
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 py-12 space-y-6 text-sm text-muted-foreground leading-relaxed">
        <h1 className="text-4xl font-bold text-foreground">Cookie Policy</h1>
        <p>CodeHiring uses only essential authentication and UI preference storage. We do not sell cookie data or run third-party advertising trackers.</p>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-foreground">
              <tr>
                <th className="p-3">Cookie / Key</th>
                <th className="p-3">Purpose</th>
                <th className="p-3">Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="p-3 font-mono text-foreground">session_token</td>
                <td className="p-3">HttpOnly, Secure session identifier authenticating your account</td>
                <td className="p-3">Strictly necessary</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-foreground">session_role</td>
                <td className="p-3">Indicates portal route group for navigation and middleware checks</td>
                <td className="p-3">Strictly necessary</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-foreground">theme</td>
                <td className="p-3">Stores your light or dark appearance preference</td>
                <td className="p-3">Functional preference</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>For questions about privacy or cookies, submit a request in <Link href="/support?category=privacy_assistance" className="text-primary underline">Help &amp; Support</Link>.</p>
      </div>
    </div>
  )
}
