import React from "react"
import { redirect } from "next/navigation"
import { DashboardShell } from "@/frontend/components/dashboard/sidebar"
import { getCurrentUser } from "@/backend/lib/auth"
import { serializeUser } from "@/backend/lib/serialize"

export const dynamic = "force-dynamic"

export default async function CollegeLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user || user.role !== "college") redirect("/login")

  return <DashboardShell user={serializeUser(user) as any}>{children}</DashboardShell>
}
