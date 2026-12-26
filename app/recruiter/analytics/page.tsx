import { DashboardHeader } from "@/frontend/components/dashboard/header"
import { RecruiterAnalytics } from "@/frontend/components/recruiter/recruiter-analytics"

export const dynamic = 'force-dynamic'

export default function AnalyticsPage() {
  return (
    <div className="flex flex-col">
      <DashboardHeader
        title="Hiring Analytics"
        description="Track your recruitment metrics and hiring performance"
      />
      <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
        <RecruiterAnalytics />
      </div>
    </div>
  )
}
