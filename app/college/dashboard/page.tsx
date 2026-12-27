import { redirect } from "next/navigation"
import { getCurrentUser } from "@/backend/lib/auth"
import { serializeUser } from "@/backend/lib/serialize"
import { CollegeDashboardClient } from "@/frontend/components/college/college-dashboard-client"

export const dynamic = "force-dynamic"

export default async function CollegeDashboard() {
  const user = await getCurrentUser()
  if (!user || user.role !== "college") redirect("/login")
  const college = serializeUser(user) as any

  return (
    <div className="flex-1 p-4 md:p-6 max-w-screen-2xl mx-auto w-full">
      <CollegeDashboardClient college={college} />
    </div>
  )
}
