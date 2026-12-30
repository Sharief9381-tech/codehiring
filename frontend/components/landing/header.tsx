"use client"

import Link from "next/link"
import Image from "next/image"
import { useState, useEffect } from "react"
import { useTheme } from "next-themes"
import { Button } from "@/frontend/components/ui/button"
import { Menu, X, Sun, Moon, LayoutDashboard, LogIn } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"

function getDashboardHrefFromRole(roleRaw: string | null | undefined): string | null {
  const role = String(roleRaw ?? "").trim().toLowerCase()
  if (role === "student") return "/student/dashboard"
  if (role === "college" || role === "college_admin" || role === "placement_officer") return "/college/dashboard"
  if (role === "recruiter" || role === "company_admin") return "/recruiter/dashboard"
  if (role === "admin" || role === "super_admin") return "/admin"
  return null
}

function hasRoleCookie(): boolean {
  if (typeof document === "undefined") return false
  return /(?:^|;\s*)session_role=[^;]+/.test(document.cookie)
}

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it Works" },
  { href: "#platforms", label: "Platforms" },
  { href: "#stats", label: "Live Stats" },
  { href: "/blog", label: "Blog" },
  { href: "/about", label: "About" },
]

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [dashboardHref, setDashboardHref] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener("scroll", onScroll)

    let active = true
    if (hasRoleCookie()) {
      fetch("/api/auth/user", { credentials: "include", cache: "no-store" })
        .then(async (res) => {
          if (!active) return
          if (res.ok) {
            const data = await res.json().catch(() => null)
            setDashboardHref(getDashboardHrefFromRole(data?.user?.role))
          } else {
            document.cookie = "session_role=; Max-Age=0; path=/"
            setDashboardHref(null)
          }
        })
        .catch(() => {
          if (active) setDashboardHref(null)
        })
    }

    return () => {
      active = false
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  const isDark = theme === "dark"

  return (
    <header className={`fixed top-0 left-0 right-0 z-50 h-14 transition-all duration-300 ${
      scrolled
        ? "bg-background/90 backdrop-blur-xl border-b border-white/8 shadow-lg shadow-black/20"
        : "bg-transparent"
    }`}>
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 h-full">

        {/* Logo + tagline */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          <Image src="/codehiring-logo.svg" alt="CodeHiring" width={130} height={32} className="h-7 w-auto block dark:hidden" priority />
          <Image src="/codehiring-logo-dark.svg" alt="CodeHiring" width={130} height={32} className="h-7 w-auto hidden dark:block" priority />
          <div className="hidden sm:flex flex-col">
            <span className="text-[9px] text-zinc-600 font-medium leading-none tracking-wide">
              Skills First Recruitment
            </span>
          </div>
        </Link>

        {/* Desktop nav */}
        <div className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => (
            <Link key={item.href} href={item.href}
              className="text-sm text-zinc-400 hover:text-white transition-colors px-3 py-2 rounded-lg hover:bg-white/5">
              {item.label}
            </Link>
          ))}
        </div>

        {/* Right actions */}
        <div className="hidden items-center gap-2 md:flex">
          {mounted && (
            <button onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label="Toggle color theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:text-white hover:bg-white/8 transition-all">
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}
          {dashboardHref ? (
            <Link href={dashboardHref}>
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Button size="sm" className="bg-violet-600 hover:bg-violet-500 text-white border-0 shadow-lg shadow-violet-500/25 gap-2">
                  <LayoutDashboard className="h-4 w-4" /> Go to Dashboard
                </Button>
              </motion.div>
            </Link>
          ) : (
            <>
              <Link href="/login">
                <Button size="sm" variant="ghost" className="text-zinc-300 hover:text-white hover:bg-white/8 gap-1.5">
                  <LogIn className="h-4 w-4" /> Sign In
                </Button>
              </Link>
              <Link href="/signup">
                <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                  <Button size="sm" className="bg-violet-600 hover:bg-violet-500 text-white border-0 shadow-lg shadow-violet-500/25">
                    Get Started
                  </Button>
                </motion.div>
              </Link>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <div className="flex items-center gap-2 md:hidden">
          {mounted && (
            <button onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label="Toggle color theme"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:text-white transition-all">
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle navigation menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:text-white transition-all">
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="md:hidden border-t border-white/8 bg-background/95 backdrop-blur-xl px-6 py-4 space-y-1">
            {NAV_LINKS.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)}
                className="flex items-center px-3 py-2.5 text-sm text-zinc-400 hover:text-white hover:bg-white/5 rounded-xl transition-all">
                {item.label}
              </Link>
            ))}
            <div className="flex gap-2 pt-3 border-t border-white/8">
              {dashboardHref ? (
                <Link href={dashboardHref} onClick={() => setMobileMenuOpen(false)} className="flex-1">
                  <Button className="w-full bg-violet-600 hover:bg-violet-500 text-white border-0 gap-2">
                    <LayoutDashboard className="h-4 w-4" /> Dashboard
                  </Button>
                </Link>
              ) : (
                <>
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)} className="flex-1">
                    <Button variant="outline" className="w-full gap-1.5">
                      <LogIn className="h-4 w-4" /> Sign In
                    </Button>
                  </Link>
                  <Link href="/signup" onClick={() => setMobileMenuOpen(false)} className="flex-1">
                    <Button className="w-full bg-violet-600 hover:bg-violet-500 text-white border-0">
                      Get Started
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
