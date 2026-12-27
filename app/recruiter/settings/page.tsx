import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { RecruiterSettingsClient } from "@/frontend/components/recruiter/recruiter-settings-client"

export const dynamic = "force-dynamic"

export default async function RecruiterSettingsPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== "recruiter") redirect("/login")
  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <RecruiterSettingsClient />
    </div>
  )
}
