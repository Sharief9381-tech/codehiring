import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { RecruiterReportsClient } from "@/frontend/components/recruiter/recruiter-reports-client"

export const dynamic = "force-dynamic"

export default async function RecruiterReportsPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")
  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <RecruiterReportsClient companyName={(user as any).companyName || user.name || "Company"} />
    </div>
  )
}
