import React from "react"
import { redirect } from "next/navigation"
import { DashboardShell } from "@/frontend/components/dashboard/sidebar"
import { getCurrentUser } from "@/backend/lib/auth"
import { serializeUser } from "@/backend/lib/serialize"

export const dynamic = "force-dynamic"

export default async function CollegeLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user || user.role !== "college") redirect("/login")

  return (
    <DashboardShell user={serializeUser(user) as any}>
      <div className="min-h-screen bg-zinc-50/70 dark:bg-[#0B0B10]">{children}</div>
    </DashboardShell>
  )
}
