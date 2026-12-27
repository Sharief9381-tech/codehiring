"use client"

import { cn } from "@/shared/utils"

interface PlatformLogoProps {
  platformId: string
  className?: string
  size?: "sm" | "md"
}

const CONTAINER_STYLES: Record<string, string> = {
  leetcode: "bg-orange-500/12 border-orange-500/30 text-orange-600 dark:text-orange-400",
  hackerrank: "bg-emerald-500/12 border-emerald-500/30 text-emerald-600 dark:text-emerald-400",
  geeksforgeeks: "bg-lime-600/12 border-lime-600/30 text-lime-700 dark:text-lime-400",
  codechef: "bg-amber-800/12 border-amber-800/30 text-amber-900 dark:text-amber-400",
  github: "bg-zinc-900/8 border-zinc-400/40 text-zinc-900 dark:bg-zinc-100/12 dark:border-zinc-500/40 dark:text-zinc-100",
  codeforces: "bg-rose-500/12 border-rose-500/30 text-rose-600 dark:text-rose-400",
  atcoder: "bg-violet-500/12 border-violet-500/30 text-violet-600 dark:text-violet-400",
  hackerearth: "bg-fuchsia-500/12 border-fuchsia-500/30 text-fuchsia-600 dark:text-fuchsia-400",
}

function LogoMark({ id }: { id: string }) {
  switch (id) {
    case "leetcode":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M13.48 2.42a1.2 1.2 0 0 1 1.7 0 1.2 1.2 0 0 1 0 1.7l-7.1 7.1a2 2 0 0 0 0 2.83l5.3 5.3a2 2 0 0 0 2.83 0l2.12-2.12a1.2 1.2 0 1 1 1.7 1.7l-2.12 2.12a4.4 4.4 0 0 1-6.23 0l-5.3-5.3a4.4 4.4 0 0 1 0-6.23l7.1-7.1Z"
            fill="currentColor"
          />
          <path
            d="M9.75 12.75a1.15 1.15 0 0 1 1.15-1.15h8.2a1.15 1.15 0 1 1 0 2.3h-8.2a1.15 1.15 0 0 1-1.15-1.15Z"
            fill="#f59e0b"
          />
        </svg>
      )
    case "hackerrank":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M12 2.5 20.5 7.4v9.2L12 21.5 3.5 16.6V7.4L12 2.5Z"
            stroke="currentColor"
            strokeWidth="2"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path
            d="M9 8v8M15 8v8M9 12h6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      )
    case "geeksforgeeks":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M11 9.5a3.5 3.5 0 1 0-1 4.5M11 12H7.5M13 9.5a3.5 3.5 0 1 1 1 4.5M13 12h3.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    case "codechef":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M7.5 11.5a3 3 0 0 1-.5-5.95 3.5 3.5 0 0 1 6.7-1.1 3.5 3.5 0 0 1 3.8 1.6A3 3 0 0 1 16.5 11.5H7.5Z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M7.5 11.5v3.2a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-3.2M9 19.5h6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )
    case "github":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
        </svg>
      )
    case "codeforces":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <rect x="3.5" y="10" width="4.2" height="10" rx="1.2" fill="#f59e0b" />
          <rect x="9.9" y="4.5" width="4.2" height="15.5" rx="1.2" fill="#e11d48" />
          <rect x="16.3" y="12.5" width="4.2" height="7.5" rx="1.2" fill="#7c3aed" />
        </svg>
      )
    case "atcoder":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path d="M5 18.5 12 5l7 13.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.5 14.5h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case "hackerearth":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <path d="M6.5 6.5v11M6.5 12h4.2v5.5M18 9.2h-4.4a1.9 1.9 0 0 0 0 3.8H18M13.6 13v2.5a1.9 1.9 0 0 0 1.9 1.9H18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    default: {
      const label = (id || "?").slice(0, 2).toUpperCase()
      return <span className="text-xs font-extrabold">{label}</span>
    }
  }
}

export function PlatformLogo({ platformId, className, size = "md" }: PlatformLogoProps) {
  const id = platformId.toLowerCase()
  const style =
    CONTAINER_STYLES[id] ??
    "bg-violet-500/12 border-violet-500/30 text-violet-700 dark:text-violet-300"

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl border",
        size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9",
        style,
        className,
      )}
    >
      <LogoMark id={id} />
    </span>
  )
}
