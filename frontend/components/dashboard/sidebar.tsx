"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname, useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import React, { useState, useEffect, useSyncExternalStore } from "react"
import { cn } from "@/shared/utils"
import {
  LayoutDashboard,
  Trophy,
  Briefcase,
  User,
  Settings,
  Code2,
  LogOut,
  GraduationCap,
  Users,
  BarChart3,
  Search,
  FileText,
  Sun,
  Moon,
  Menu,
  X,
  MessageSquarePlus,
  Megaphone,
  Handshake,
  Flag,
  BookOpen,
  Target,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react"
import { Avatar, AvatarFallback } from "@/frontend/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/frontend/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/frontend/components/ui/dialog"
import { FeedbackForm } from "@/frontend/components/feedback/feedback-form"
import { NotificationBell } from "@/frontend/components/dashboard/notification-bell"
import { SessionWatcher } from "@/frontend/components/dashboard/session-watcher"
import type { StudentProfile, CollegeProfile, RecruiterProfile, AdminProfile } from "@/shared/types"

type DashboardUser = StudentProfile | CollegeProfile | RecruiterProfile | AdminProfile

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const STUDENT_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/student/platforms", label: "Platforms", icon: Code2 },
      { href: "/student/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/student/practice", label: "Practice", icon: Target },
      { href: "/student/prep", label: "Company Track", icon: Flag },
      { href: "/student/resume", label: "Resume", icon: FileText },
      { href: "/student/jobs", label: "Jobs & Applications", icon: Briefcase },
      { href: "/student/offers", label: "My Offers", icon: Trophy },
    ],
  },
]

const COLLEGE_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { href: "/college/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/college/students", label: "Students", icon: GraduationCap },
      { href: "/college/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Placements",
    items: [
      { href: "/college/drives", label: "Campus Drives", icon: Briefcase },
      { href: "/college/companies", label: "Company Network", icon: Handshake },
      { href: "/college/announcements", label: "Announcements", icon: Megaphone },
      { href: "/college/reports", label: "Reports", icon: FileText },
    ],
  },
]

const RECRUITER_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/recruiter/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/recruiter/search", label: "Search Talent", icon: Search },
      { href: "/recruiter/shortlists", label: "Talent Pools", icon: Users },
    ],
  },
  {
    label: "Recruitment",
    items: [
      { href: "/recruiter/jobs", label: "Job Postings", icon: FileText },
      { href: "/recruiter/pipeline", label: "Applicant Pipeline", icon: Target },
      { href: "/recruiter/interviews", label: "Interviews", icon: BookOpen },
      { href: "/recruiter/offers", label: "Offers", icon: Trophy },
      { href: "/recruiter/drives", label: "Hiring Drives", icon: Briefcase },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/recruiter/analytics", label: "Hiring Analytics", icon: BarChart3 },
      { href: "/recruiter/reports", label: "Reports", icon: Flag },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/recruiter/profile", label: "Company Profile", icon: User },
      { href: "/recruiter/settings", label: "Settings", icon: Settings },
    ],
  },
]

const ROLE_BADGE: Record<string, string> = {
  student: "bg-violet-500/10 text-violet-700 dark:text-violet-400 border-violet-500/25",
  college: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
  recruiter: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25",
}

const STORAGE_KEY = "codehiring-sidebar-collapsed"
const emptySubscribe = () => () => {}

function getNavGroups(role: DashboardUser["role"]): NavGroup[] {
  if (role === "college") return COLLEGE_GROUPS
  if (role === "recruiter") return RECRUITER_GROUPS
  return STUDENT_GROUPS
}

interface DashboardShellProps {
  user: DashboardUser
  children: React.ReactNode
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) === "1"
      if (saved) {
        const id = requestAnimationFrame(() => setCollapsed(true))
        return () => cancelAnimationFrame(id)
      }
    } catch {
      // Ignore storage errors
    }
    return undefined
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0")
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  const groups = getNavGroups(user.role)
  const initials = (user.name || "U")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
  const isDark = mounted ? theme === "dark" : true

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" })
    } catch {
      // Redirect anyway
    }
    router.push("/login")
    router.refresh()
  }

  const isRouteActive = (href: string) => {
    if (href.includes("#")) return false
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SessionWatcher />

      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className={cn(
          "hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col border-r border-border bg-card/95 backdrop-blur-sm transition-[width] duration-200",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            "flex h-14 items-center border-b border-border/70 px-3 shrink-0",
            collapsed ? "justify-center" : "justify-between px-4",
          )}
        >
          <Link
            href="/"
            className="flex items-center gap-2 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {collapsed ? (
              <Image
                src="/icon.svg"
                alt="CodeHiring"
                width={28}
                height={28}
                className="h-7 w-7 shrink-0"
                priority
              />
            ) : (
              <>
                <Image
                  src="/codehiring-logo.svg"
                  alt="CodeHiring"
                  width={133}
                  height={24}
                  style={{ width: "auto" }}
                  className="h-6 block dark:hidden shrink-0"
                  priority
                />
                <Image
                  src="/codehiring-logo-dark.svg"
                  alt="CodeHiring"
                  width={133}
                  height={24}
                  style={{ width: "auto" }}
                  className="h-6 hidden dark:block shrink-0"
                  priority
                />
              </>
            )}
          </Link>
        </div>

        {/* Navigation groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {groups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="px-2.5 mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const active = isRouteActive(item.href)
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={collapsed ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          collapsed && "justify-center px-0",
                          active
                            ? "bg-violet-600/12 text-violet-700 dark:text-violet-300 border border-violet-500/20"
                            : "text-muted-foreground hover:bg-violet-500/8 hover:text-foreground border border-transparent",
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom collapse + role badge */}
        <div className="border-t border-border/70 p-2.5 shrink-0 space-y-2">
          {!collapsed && (
            <div className="flex items-center justify-between px-2 py-1">
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
                  ROLE_BADGE[user.role] ?? "bg-muted text-muted-foreground border-border",
                )}
              >
                {user.role} workspace
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary/80 hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main area shifted by sidebar width on desktop */}
      <div
        className={cn(
          "flex flex-col min-h-screen transition-[padding] duration-200",
          collapsed ? "lg:pl-[68px]" : "lg:pl-60",
        )}
      >
        {/* Top utility bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/90 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {mobileOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>

            <Link href="/" className="flex lg:hidden items-center shrink-0">
              <Image
                src="/codehiring-logo.svg"
                alt="CodeHiring"
                width={133}
                height={24}
                style={{ width: "auto" }}
                className="h-6 block dark:hidden"
                priority
              />
              <Image
                src="/codehiring-logo-dark.svg"
                alt="CodeHiring"
                width={133}
                height={24}
                style={{ width: "auto" }}
                className="h-6 hidden dark:block"
                priority
              />
            </Link>

            <span
              className={cn(
                "hidden sm:inline-flex lg:hidden rounded-full border px-2 py-0.5 text-xs font-medium capitalize",
                ROLE_BADGE[user.role] ?? "bg-muted text-muted-foreground border-border",
              )}
            >
              {user.role}
            </span>

            {user.role === "student" && (
              <div className="hidden lg:flex items-center min-w-0">
                <span className="text-sm font-medium text-muted-foreground truncate">
                  Hi, <span className="text-foreground font-semibold">{user.name.split(" ")[0]}</span>
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTheme(isDark ? "light" : "dark")}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>

            <NotificationBell />

            <div className="w-px h-5 bg-border mx-1 hidden sm:block" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-lg pl-1 pr-2 py-1 hover:bg-secondary/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-primary/15 text-primary text-xs font-bold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs font-medium text-foreground hidden sm:block max-w-[110px] truncate">
                    {user.name.split(" ")[0]}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-lg border-border">
                <div className="px-3 py-2.5 border-b border-border">
                  <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                </div>
                <div className="p-1">
                  <DropdownMenuItem asChild>
                    <Link href={`/${user.role}/profile`} className="gap-2 cursor-pointer rounded-lg text-sm">
                      <User className="h-4 w-4" aria-hidden="true" /> View Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/messages" className="gap-2 cursor-pointer rounded-lg text-sm">
                      <MessageSquarePlus className="h-4 w-4" aria-hidden="true" /> Messages
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/settings/security" className="gap-2 cursor-pointer rounded-lg text-sm">
                      <Settings className="h-4 w-4" aria-hidden="true" /> Account Security &amp; MFA
                    </Link>
                  </DropdownMenuItem>
                  {user.role === "student" && (
                    <DropdownMenuItem asChild>
                      <Link href="/student/settings/privacy" className="gap-2 cursor-pointer rounded-lg text-sm">
                        <Flag className="h-4 w-4" aria-hidden="true" /> Privacy &amp; Communication
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem asChild>
                    <Link href="/support" className="gap-2 cursor-pointer rounded-lg text-sm">
                      <Handshake className="h-4 w-4" aria-hidden="true" /> Help &amp; Support
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/safety" className="gap-2 cursor-pointer rounded-lg text-sm">
                      <Target className="h-4 w-4" aria-hidden="true" /> Safety Resources
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setFeedbackOpen(true)}
                    className="gap-2 cursor-pointer rounded-lg text-sm"
                  >
                    <MessageSquarePlus className="h-4 w-4" aria-hidden="true" /> Quick Feedback
                  </DropdownMenuItem>
                  {(user.role === "college" || user.role === "recruiter") && (
                    <DropdownMenuItem asChild>
                      <Link href={`/${user.role}/settings`} className="gap-2 cursor-pointer rounded-lg text-sm">
                        <Settings className="h-4 w-4" aria-hidden="true" /> Settings
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleLogout}
                    className="gap-2 cursor-pointer rounded-lg text-sm text-rose-600 dark:text-rose-400 focus:text-rose-600 dark:focus:text-rose-400 focus:bg-rose-500/10"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
                  </DropdownMenuItem>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Mobile/tablet slide-over navigation */}
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <nav
              aria-label="Mobile navigation"
              className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-2xl"
            >
              <div className="flex h-14 items-center justify-between border-b border-border px-4">
                <Link href="/" onClick={() => setMobileOpen(false)}>
                  <Image
                    src="/codehiring-logo.svg"
                    alt="CodeHiring"
                    width={120}
                    height={26}
                    className="h-6 w-auto block dark:hidden"
                  />
                  <Image
                    src="/codehiring-logo-dark.svg"
                    alt="CodeHiring"
                    width={120}
                    height={26}
                    className="h-6 w-auto hidden dark:block"
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/80"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {groups.map((group) => (
                  <div key={group.label}>
                    <p className="px-2.5 mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.label}
                    </p>
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon
                        const active = isRouteActive(item.href)
                        return (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              onClick={() => setMobileOpen(false)}
                              className={cn(
                                "flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-colors",
                                active
                                  ? "bg-primary/10 text-primary"
                                  : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground",
                              )}
                            >
                              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>{item.label}</span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </nav>
          </div>
        )}

        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Feedback dialog */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Share Your Feedback</DialogTitle>
            <DialogDescription>Tell us what is working well or what we should improve.</DialogDescription>
          </DialogHeader>
          <FeedbackForm onSuccess={() => setFeedbackOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Backwards-compatible wrapper for pages that only render the bar without children */
export function DashboardSidebar({ user }: { user: DashboardUser }) {
  return <DashboardShell user={user}>{null}</DashboardShell>
}
