import React from "react"
import { redirect } from "next/navigation"
import { DashboardShell } from "@/frontend/components/dashboard/sidebar"
import { RecruiterProfileBanner } from "@/frontend/components/recruiter/recruiter-profile-banner"
import { getCurrentUser } from "@/backend/lib/auth"
import { serializeUser } from "@/backend/lib/serialize"
import { getMissingRecruiterProfileFields } from "@/shared/recruiter-profile-guard"

export const dynamic = "force-dynamic"

export default async function RecruiterLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")

  const missingFields = getMissingRecruiterProfileFields(user as any)

  return (
    <DashboardShell user={serializeUser(user) as any}>
      <div className="min-h-screen bg-zinc-50/70 dark:bg-[#0B0B10]">
        {missingFields.length > 0 && <RecruiterProfileBanner missingFields={missingFields} />}
        {children}
      </div>
    </DashboardShell>
  )
}
