import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { RecruiterDashboardClient } from "@/frontend/components/recruiter/recruiter-dashboard-client"

export const dynamic = "force-dynamic"

export default async function RecruiterDashboard() {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")

  const recruiter = user as any

  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <RecruiterDashboardClient
        recruiterName={recruiter.name || "Recruiter"}
        companyName={recruiter.companyName || "Company"}
      />
    </div>
  )
}
