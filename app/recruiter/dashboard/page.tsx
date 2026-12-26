import { redirect } from "next/navigation"
import { DashboardHeader } from "@/frontend/components/dashboard/header"
import { RecruiterStats } from "@/frontend/components/recruiter/recruiter-stats"
import { RecommendedCandidates } from "@/frontend/components/recruiter/recommended-candidates"
import { RecentShortlists } from "@/frontend/components/recruiter/recent-shortlists"
import { HiringPipeline } from "@/frontend/components/recruiter/hiring-pipeline"
import { RecruiterCopilot } from "@/frontend/components/recruiter/recruiter-copilot"
import { getCurrentUser } from "@/backend/lib/auth"

export const dynamic = 'force-dynamic'

export default async function RecruiterDashboard() {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")

  const recruiter = user as any

  return (
    <div className="flex flex-col">
      <DashboardHeader
        title="Recruiter Dashboard"
        description={`Welcome back, ${recruiter.name} from ${recruiter.companyName}`}
      />
      <div className="flex-1 space-y-6 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
        <RecruiterStats />
        <RecruiterCopilot />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2"><RecommendedCandidates /></div>
          <RecentShortlists />
        </div>
        <HiringPipeline />
      </div>
    </div>
  )
}
