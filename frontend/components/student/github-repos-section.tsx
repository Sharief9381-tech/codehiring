"use client"

import { ExternalLink, FolderGit2, GitFork, Star } from "lucide-react"

interface GitHubRepo {
  name: string
  description?: string
  language?: string
  stars?: number
  forks?: number
  url?: string
}

function getSafeRepoUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) return trimmed
  return null
}

const LANG_DOT: Record<string, string> = {
  TypeScript: "bg-sky-500",
  JavaScript: "bg-amber-400",
  Python: "bg-emerald-500",
  Java: "bg-orange-500",
  "C++": "bg-rose-500",
  C: "bg-zinc-400",
  Go: "bg-cyan-500",
  Rust: "bg-amber-700",
  HTML: "bg-orange-600",
  CSS: "bg-violet-500",
  SQL: "bg-purple-500",
}

export function GithubReposSection({
  githubEntry,
  compact = false,
}: {
  githubEntry: Record<string, any> | null | undefined
  compact?: boolean
}) {
  if (!githubEntry || typeof githubEntry !== "object" || !githubEntry.username) {
    return null
  }

  const stats = githubEntry.stats && typeof githubEntry.stats === "object" ? githubEntry.stats : {}
  const publicReposCount =
    typeof stats.publicRepos === "number" && Number.isFinite(stats.publicRepos)
      ? stats.publicRepos
      : null
  const contributionsCount =
    typeof stats.totalContributions === "number" && Number.isFinite(stats.totalContributions)
      ? stats.totalContributions
      : null
  const rawRepos = Array.isArray(stats.repositories) ? (stats.repositories as GitHubRepo[]) : []
  const repos = rawRepos.filter((r) => r && typeof r.name === "string" && r.name.trim().length > 0)

  const profileUrl = `https://github.com/${encodeURIComponent(String(githubEntry.username).trim())}`

  return (
    <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-foreground flex flex-wrap items-center gap-2">
            <FolderGit2 className="h-4 w-4 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />
            GitHub Repositories
            {publicReposCount !== null && (
              <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                {publicReposCount.toLocaleString("en-US")} repos
              </span>
            )}
            {contributionsCount !== null && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {contributionsCount.toLocaleString("en-US")} contributions (1y)
              </span>
            )}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Most recently updated public repositories from @{String(githubEntry.username)}.
          </p>
        </div>
        <a
          href={profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
        >
          View GitHub
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {repos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center">
          <p className="text-xs font-medium text-foreground">No repositories loaded yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Refresh your connected GitHub platform to fetch your latest public repositories.
          </p>
        </div>
      ) : (
        <div
          className={
            compact
              ? "grid grid-cols-1 md:grid-cols-2 gap-3"
              : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
          }
        >
          {repos.map((repo) => {
            const href = getSafeRepoUrl(repo.url)
            const lang = repo.language && repo.language !== "Unknown" ? repo.language : null
            const stars = typeof repo.stars === "number" && Number.isFinite(repo.stars) ? repo.stars : 0
            const forks = typeof repo.forks === "number" && Number.isFinite(repo.forks) ? repo.forks : 0

            const cardContent = (
              <>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground truncate group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                    {repo.name}
                  </p>
                  {href && (
                    <ExternalLink
                      className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5 group-hover:text-foreground transition-colors"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2 min-h-[2rem]">
                  {repo.description?.trim() ? repo.description.trim() : "No description provided."}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                  {lang && (
                    <span className="inline-flex items-center gap-1.5 text-foreground/80">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${LANG_DOT[lang] ?? "bg-violet-500"}`}
                        aria-hidden="true"
                      />
                      {lang}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    {stars}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
                    {forks}
                  </span>
                </div>
              </>
            )

            return href ? (
              <a
                key={repo.url || repo.name}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between gap-2 rounded-xl border border-border bg-background/60 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-violet-500/[0.03] hover:shadow-sm"
              >
                {cardContent}
              </a>
            ) : (
              <div
                key={repo.name}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-background/60 p-4"
              >
                {cardContent}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
