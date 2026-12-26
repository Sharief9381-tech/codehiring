import React from "react"
import type { Metadata } from "next"
import { Barlow, Barlow_Condensed } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { ThemeProvider } from "@/frontend/components/theme-provider"
import { Toaster } from "@/frontend/components/ui/sonner"
import { AnalyticsProvider } from "@/frontend/components/analytics/analytics-provider"
import "./globals.css"

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["400","500","600","700","800"],
  variable: "--font-display",
  display: "swap",
})
const barlow = Barlow({
  subsets: ["latin"],
  weight: ["300","400","500","600","700"],
  variable: "--font-body",
  display: "swap",
})

export const metadata: Metadata = {
  title: "CodeHiring - Where Coding Skills Meet Opportunities",
  description: "CodeHiring unifies student coding performance across all platforms, gives colleges placement analytics, and helps recruiters find verified talent.",
  icons: {
    icon: [
      { url: "/icon-light-32x32.png", media: "(prefers-color-scheme: light)" },
      { url: "/icon-dark-32x32.png",  media: "(prefers-color-scheme: dark)"  },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-icon.png",
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head />
      <body className={`${barlowCondensed.variable} ${barlow.variable} antialiased`} suppressHydrationWarning>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange={false}
          storageKey="codehiring-theme"
        >
          <AnalyticsProvider>
            <div id="main-content">{children}</div>
            <Toaster />
          </AnalyticsProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  )
}
