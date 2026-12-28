import { DashboardHeader } from "@/frontend/components/dashboard/header"
import { BranchCatalogManager } from "@/frontend/components/college/branch-catalog-manager"
import { RecruiterAccess } from "@/frontend/components/college/recruiter-access"

export const dynamic = 'force-dynamic'

export default function SettingsPage() {
  return (
    <div className="flex flex-col">
      <DashboardHeader
        title="Settings & Access Control"
        description="Manage academic-year branches, recruiter access, and college settings"
      />
      <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full space-y-6">
        <BranchCatalogManager />
        <RecruiterAccess />
      </div>
    </div>
  )
}
